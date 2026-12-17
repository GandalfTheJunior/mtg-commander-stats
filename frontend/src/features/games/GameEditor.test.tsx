import { EditorGuard } from '../../app/editorGuard'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, inject, test, vi } from 'vitest'
import { allowMotion, animateDialogs, dialogsSettled, preferReducedMotion } from '../../test/motion'
import GameEditor from './GameEditor'
import { CLOSE_DURATION, INK_FADE, ROLL_UP_DURATION } from '../../shared/ui/ParchmentDialog'
import { holdClosed } from '../../shared/ui/parchmentUnroll'
import { renderApp } from '../../test/renderApp'
import { MemoryRouter } from 'react-router'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { deckFor, deferred, gameApi, group, recorded, response, uid } from '../../test/gameFixtures'
import { gameCard as card, selectGameDeck, selectGameMember, selectGamePlayer, selectGameWinner } from '../../test/gameEntry'
import { browserTimeZone, futurePlayedOn, invalidPlayedOn, missingPlayedOnZone } from './playedOn'
import { savedCommander } from '../../test/commanderFixtures'
import type { Game } from './api'
import type { GroupDetails } from '../groups/api'

const names = ['Owner', 'Same name (…0002)', 'Same name (…0003)', 'Fourth']
const name = (n: number) => names[n - 1]
function show(game: Game | null = null, details: GroupDetails = group, initialMembers?: string[]) {
  const onSubmit = vi.fn(), onAccessError = vi.fn()
  const view = renderApp(<GameEditor group={details} game={game} currentUserId={uid(1)} initialMembers={initialMembers} busy={false} onSubmit={onSubmit} onAccessError={onAccessError} />)
  return { ...view, onSubmit, onAccessError }
}
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Spiel speichern' }))
const result = (n: number) => screen.getByRole('combobox', { name: `Ergebnis für ${name(n)}` })
const setResult = (n: number, value: string) => fireEvent.change(result(n), { target: { value } })
const mode = (value: 'Sieg' | 'Unentschieden') => fireEvent.click(screen.getByRole('button', { name: value }))
const alternate = () => fireEvent.click(screen.getByRole('switch', { name: 'Alternative Siegbedingung' }))
const pickerOpen = (title: string) => screen.queryByRole('dialog', { name: title })
async function fill(...players: number[]) {
  for (const [index, n] of players.entries()) await selectGamePlayer(index + 1, name(n), deckFor(n))
}
beforeEach(preferReducedMotion)
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })
// Pins the local date before rendering, so a run that crosses midnight cannot
// make the editor's default date differ from the expected one (#367). Only Date
// is faked; Testing Library keeps waiting with real timers.
const pinnedToday = '2026-11-16'
function pinClock() {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 16, 12))
}

test('a new group-scoped game starts with today, Sieg, alternate off and four empty collapsed slots', () => {
  pinClock(); gameApi(); show()
  expect(screen.getAllByRole('region', { name: /^Spieler \d$/ })).toHaveLength(4)
  expect(screen.getAllByRole('button', { name: /^Spieler \d auswählen$/ })).toHaveLength(4)
  expect(screen.getByLabelText('Spieldatum')).toHaveValue(pinnedToday)
  expect(screen.getByRole('button', { name: 'Sieg' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('switch', { name: 'Alternative Siegbedingung' })).not.toBeChecked()
  // The page supplies the group header; the player hints retain their own sheet.
  expect(screen.getByRole('heading', { name: 'Spieler' }).closest('[data-parchment-sheet]')).toContainElement(screen.getByText('2–6 Teilnehmer'))
  expect(pickerOpen('Gruppenmitglied auswählen')).not.toBeInTheDocument()
})

test('date and outcome share one parchment sheet with their labels and controls intact', () => {
  pinClock(); gameApi(); show()
  const date = screen.getByLabelText('Spieldatum')
  // The fieldset and the toggle group are both named "Spielausgang"; the fieldset is the outer one.
  const outcome = screen.getAllByRole('group', { name: 'Spielausgang' }).find(group => group.tagName === 'FIELDSET')!
  expect(date.closest('[data-parchment-sheet]')).not.toBeNull()
  expect(outcome.closest('[data-parchment-sheet]')).not.toBeNull()
  expect(date.closest('[data-parchment-sheet]')).toBe(outcome.closest('[data-parchment-sheet]'))
  expect(within(outcome).getByRole('button', { name: 'Sieg' })).toHaveAttribute('aria-pressed', 'true')
  expect(within(outcome).getByRole('switch', { name: 'Alternative Siegbedingung' })).not.toBeChecked()
})

test.each([2, 3, 4, 5, 6])('%s participants chain member and deck pickers and submit seats, date and winner-only', async count => {
  pinClock()
  const api = gameApi()
  const details = { ...group, members: [...group.members, ...[5, 6].map(n => ({ userId: uid(n), username: `Player ${n}`, role: 'MEMBER' as const }))] }
  for (const n of [5, 6]) api.next(`/api/groups/${group.id}/members/${uid(n)}/decks`, () => response([deckFor(n)]))
  const { onSubmit } = show(null, details)
  for (let n = 1; n <= count; n++) {
    if (n > 4) fireEvent.click(screen.getByRole('button', { name: 'Spieler hinzufügen' }))
    else fireEvent.click(card(n).getByRole('button', { name: `Spieler ${n} auswählen` }))
    const members = within(await screen.findByRole('dialog', { name: 'Gruppenmitglied auswählen' }))
    // Members assigned elsewhere in this match are excluded.
    expect(members.getAllByRole('button', { name: /Mit Benutzerkonto/ })).toHaveLength(6 - (n - 1))
    fireEvent.click(members.getByRole('button', { name: `${name(n) ?? `Player ${n}`} · Mit Benutzerkonto${n === 1 ? ' · Du' : ''}` }))
    await selectGameDeck(n, deckFor(n))
  }
  if (count === 6) expect(screen.getByRole('button', { name: 'Spieler hinzufügen' })).toBeDisabled()
  else expect(screen.getByRole('button', { name: 'Spieler hinzufügen' })).toBeEnabled()
  selectGameWinner(name(1))
  save()
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ playedOn: pinnedToday, playedOnTimeZone: browserTimeZone(), result: 'WIN', alternateWinCon: false,
    participants: Array.from({ length: count }, (_, i) => ({ userId: uid(i + 1), deckId: deckFor(i + 1).id, startPosition: i + 1, ...(i ? {} : { placement: 1 }) })) })
})

test('closing the picker collapses an original slot, removes an added slot, and the add action stops at six', async () => {
  gameApi(); show()
  fireEvent.click(card(2).getByRole('button', { name: 'Spieler 2 auswählen' }))
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Gruppenmitglied auswählen' })).getByRole('button', { name: 'Schließen' }))
  await waitFor(() => expect(pickerOpen('Gruppenmitglied auswählen')).not.toBeInTheDocument())
  expect(card(2).getByRole('button', { name: 'Spieler 2 auswählen' })).toHaveFocus()
  fireEvent.click(screen.getByRole('button', { name: 'Spieler hinzufügen' }))
  // The open modal hides the background from assistive technology.
  expect(screen.getAllByRole('region', { name: /^Spieler \d$/, hidden: true })).toHaveLength(5)
  fireEvent.keyDown(await screen.findByRole('dialog', { name: 'Gruppenmitglied auswählen' }), { key: 'Escape' })
  await waitFor(() => expect(screen.getAllByRole('region', { name: /^Spieler \d$/ })).toHaveLength(4))
  fireEvent.click(screen.getByRole('button', { name: 'Spieler hinzufügen' }))
  await selectGameMember(5, name(2))
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Deck auswählen' })).getByRole('button', { name: 'Schließen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Spieler hinzufügen' }))
  fireEvent.keyDown(await screen.findByRole('dialog', { name: 'Gruppenmitglied auswählen' }), { key: 'Escape' })
  await waitFor(() => expect(pickerOpen('Gruppenmitglied auswählen')).not.toBeInTheDocument())
  expect(screen.getAllByRole('region', { name: /^Spieler \d$/ })).toHaveLength(5)
})

test('at six players a hint explains the disabled add-player seal and disappears when a player is removed (#388)', async () => {
  const api = gameApi()
  const details = { ...group, members: [...group.members, ...[5, 6].map(n => ({ userId: uid(n), username: `Player ${n}`, role: 'MEMBER' as const }))] }
  for (const n of [5, 6]) api.next(`/api/groups/${group.id}/members/${uid(n)}/decks`, () => response([deckFor(n)]))
  show(null, details)
  const add = () => screen.getByRole('button', { name: 'Spieler hinzufügen' })
  expect(screen.queryByText('Maximal 6 Spieler')).not.toBeInTheDocument()
  expect(add()).not.toHaveAttribute('aria-describedby')
  for (const n of [5, 6]) {
    fireEvent.click(add())
    await selectGameMember(n, `Player ${n}`)
    await selectGameDeck(n, deckFor(n))
  }
  expect(add()).toBeDisabled()
  expect(add()).toHaveAccessibleDescription('Maximal 6 Spieler')
  fireEvent.click(card(6).getByRole('button', { name: 'Spieler 6 bearbeiten' }))
  fireEvent.click(card(6).getByRole('button', { name: 'Spieler 6 entfernen' }))
  expect(add()).toBeEnabled()
  expect(add()).not.toHaveAttribute('aria-describedby')
  expect(screen.queryByText('Maximal 6 Spieler')).not.toBeInTheDocument()
})

test('closing the deck picker keeps the member expanded without a deck; save is blocked with field focus', async () => {
  gameApi(); const { onSubmit } = show()
  await fill(1, 2)
  await selectGameMember(3, name(3))
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Deck auswählen' })).getByRole('button', { name: 'Schließen' }))
  await waitFor(() => expect(card(3).getByRole('button', { name: 'Deck auswählen' })).toHaveFocus())
  expect(card(3).getByText('Noch kein Deck ausgewählt')).toBeInTheDocument()
  selectGameWinner(name(1))
  save()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(card(3).getByRole('button', { name: 'Deck auswählen' })).toHaveFocus()
  expect(screen.getByText(/Spieler 3: Bitte ein Deck auswählen/)).toBeInTheDocument()
  fireEvent.click(card(3).getByRole('button', { name: 'Spieler 3 entfernen' }))
  save()
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ participants: [1, 2].map((n, i) => ({ userId: uid(n), deckId: deckFor(n).id, startPosition: i + 1, ...(i ? {} : { placement: 1 }) })) }))
})

test('only the selected member’s decks are offered; member change clears deck and results while late responses are fenced', async () => {
  const api = gameApi(), late = deferred()
  api.next(`/api/groups/${group.id}/members/${uid(2)}/decks`, () => late.promise)
  const { onAccessError } = show()
  await selectGameMember(1, name(2))
  expect(within(screen.getByRole('dialog', { name: 'Deck auswählen' })).getByRole('status')).toHaveTextContent('werden geladen')
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Deck auswählen' })).getByRole('button', { name: 'Schließen' }))
  await selectGameMember(1, name(4))
  await act(async () => late.resolve(response({}, 401)))
  expect(onAccessError).not.toHaveBeenCalled()
  const dialog = within(screen.getByRole('dialog', { name: 'Deck auswählen' }))
  expect(await dialog.findByRole('button', { name: /Deck 4/ })).toBeInTheDocument()
  expect(dialog.queryByRole('button', { name: /Deck 2/ })).not.toBeInTheDocument()
  await selectGameDeck(1, deckFor(4))
  await selectGamePlayer(2, name(3), deckFor(3))
  selectGameWinner(name(4))
  expect(screen.getByRole('img', { name: `${name(4)}: Sieger des Spiels, Platz 1` })).toBeInTheDocument()
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 bearbeiten' }))
  await selectGameMember(1, name(2))
  // The member change already cleared the previous deck and every mode's results.
  const background = within(screen.getByRole('region', { name: 'Spieler 1', hidden: true }))
  expect(screen.queryByRole('img', { name: /Sieger des Spiels, Platz 1/, hidden: true })).not.toBeInTheDocument()
  expect(background.queryByText('Deck 4')).not.toBeInTheDocument()
})

test('the picker names both partners and the Companion before the deck name', async () => {
  const api = gameApi()
  const commanders = [savedCommander('Tymna'), { ...savedCommander('Kraum'), position: 2, oracleId: uid(402) }]
  const deck = { ...deckFor(1), commanders, companion: { ...savedCommander('Lutri'), oracleId: uid(403) } }
  api.next(`/api/groups/${group.id}/members/${uid(1)}/decks`, () => response([deck]))
  show()
  await selectGameMember(1, name(1))
  const row = await screen.findByRole('button', { name: 'Tymna / Kraum · Companion: Lutri · Deck 1' })
  expect(within(row).getByText('Lutri')).toBeVisible()
  fireEvent.click(row)
  for (const text of ['Tymna', 'Kraum', 'Lutri']) expect(card(1).getByText(text)).toBeVisible()
  expect(card(1).queryByText(deck.name)).not.toBeInTheDocument()
})

test('decks fail per member with retry; another account without decks offers only another member', async () => {
  const api = gameApi()
  api.next(`/api/groups/${group.id}/members/${uid(3)}/decks`, () => response({ invalid: [] }))
  api.next(`/api/groups/${group.id}/members/${uid(4)}/decks`, () => response([]))
  show()
  await selectGameMember(1, name(3))
  const dialog = within(screen.getByRole('dialog', { name: 'Deck auswählen' }))
  expect(await dialog.findByText(/Deckauswahl fehlgeschlagen/)).toBeInTheDocument()
  expect(dialog.queryByText('Keine Decks verfügbar')).not.toBeInTheDocument()
  fireEvent.click(dialog.getByRole('button', { name: 'Decks erneut laden' }))
  await selectGameDeck(1, deckFor(3))
  await selectGameMember(2, name(4))
  const empty = within(screen.getByRole('dialog', { name: 'Deck auswählen' }))
  expect(await empty.findByText('Keine Decks verfügbar')).toBeInTheDocument()
  expect(empty.getByText(/Nur Fourth kann/)).toBeInTheDocument()
  expect(empty.queryByRole('button', { name: /Deck erstellen/ })).not.toBeInTheDocument()
  fireEvent.click(empty.getByRole('button', { name: 'Anderes Mitglied auswählen' }))
  expect(await screen.findByRole('dialog', { name: 'Gruppenmitglied auswählen' })).toBeInTheDocument()
})

test('Deck erstellen is offered only for the signed-in user and quick profiles, never another account', async () => {
  gameApi()
  const details = { ...group, members: [...group.members, { userId: uid(5), username: 'Hairy Zombie', role: 'MEMBER' as const, quickProfile: true }] }
  show(null, details)
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 auswählen' }))
  const members = within(await screen.findByRole('dialog', { name: 'Gruppenmitglied auswählen' }))
  expect(members.getByRole('button', { name: 'Hairy Zombie · Schnellprofil' })).toBeInTheDocument()
  expect(members.getByRole('button', { name: 'Owner · Mit Benutzerkonto · Du' })).toBeInTheDocument()
  fireEvent.click(members.getByRole('button', { name: /^Owner/ }))
  expect(await within(await screen.findByRole('dialog', { name: 'Deck auswählen' })).findByRole('button', { name: /Deck erstellen/ })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Schließen' }))
  await selectGameMember(2, name(2))
  const other = within(await screen.findByRole('dialog', { name: 'Deck auswählen' }))
  await other.findByRole('button', { name: /Deck 2/ })
  expect(other.queryByRole('button', { name: /Deck erstellen/ })).not.toBeInTheDocument()
})

test('a new quick profile is saved, routes into its deck creation, survives cancel, and a created deck is selected', async () => {
  const api = gameApi()
  const profile = { userId: uid(7), username: 'Extrovert Cat', role: 'MEMBER', quickProfile: true }
  const created = { ...deckFor(7), everUsed: false, archived: false, manaBoxUrl: null }
  api.next(`/api/groups/${group.id}/quick-profiles`, () => response(profile, 201), 'POST')
  api.next(`/api/groups/${group.id}/members/${uid(7)}/decks`, () => response([]))
  api.next(`/api/groups/${group.id}/members/${uid(7)}/decks`, () => response([]))
  show()
  await fill(1)
  selectGameWinner(name(1))
  fireEvent.click(card(2).getByRole('button', { name: 'Spieler 2 auswählen' }))
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Gruppenmitglied auswählen' })).getByRole('button', { name: 'Schnellprofil erstellen' }))
  expect(await screen.findByRole('heading', { name: 'Deck für Extrovert Cat erstellen' })).toBeInTheDocument()
  expect(screen.queryByRole('form', { name: 'Spiel erfassen' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  // Cancel returns to the saved profile's deck picker with all match inputs intact.
  const dialog = within(await screen.findByRole('dialog', { name: 'Deck auswählen' }))
  expect(dialog.getByText('Extrovert Cat · Schnellprofil')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: `${name(1)}: Sieger des Spiels, Platz 1`, hidden: true })).toBeInTheDocument()
  expect(api.fetchMock.mock.calls.filter(([url, init]) => url.endsWith('/quick-profiles') && init?.method === 'POST')).toHaveLength(1)
  fireEvent.click(await dialog.findByRole('button', { name: /Deck erstellen/ }))
  await screen.findByRole('heading', { name: 'Deck für Extrovert Cat erstellen' })
  api.next(`/api/groups/${group.id}/quick-profiles/${uid(7)}/decks`, init => {
    expect(JSON.parse(init!.body as string)).toEqual(expect.objectContaining({ name: 'Cat deck' }))
    return response(created, 201)
  }, 'POST')
  fireEvent.change(screen.getByRole('textbox', { name: /Deckname/ }), { target: { value: 'Cat deck' } })
  const base = api.fetchMock
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => path.startsWith('/api/scryfall/commanders?')
    ? response([{ ...savedCommander('Commander 7'), thumbnailUrl: null }]) : base(path, init)))
  const field = screen.getByRole('combobox', { name: /Commander/ })
  fireEvent.change(field, { target: { value: 'Commander 7' } })
  fireEvent.focus(field)
  fireEvent.click(await screen.findByRole('option', { name: 'Commander 7' }))
  fireEvent.click(screen.getByRole('button', { name: 'Deck erstellen' }))
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  expect(card(2).getByText('Commander 7')).toBeInTheDocument()
  expect(card(2).getByRole('button', { name: 'Spieler 2 bearbeiten' })).toHaveFocus()
  expect(card(2).getByText('Extrovert Cat')).toBeInTheDocument()
})

test('one-click winner, replacing the winner, deliberate ties and full ranking save directly', async () => {
  gameApi(); const { onSubmit } = show()
  await fill(1, 2, 3, 4)
  selectGameWinner(name(3))
  expect(screen.queryByRole('button', { name: /: Sieger des Spiels$/ })).not.toBeInTheDocument()
  expect(within(result(1)).getAllByRole('option').map(option => option.textContent)).toEqual(['Keine Platzierung', 'Sieger des Spiels', 'Platz 2', 'Platz 3', 'Platz 4'])
  setResult(1, 'WINNER')
  expect(screen.getByRole('img', { name: `${name(1)}: Sieger des Spiels, Platz 1` })).toBeInTheDocument()
  // The former winner returns to an unknown rank; there are never two first places.
  expect(result(3)).toHaveValue('')
  setResult(2, '2'); setResult(3, '2'); setResult(4, '4')
  save()
  expect(onSubmit.mock.lastCall![0].participants.map((p: { placement?: number }) => p.placement)).toEqual([1, 2, 2, 4])
  expect(screen.queryByRole('dialog', { name: 'Fehlende Platzierungen' })).not.toBeInTheDocument()
  setResult(4, '3')
  save()
  expect(onSubmit).toHaveBeenCalledTimes(1)
  expect(screen.getByText(/Ungültige Platzfolge/)).toBeInTheDocument()
})

test('partial rankings ask before saving; Anpassen keeps choices and the discard option saves winner-only', async () => {
  gameApi(); const { onSubmit } = show()
  await fill(1, 2, 3)
  selectGameWinner(name(2))
  setResult(3, '2')
  save()
  const dialog = within(await screen.findByRole('dialog', { name: 'Fehlende Platzierungen' }))
  expect(dialog.getByText('Es gibt noch Spieler mit fehlenden Platzierungen. Möchtest du sie noch anpassen?')).toBeInTheDocument()
  fireEvent.click(dialog.getByRole('button', { name: 'Anpassen' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Fehlende Platzierungen' })).not.toBeInTheDocument())
  expect(onSubmit).not.toHaveBeenCalled()
  expect(result(3)).toHaveValue('2')
  save()
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Fehlende Platzierungen' })).getByRole('button', { name: 'Spiel ohne Platzierungen speichern' }))
  expect(onSubmit.mock.lastCall![0].participants).toEqual([
    { userId: uid(1), deckId: deckFor(1).id, startPosition: 1 },
    { userId: uid(2), deckId: deckFor(2).id, startPosition: 2, placement: 1 },
    { userId: uid(3), deckId: deckFor(3).id, startPosition: 3 },
  ])
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Fehlende Platzierungen' })).not.toBeInTheDocument())
  expect(result(3)).toHaveValue('')
})

test('a missing winner blocks save and the partial dialog cannot bypass it', async () => {
  gameApi(); const { onSubmit } = show()
  await fill(1, 2)
  save()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog', { name: 'Fehlende Platzierungen' })).not.toBeInTheDocument()
  expect(screen.getByText(/Bitte den Sieger des Spiels auswählen/)).toBeInTheDocument()
})

// The two mode-switching tests below fill every result of a four-player game. They take 2.4–3.4 s on a CI runner and
// exceeded the five-second default on a slower one, so they get ten seconds, never less than the configured default
// (#472).
const resultsBudget = Math.max(10_000, inject('testTimeout'))

test('alternate WIN shows shared survivor place 2, needs a survivor for complete mode, and winner-only clears statuses', async () => {
  gameApi(); const { onSubmit } = show()
  await fill(1, 2, 3, 4)
  alternate()
  selectGameWinner(name(1))
  expect(within(result(2)).getAllByRole('option').map(option => option.textContent)).toEqual(['Keine Platzierung', 'Sieger des Spiels', 'Noch im Spiel · Platz 2', 'Platz 3', 'Platz 4'])
  setResult(2, 'SURVIVOR'); setResult(3, 'SURVIVOR'); setResult(4, '4')
  save()
  expect(onSubmit.mock.lastCall![0]).toEqual(expect.objectContaining({ result: 'WIN', alternateWinCon: true, participants: [
    { userId: uid(1), deckId: deckFor(1).id, startPosition: 1, winner: true },
    ...[2, 3].map(n => ({ userId: uid(n), deckId: deckFor(n).id, startPosition: n, stillInGame: true })),
    { userId: uid(4), deckId: deckFor(4).id, startPosition: 4, stillInGame: false, placement: 4 },
  ] }))
  setResult(2, '3'); setResult(3, '3')
  save()
  expect(screen.getByText(/mindestens ein anderer Spieler noch im Spiel/)).toBeInTheDocument()
  setResult(2, ''); setResult(3, '')
  save()
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Fehlende Platzierungen' })).getByRole('button', { name: 'Spiel ohne Platzierungen speichern' }))
  expect(onSubmit.mock.lastCall![0].participants.slice(1)).toEqual([2, 3, 4].map(n => ({ userId: uid(n), deckId: deckFor(n).id, startPosition: n })))
}, resultsBudget)

test('DRAW has no winner action, preselects no status, requires every status and at least one survivor', async () => {
  pinClock(); gameApi(); const { onSubmit } = show()
  await fill(1, 2, 3)
  mode('Unentschieden')
  expect(screen.queryByRole('switch', { name: 'Alternative Siegbedingung' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Sieger des Spiels/ })).not.toBeInTheDocument()
  for (const n of [1, 2, 3]) expect(result(n)).toHaveValue('')
  setResult(1, 'OUT'); setResult(2, 'OUT')
  save()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog', { name: 'Fehlende Platzierungen' })).not.toBeInTheDocument()
  setResult(3, 'OUT'); save()
  expect(screen.getByText(/Mindestens ein Spieler muss noch im Spiel sein/)).toBeInTheDocument()
  for (const n of [1, 2, 3]) setResult(n, 'IN')
  save()
  expect(onSubmit.mock.lastCall![0]).toEqual({ playedOn: pinnedToday, playedOnTimeZone: browserTimeZone(), result: 'DRAW', alternateWinCon: false,
    participants: [1, 2, 3].map(n => ({ userId: uid(n), deckId: deckFor(n).id, startPosition: n, stillInGame: true })) })
})

test('mode round trips restore each mode’s cached results and only the active mode is submitted', async () => {
  gameApi(); const { onSubmit } = show()
  await fill(1, 2, 3)
  selectGameWinner(name(1)); setResult(2, '2'); setResult(3, '3')
  mode('Unentschieden'); setResult(1, 'IN'); setResult(2, 'OUT'); setResult(3, 'OUT')
  mode('Sieg')
  expect(result(3)).toHaveValue('3')
  alternate()
  expect(screen.getAllByRole('button', { name: /: Sieger des Spiels$/ })).toHaveLength(3)
  selectGameWinner(name(2)); setResult(1, 'SURVIVOR'); setResult(3, 'SURVIVOR')
  mode('Unentschieden')
  expect(result(2)).toHaveValue('OUT')
  mode('Sieg')
  // Returning to Sieg restores the last active win variant.
  expect(screen.getByRole('switch', { name: 'Alternative Siegbedingung' })).toBeChecked()
  expect(result(1)).toHaveValue('SURVIVOR')
  alternate()
  expect(screen.getByRole('img', { name: `${name(1)}: Sieger des Spiels, Platz 1` })).toBeInTheDocument()
  save()
  expect(onSubmit.mock.lastCall![0]).toEqual(expect.objectContaining({ result: 'WIN', alternateWinCon: false }))
  expect(onSubmit.mock.lastCall![0].participants.map((p: object) => Object.keys(p).filter(key => !['userId', 'deckId', 'startPosition'].includes(key)))).toEqual([['placement'], ['placement'], ['placement']])
}, resultsBudget)

test('removing the winner compacts seats and requires a new winner; deck-only changes keep results', async () => {
  const api = gameApi()
  api.next(`/api/groups/${group.id}/members/${uid(3)}/decks`, () => response([deckFor(3), deckFor(8)]))
  const { onSubmit } = show()
  await fill(1, 2, 3)
  selectGameWinner(name(2))
  fireEvent.click(card(3).getByRole('button', { name: 'Spieler 3 bearbeiten' }))
  setResult(3, '3')
  await selectGameDeck(3, deckFor(8))
  expect(result(3)).toHaveValue('3')
  fireEvent.click(card(2).getByRole('button', { name: 'Spieler 2 bearbeiten' }))
  fireEvent.click(card(2).getByRole('button', { name: 'Spieler 2 entfernen' }))
  expect(card(2).getByText('Startplatz 2')).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: /: Sieger des Spiels$/ })).toHaveLength(1)
  save()
  expect(onSubmit).not.toHaveBeenCalled()
  selectGameWinner(name(1)); save()
  // Place 3 no longer fits two participants: the complete ranking is invalid until corrected.
  expect(onSubmit).not.toHaveBeenCalled()
  expect(screen.getByText(/Ungültige Platzfolge/)).toBeInTheDocument()
  setResult(3, '2'); save()
  expect(onSubmit.mock.lastCall![0].participants).toEqual([
    { userId: uid(1), deckId: deckFor(1).id, startPosition: 1, placement: 1 },
    { userId: uid(3), deckId: deckFor(8).id, startPosition: 2, placement: 2 },
  ])
})

test('the grip reorders only starting seats by keyboard; the result follows its player', async () => {
  gameApi(); const { onSubmit } = show()
  await fill(1, 2, 3)
  selectGameWinner(name(3))
  const grip = card(3).getByRole('button', { name: `${name(3)} verschieben` })
  fireEvent.keyDown(grip, { key: 'ArrowUp' })
  fireEvent.keyDown(card(2).getByRole('button', { name: `${name(3)} verschieben` }), { key: 'ArrowUp' })
  expect(card(1).getByText('Commander 3')).toBeInTheDocument()
  expect(card(1).getByText('Startplatz 1')).toBeInTheDocument()
  expect(screen.getByRole('status', { hidden: true })).toHaveTextContent(`${name(3)} an Position 1 verschoben.`)
  // Moving never expands a card or touches results.
  expect(card(1).queryByRole('button', { name: 'Mitglied ändern' })).not.toBeInTheDocument()
  save()
  expect(onSubmit.mock.lastCall![0].participants.map((p: { userId: string; startPosition: number; placement?: number }) => [p.userId, p.startPosition, p.placement]))
    .toEqual([[uid(3), 1, 1], [uid(1), 2, undefined], [uid(2), 3, undefined]])
})

// jsdom has no layout: player slots are 100px cards with 16px gaps in a list starting at y=100.
function seatGeometry() {
  vi.stubGlobal('PointerEvent', class extends MouseEvent { pointerId = 1 })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.setPointerCapture = vi.fn()
  vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(77)
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const box = (top: number, height: number) => ({ x: 0, y: top, left: 0, top, width: 300, height, right: 300, bottom: top + height, toJSON() {} }) as DOMRect
    if (this.firstElementChild?.matches('[data-seat-key]')) return box(100 + [...this.parentElement!.children].indexOf(this) * 116, 100)
    if (this.firstElementChild?.firstElementChild?.matches('[data-seat-key]')) return box(100, this.children.length * 116 - 16)
    return box(0, 0)
  })
}
const overlay = () => document.querySelector('[data-seat-overlay]')
const pickUp = (n: number, player = n) => {
  const grip = card(n).getByRole('button', { name: `${name(player)} verschieben` })
  fireEvent.pointerDown(grip, { button: 0, clientX: 30, clientY: 100 + (n - 1) * 116 + 30 })
  return grip
}
const commanders = () => [1, 2, 3].map(n => card(n).getByRole('heading', { level: 4 }).textContent)

test('a pointer drag previews by transform and commits order, seats and announcement only on drop (#384)', async () => {
  gameApi(); const { onSubmit } = show()
  await fill(1, 2, 3)
  seatGeometry()
  const grip = pickUp(3)
  // Below the 8px activation distance nothing is lifted yet.
  fireEvent.pointerMove(grip, { clientX: 30, clientY: 362 })
  expect(overlay()).toBeNull()
  // Past 5 % of the second card it previews above it; 5 % into the first card (bottom at y=200) needs y=195.
  fireEvent.pointerMove(grip, { clientX: 30, clientY: 196 })
  expect(overlay()).not.toBeNull()
  expect(overlay()).toHaveAttribute('aria-hidden', 'true')
  // The snapshot keeps the parchment card but no ids or seat keys.
  expect(overlay()!.querySelector('[id], [data-seat-key]')).toBeNull()
  const slots = () => [...document.querySelectorAll<HTMLElement>('[data-seat-key]')].map(seat => seat.parentElement!)
  expect(slots()[2]).toHaveAttribute('data-seat-placeholder')
  expect(slots()[0]).toHaveStyle({ transform: 'translateY(0px)' })
  expect(slots()[1]).toHaveStyle({ transform: 'translateY(116px)' })
  expect(slots()[2]).toHaveStyle({ transform: 'translateY(-116px)' })
  fireEvent.pointerMove(grip, { clientX: 30, clientY: 195 })
  expect(slots()[0]).toHaveStyle({ transform: 'translateY(116px)' })
  expect(slots()[1]).toHaveStyle({ transform: 'translateY(116px)' })
  expect(slots()[2]).toHaveStyle({ transform: 'translateY(-232px)' })
  // Nothing is committed during the drag.
  expect(commanders()).toEqual([name(1), name(2), name(3)])
  expect(card(1).getByText('Startplatz 1')).toBeInTheDocument()
  expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('Karte aufgenommen. Escape bricht ab.')
  fireEvent.pointerUp(grip, { clientX: 30, clientY: 195 })
  expect(commanders()).toEqual([name(3), name(1), name(2)])
  expect(overlay()).toBeNull()
  expect(document.querySelector('[data-seat-placeholder]')).toBeNull()
  expect(card(1).getByText('Startplatz 1')).toBeInTheDocument()
  expect(screen.getByRole('status', { hidden: true })).toHaveTextContent(`${name(3)} an Position 1 verschoben.`)
  expect(card(1).getByRole('button', { name: `${name(3)} verschieben` })).toHaveFocus()
  // A drag never opens the move menu, even though the browser fires a click after it.
  fireEvent.click(card(1).getByRole('button', { name: `${name(3)} verschieben` }))
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  selectGameWinner(name(1)); save()
  expect(onSubmit.mock.lastCall![0].participants.map((p: { userId: string; startPosition: number }) => [p.userId, p.startPosition]))
    .toEqual([[uid(3), 1], [uid(1), 2], [uid(2), 3]])
})

test.each(['Escape', 'pointercancel', 'lost capture', 'outside drop', 'blur', 'hidden page', 'resize'])('%s cancels the drag and keeps the original order (#384)', async mode => {
  gameApi(); show()
  await fill(1, 2, 3)
  seatGeometry()
  const grip = pickUp(3)
  fireEvent.pointerMove(grip, { clientX: 30, clientY: 150 })
  expect(overlay()).not.toBeNull()
  if (mode === 'Escape') fireEvent.keyDown(window, { key: 'Escape' })
  if (mode === 'pointercancel') fireEvent.pointerCancel(grip)
  if (mode === 'lost capture') fireEvent.lostPointerCapture(grip)
  if (mode === 'outside drop') fireEvent.pointerUp(grip, { clientX: 400, clientY: 150 })
  if (mode === 'blur') fireEvent.blur(window)
  if (mode === 'hidden page') fireEvent(document, new Event('visibilitychange'))
  if (mode === 'resize') fireEvent(window, new Event('resize'))
  expect(overlay()).toBeNull()
  expect(window.cancelAnimationFrame).toHaveBeenCalledWith(77)
  expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('Verschieben abgebrochen. Reihenfolge unverändert.')
  // A late release of the cancelled gesture commits nothing.
  fireEvent.pointerUp(grip, { clientX: 30, clientY: 150 })
  expect(commanders()).toEqual([name(1), name(2), name(3)])
  expect([...document.querySelectorAll<HTMLElement>('[data-seat-key]')].map(seat => seat.parentElement!.style.transform)).toEqual(['', '', '', ''])
})

test('a drag back to the original slot commits nothing; a tap still opens the move menu (#384)', async () => {
  gameApi(); show()
  await fill(1, 2, 3)
  seatGeometry()
  let grip = pickUp(3)
  fireEvent.pointerMove(grip, { clientX: 30, clientY: 150 })
  fireEvent.pointerMove(grip, { clientX: 30, clientY: 362 })
  fireEvent.pointerUp(grip, { clientX: 30, clientY: 362 })
  expect(commanders()).toEqual([name(1), name(2), name(3)])
  expect(screen.getByRole('status', { hidden: true })).not.toHaveTextContent('verschoben')
  grip = pickUp(3)
  fireEvent.pointerMove(grip, { clientX: 33, clientY: 364 })
  fireEvent.pointerUp(grip, { clientX: 33, clientY: 364 })
  fireEvent.click(grip)
  expect(overlay()).toBeNull()
  expect(screen.getByRole('menuitem', { name: 'Spieler 3 nach oben' })).toBeInTheDocument()
})

test('a reorder by keyboard during a drag ends the drag; the stale release commits nothing (#384)', async () => {
  gameApi(); show()
  await fill(1, 2, 3)
  seatGeometry()
  const grip = pickUp(3)
  fireEvent.pointerMove(grip, { clientX: 30, clientY: 150 })
  fireEvent.keyDown(card(2).getByRole('button', { name: `${name(2)} verschieben` }), { key: 'ArrowUp' })
  expect(overlay()).toBeNull()
  expect(commanders()).toEqual([name(2), name(1), name(3)])
  fireEvent.pointerUp(grip, { clientX: 30, clientY: 150 })
  expect(commanders()).toEqual([name(2), name(1), name(3)])
})

test('starting a save ends the drag without reordering (#384)', async () => {
  gameApi()
  const props = { group, game: null, currentUserId: uid(1), onSubmit: vi.fn(), onAccessError: vi.fn() }
  const { rerender } = renderApp(<GameEditor {...props} busy={false} />)
  await fill(1, 2, 3)
  seatGeometry()
  const grip = pickUp(3)
  fireEvent.pointerMove(grip, { clientX: 30, clientY: 150 })
  rerender(<AppThemeProvider><MemoryRouter><GameEditor {...props} busy /></MemoryRouter></AppThemeProvider>)
  expect(overlay()).toBeNull()
  fireEvent.pointerUp(grip, { clientX: 30, clientY: 150 })
  expect(commanders()).toEqual([name(1), name(2), name(3)])
})

test('edit keeps saved seats, results, unknown ranks and an unknown date; historical pairs stay valid', async () => {
  const api = gameApi()
  const saved = recorded({ participants: recorded().participants.map((p, i) => ({ ...p, placement: i ? null : 1 })) })
  saved.participants[0].deck.archived = true
  const details = { ...group, members: group.members.filter(member => member.userId !== uid(2)) }
  const { onSubmit } = show(saved, details)
  expect(screen.getByLabelText('Spieldatum')).toHaveValue('')
  expect(screen.getByText('Spieldatum unbekannt')).toBeInTheDocument()
  expect(screen.getAllByRole('region', { name: /^Spieler \d$/ })).toHaveLength(2)
  expect(screen.getByText('Ehemaliges Mitglied · nur erfasste Zuordnung')).toBeInTheDocument()
  expect(screen.getByText('Archiviertes Deck · nur erfasste Zuordnung')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: `${name(2)}: Sieger des Spiels, Platz 1` })).toBeInTheDocument()
  save()
  expect(onSubmit).toHaveBeenCalledWith({ playedOn: null, result: 'WIN', alternateWinCon: false, participants: [
    { userId: uid(2), deckId: deckFor(2).id, startPosition: 1, placement: 1 }, { userId: uid(3), deckId: deckFor(3).id, startPosition: 2 },
  ] })
  expect(api.fetchMock.mock.calls.some(([url]) => url.includes(`/members/${uid(2)}/`))).toBe(false)
  fireEvent.change(screen.getByLabelText('Spieldatum'), { target: { value: '2026-10-31' } })
  save()
  expect(onSubmit.mock.lastCall![0].playedOn).toBe('2026-10-31')
})

test('a former member’s card can only keep its exact recorded pair; duplicates cannot be chosen', async () => {
  gameApi()
  const saved = recorded()
  const details = { ...group, members: group.members.filter(member => member.userId !== uid(2)) }
  show(saved, details)
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 bearbeiten' }))
  expect(card(1).queryByRole('button', { name: 'Deck ändern' })).not.toBeInTheDocument()
  fireEvent.click(card(2).getByRole('button', { name: 'Spieler 2 bearbeiten' }))
  fireEvent.click(card(2).getByRole('button', { name: 'Mitglied ändern' }))
  const members = within(await screen.findByRole('dialog', { name: 'Gruppenmitglied auswählen' }))
  expect(members.queryByRole('button', { name: /Ehemaliges Mitglied/ })).not.toBeInTheDocument()
  expect(members.getByRole('button', { name: /^Same name/ })).toBeInTheDocument()
})

test('Noch ein Spiel carries only active member IDs into a new, otherwise default entry', async () => {
  pinClock(); gameApi()
  show(null, group, [uid(4), uid(2), uid(99)])
  expect(screen.getAllByRole('region', { name: /^Spieler \d$/ })).toHaveLength(4)
  // Roster order, not the previous seats; unknown/departed IDs are dropped.
  expect(card(1).getByText(name(2))).toBeInTheDocument()
  expect(card(2).getByText('Fourth')).toBeInTheDocument()
  expect(card(1).getByText('Noch kein Deck ausgewählt')).toBeInTheDocument()
  expect(card(3).getByRole('button', { name: 'Spieler 3 auswählen' })).toBeInTheDocument()
  expect(screen.getByLabelText('Spieldatum')).toHaveValue(pinnedToday)
  expect(screen.getByRole('button', { name: 'Sieg' })).toHaveAttribute('aria-pressed', 'true')
  await selectGameDeck(2, deckFor(4))
})

test('dirty guard covers date, seats and hidden mode-specific results, not expansion alone', async () => {
  gameApi()
  const register = vi.fn<(blocked: boolean) => () => void>(() => () => {})
  const renderGuarded = () => renderApp(<EditorGuard.Provider value={register}><GameEditor group={group} game={recorded()} currentUserId={uid(1)} busy={false} onSubmit={vi.fn()} onAccessError={vi.fn()} /></EditorGuard.Provider>)
  const view = renderGuarded()
  expect(register.mock.lastCall?.[0]).toBe(false)
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 bearbeiten' }))
  expect(register.mock.lastCall?.[0]).toBe(false)
  mode('Unentschieden'); setResult(2, 'OUT'); mode('Sieg')
  expect(register.mock.lastCall?.[0]).toBe(true)
  view.unmount()
  renderGuarded()
  fireEvent.change(screen.getByLabelText('Spieldatum'), { target: { value: '2026-10-30' } })
  expect(register.mock.lastCall?.[0]).toBe(true)
  fireEvent.change(screen.getByLabelText('Spieldatum'), { target: { value: '' } })
  expect(register.mock.lastCall?.[0]).toBe(false)
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 bearbeiten' }))
  fireEvent.click(card(1).getByRole('button', { name: / verschieben$/ }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Spieler 1 nach unten' }))
  expect(register.mock.lastCall?.[0]).toBe(true)
})

test('a pending quick-profile creation locks its picker, guards navigation and resolves into its own slot', async () => {
  const api = gameApi(), pending = deferred()
  api.next(`/api/groups/${group.id}/quick-profiles`, () => pending.promise, 'POST')
  api.next(`/api/groups/${group.id}/members/${uid(7)}/decks`, () => response([]))
  const register = vi.fn<(blocked: boolean, pending?: boolean) => () => void>(() => () => {})
  renderApp(<EditorGuard.Provider value={register}><GameEditor group={group} game={null} currentUserId={uid(1)} busy={false} onSubmit={vi.fn()} onAccessError={vi.fn()} /></EditorGuard.Provider>)
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 auswählen' }))
  const dialog = await screen.findByRole('dialog', { name: 'Gruppenmitglied auswählen' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Schnellprofil erstellen' }))
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Schließen' })).toBeDisabled())
  expect(register.mock.lastCall).toEqual([true, true, undefined])
  fireEvent.keyDown(dialog, { key: 'Escape' })
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)) })
  expect(screen.getByRole('dialog', { name: 'Gruppenmitglied auswählen' })).toBeInTheDocument()
  expect(within(dialog).getByRole('button', { name: 'Owner · Mit Benutzerkonto · Du' })).toHaveAttribute('aria-disabled', 'true')
  await act(async () => pending.resolve(response({ userId: uid(7), username: 'Late Cat', role: 'MEMBER', quickProfile: true }, 201)))
  expect(await screen.findByRole('heading', { name: 'Deck für Late Cat erstellen' })).toBeInTheDocument()
})

test('contextual Back/Cancel of a dirty nested deck draft asks first; staying keeps it, discarding returns to the deck picker', async () => {
  gameApi()
  show()
  await selectGameMember(1, 'Owner')
  fireEvent.click(await within(await screen.findByRole('dialog', { name: 'Deck auswählen' })).findByRole('button', { name: /Deck erstellen/ }))
  const deckName = await screen.findByRole('textbox', { name: /Deckname/ })
  const form = screen.getByRole('textbox', { name: /Deckname/ }).closest('form')!
  expect(form.closest('[data-parchment-sheet]')).toBeInTheDocument()
  expect(within(form).getByRole('button', { name: 'Abbrechen' }).querySelector('.wax-caption')).toHaveTextContent('Abbrechen')
  expect(within(form).getByRole('button', { name: 'Deck erstellen' }).querySelector('.wax-caption')).toHaveTextContent('Deck erstellen')
  expect(document.querySelector('[data-stone-backdrop]')).toBeNull()
  // A clean nested draft leaves without a question.
  fireEvent.click(screen.getByRole('button', { name: 'Zurück' }))
  fireEvent.click(await within(await screen.findByRole('dialog', { name: 'Deck auswählen' })).findByRole('button', { name: /Deck erstellen/ }))
  fireEvent.change(await screen.findByRole('textbox', { name: /Deckname/ }), { target: { value: 'Half-built' } })
  expect(deckName).not.toBeInTheDocument()
  for (const action of ['Abbrechen', 'Zurück']) {
    fireEvent.click(screen.getByRole('button', { name: action }))
    const confirm = within(await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' }))
    fireEvent.click(confirm.getByRole('button', { name: 'Im Editor bleiben' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('textbox', { name: /Deckname/ })).toHaveValue('Half-built')
  }
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' })).getByRole('button', { name: 'Verwerfen und zurück' }))
  expect(await screen.findByRole('dialog', { name: 'Deck auswählen' })).toBeInTheDocument()
  expect(screen.queryByRole('textbox', { name: /Deckname/ })).not.toBeInTheDocument()
})

test('a quick profile created through Mitglied ändern on an assigned card replaces that member and opens its deck creation', async () => {
  const api = gameApi(), pending = deferred()
  api.next(`/api/groups/${group.id}/quick-profiles`, () => pending.promise, 'POST')
  api.next(`/api/groups/${group.id}/members/${uid(7)}/decks`, () => response([]))
  show()
  await fill(1, 2)
  selectGameWinner(name(1))
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 bearbeiten' }))
  fireEvent.click(card(1).getByRole('button', { name: 'Mitglied ändern' }))
  const dialog = await screen.findByRole('dialog', { name: 'Gruppenmitglied auswählen' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Schnellprofil erstellen' }))
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Schließen' })).toBeDisabled())
  await act(async () => pending.resolve(response({ userId: uid(7), username: 'New Cat', role: 'MEMBER', quickProfile: true }, 201)))
  expect(await screen.findByRole('heading', { name: 'Deck für New Cat erstellen' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  // The member change applied: Owner, its deck and the dependent winner are gone from this card.
  const picker = within(await screen.findByRole('dialog', { name: 'Deck auswählen' }))
  expect(picker.getByText('New Cat · Schnellprofil')).toBeInTheDocument()
  const background = within(screen.getByRole('region', { name: 'Spieler 1', hidden: true }))
  expect(background.getByText('New Cat')).toBeInTheDocument()
  expect(background.queryByText('Deck 1')).not.toBeInTheDocument()
  expect(screen.queryByRole('img', { name: /Sieger des Spiels, Platz 1/, hidden: true })).not.toBeInTheDocument()
})

test.each(['create', 'edit'])('%s rejects manual and programmatic future dates without losing the draft', async operation => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 16, 12))
  gameApi()
  const { onSubmit } = show(operation === 'edit' ? recorded() : null)
  if (operation === 'create') { await fill(1, 2); selectGameWinner(name(1)) }
  const field = screen.getByLabelText('Spieldatum')
  expect(field).toHaveAttribute('max', '2026-11-16')
  fireEvent.change(field, { target: { value: '2026-11-17' } })
  save()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(field).toHaveValue('2026-11-17')
  expect(field).toHaveAttribute('aria-invalid', 'true')
  expect(field).toHaveAccessibleDescription(futurePlayedOn)
  expect(field).toHaveFocus()
  expect(screen.getAllByRole('region', { name: /^Spieler \d$/ })).toHaveLength(operation === 'create' ? 4 : 2)
  expect(screen.getByRole('img', { name: `${name(operation === 'create' ? 1 : 2)}: Sieger des Spiels, Platz 1` })).toBeInTheDocument()
  fireEvent.change(field, { target: { value: '10000-01-01' } })
  save()
  expect(onSubmit).not.toHaveBeenCalled()
  expect(field).toHaveAccessibleDescription(invalidPlayedOn)
  // The submit handler also protects scripted submit events, independent of native picker limits.
  fireEvent.submit(screen.getByRole('form'))
  expect(onSubmit).not.toHaveBeenCalled()
  for (const date of ['2026-11-15', '2026-11-16']) {
    fireEvent.change(field, { target: { value: date } })
    save()
    expect(onSubmit.mock.lastCall![0]).toMatchObject({ playedOn: date, playedOnTimeZone: browserTimeZone() })
  }
  expect(onSubmit).toHaveBeenCalledTimes(2)
})

test('Save rechecks today and the current zone across midnight, even without a picker refresh', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 16, 23, 59))
  gameApi(); const { onSubmit } = show(recorded())
  const field = screen.getByLabelText('Spieldatum')
  expect(field).toHaveAttribute('max', '2026-11-16')
  fireEvent.change(field, { target: { value: '2026-11-17' } })
  save()
  expect(onSubmit).not.toHaveBeenCalled()
  vi.setSystemTime(new Date(2026, 10, 17, 0, 1))
  const original = Intl.DateTimeFormat
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function (...args) { return new original(args[0], { ...args[1], timeZone: args[1]?.timeZone ?? 'Pacific/Kiritimati' }) })
  save()
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ playedOn: '2026-11-17', playedOnTimeZone: 'Pacific/Kiritimati' }))
  expect(field).toHaveAttribute('max', '2026-11-17')
  // A changed device clock/zone can also move the local calendar backwards.
  vi.setSystemTime(new Date(2026, 10, 16, 23, 59))
  save()
  expect(onSubmit).toHaveBeenCalledTimes(1)
  expect(field).toHaveAccessibleDescription(futurePlayedOn)
})

test('an open picker maximum refreshes on interval and window focus without resetting the draft date', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 10, 16, 23, 59, 59))
  gameApi(); show(recorded({ playedOn: '2000-02-29' }))
  fireEvent.focus(window)
  const field = screen.getByLabelText('Spieldatum')
  expect(field).toHaveAttribute('max', '2026-11-16')
  act(() => vi.advanceTimersByTime(30_000))
  expect(field).toHaveAttribute('max', '2026-11-17')
  vi.setSystemTime(new Date(2026, 10, 18, 0, 1))
  fireEvent(document, new Event('visibilitychange'))
  expect(field).toHaveAttribute('max', '2026-11-18')
  expect(field).toHaveValue('2000-02-29')
})

test.each(['missing', 'invalid', 'unsupported'])('unavailable browser zone (%s) blocks dated saves but permits unknown dates', async failure => {
  gameApi(); const { onSubmit } = show(recorded({ playedOn: '2000-02-29' }))
  const original = Intl.DateTimeFormat
  if (failure === 'unsupported') vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => { throw new Error('unavailable') })
  else vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function (...args) {
    if (args[1]?.timeZone) return new original(...args)
    return { resolvedOptions: () => ({ timeZone: failure === 'missing' ? '' : 'Mars/Olympus' }) } as Intl.DateTimeFormat
  })
  save()
  expect(onSubmit).not.toHaveBeenCalled()
  const field = screen.getByLabelText('Spieldatum')
  expect(field).toHaveValue('2000-02-29')
  expect(field).toHaveAccessibleDescription(missingPlayedOnZone)
  fireEvent.change(field, { target: { value: '' } })
  save()
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ playedOn: null }))
  expect(onSubmit.mock.lastCall![0]).not.toHaveProperty('playedOnTimeZone')
})

test('partial rankings ask on parchment with a focused pencil seal above the winner-only ink button (#462)', async () => {
  allowMotion()
  gameApi(); const { onSubmit } = show()
  await fill(1, 2, 3)
  selectGameWinner(name(2))
  setResult(3, '2')
  save()
  const dialog = await screen.findByRole('dialog', { name: 'Fehlende Platzierungen' })
  expect(dialog.closest('[data-parchment-dialog]')).toBeInTheDocument()
  expect(within(dialog).getAllByRole('button').map(button => button.textContent)).toEqual(['Anpassen', 'Spiel ohne Platzierungen speichern'])
  const seal = within(dialog).getByRole('button', { name: 'Anpassen' })
  expect(seal.querySelector('.wax-seal')).toBeInTheDocument()
  expect(seal).toHaveFocus()
  fireEvent.click(seal)
  // Rolling up, the winner-only action cannot save any more.
  fireEvent.click(within(dialog).getByRole('button', { name: 'Spiel ohne Platzierungen speichern', hidden: true }))
  await waitFor(() => expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument())
  expect(onSubmit).not.toHaveBeenCalled()
})

/** #548: the next animation frame and the task after it, in fake time. */
const NEXT_FRAME = 20

test.each(['choose', 'close', 'Escape', 'backdrop', 'create'])('stacked pickers on %s roll up only the deck sheet; the member sheet disappears beneath it (#548)', async action => {
  allowMotion()
  animateDialogs()
  gameApi(); show()
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 auswählen' }))
  const members = screen.getByRole('dialog', { name: 'Gruppenmitglied auswählen' })
  const other = within(members).getByRole('button', { name: /^Fourth/ })
  // #509: a member can be chosen only once the member sheet has unrolled and shows its list.
  await dialogsSettled()
  await selectGameMember(1, name(1))
  const decks = screen.getByRole('dialog', { name: 'Deck auswählen' })
  // While the member's decks load, the deck sheet waits invisibly, so it unrolls straight to the list's size.
  expect(decks).toHaveAttribute('data-phase', 'waiting')
  const choose = await within(decks).findByRole('button', { name: /Deck 1/ })
  expect(decks).not.toHaveAttribute('data-phase', 'waiting')
  const close = within(decks).getByRole('button', { name: 'Schließen' })
  const create = within(decks).getByRole('button', { name: 'Deck erstellen' })
  await dialogsSettled()
  for (const sheet of [members, decks]) {
    expect(sheet.closest('[data-parchment-dialog]')).toBeInTheDocument()
    expect(sheet.querySelector('.wax-seal')).not.toBeInTheDocument()
    expect(sheet).toHaveAttribute('data-phase', 'open')
  }
  expect(members).toHaveAttribute('inert')
  expect(decks).not.toHaveAttribute('inert')
  fireEvent.click(other)
  fireEvent.click(within(members).getByRole('button', { name: 'Schließen', hidden: true }))
  expect(screen.getAllByRole('dialog')).toEqual([decks])
  expect(decks).toContainElement(document.activeElement as HTMLElement)
  vi.useFakeTimers()
  const focus = vi.spyOn(HTMLElement.prototype, 'focus')
  if (action === 'Escape') fireEvent.keyDown(decks, { key: 'Escape' })
  else if (action === 'backdrop') {
    const backdrop = decks.closest('.MuiDialog-container')!
    fireEvent.mouseDown(backdrop)
    fireEvent.click(backdrop)
  } else fireEvent.click(action === 'create' ? create : action === 'choose' ? choose : close)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  if (action === 'choose') {
    // The interim focus does not scroll the page beneath the sheet.
    const deckButton = card(1).getByRole('button', { name: 'Deck auswählen' })
    const calls = focus.mock.calls.filter((_, i) => focus.mock.contexts[i] === deckButton)
    expect(calls.length).toBeGreaterThan(0)
    for (const call of calls) expect(call).toEqual([{ preventScroll: true }])
  }
  // The revealed deck sheet fades its content and rolls up; the member sheet rests beneath it without its own fade
  // or roll-up and disappears at once when the deck sheet starts to roll.
  expect(decks).toHaveAttribute('data-rolling-up')
  expect(getComputedStyle(decks).animation).toContain(`${ROLL_UP_DURATION}ms`)
  expect(getComputedStyle(decks).getPropertyValue('--roll-delay')).toBe(`${INK_FADE}ms`)
  expect(members).not.toHaveAttribute('data-rolling-up')
  expect(members).toHaveAttribute('data-vanishing', 'revealed')
  expect(getComputedStyle(members).getPropertyValue('--vanish-delay')).toBe(`${INK_FADE}ms`)
  for (const sheet of [members, decks]) expect(sheet).toHaveAttribute('inert')
  for (const stale of [other, choose, close, create]) fireEvent.click(stale)
  if (action === 'create') expect(screen.getByRole('heading', { name: 'Deck für Owner erstellen' })).toBeInTheDocument()
  else {
    // #548: the seat beneath does not change while the deck sheet rolls up. It has no toggle yet, so its unchanged deck
    // button takes the focus at once (PO decision).
    expect(card(1).getByRole('button', { name: 'Deck auswählen' })).toHaveFocus()
    expect(card(1).getByText('Noch kein Deck ausgewählt')).toBeInTheDocument()
    expect(card(1).queryByRole('button', { name: 'Spieler 1 bearbeiten' })).not.toBeInTheDocument()
  }
  act(() => vi.advanceTimersByTime(CLOSE_DURATION - 1))
  expect([members, decks].every(sheet => sheet.isConnected)).toBe(true)
  if (action === 'choose') expect(card(1).queryByText('Commander 1')).not.toBeInTheDocument()
  act(() => vi.advanceTimersByTime(2))
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
  if (action === 'choose') {
    // The seat updates once the frame in which the deck sheet left has been drawn.
    expect(card(1).queryByText('Commander 1')).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(NEXT_FRAME))
    // Once the deck sheet has left, the seat shows the deck, collapses and its toggle takes the focus over.
    const toggle = card(1).getByRole('button', { name: 'Spieler 1 bearbeiten' })
    expect(toggle).toHaveFocus()
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(card(1).getByText('Commander 1')).toBeInTheDocument()
  } else if (action === 'create') {
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
    expect(screen.getAllByRole('dialog', { hidden: true })).toEqual([screen.getByRole('dialog', { name: 'Deck auswählen' })])
  } else expect(card(1).getByRole('button', { name: 'Deck auswählen' })).toHaveFocus()
})

test('Escape while the deck sheet still unrolls rolls it up at once; the member sheet disappears at once beneath it (#548)', async () => {
  allowMotion()
  animateDialogs()
  gameApi(); show()
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 auswählen' }))
  const members = screen.getByRole('dialog', { name: 'Gruppenmitglied auswählen' })
  await selectGameMember(1, name(1))
  const decks = screen.getByRole('dialog', { name: 'Deck auswählen' })
  await within(decks).findByRole('button', { name: /Deck 1/ })
  expect(decks).toHaveAttribute('data-phase', 'closed')
  // The closed roll's hold ends; its listener is attached by a passive effect, so report the end until it is heard.
  await waitFor(() => {
    const held = new Event('animationend', { bubbles: true })
    Object.defineProperty(held, 'animationName', { value: holdClosed.name })
    act(() => { decks.dispatchEvent(held) })
    expect(decks).toHaveAttribute('data-phase', 'travel')
  })
  vi.useFakeTimers()
  fireEvent.keyDown(decks, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(decks).toHaveAttribute('data-rolling-up')
  expect(getComputedStyle(decks).getPropertyValue('--roll-delay')).toBe('')
  expect(members).toHaveAttribute('data-vanishing', 'blank')
  expect(getComputedStyle(members).getPropertyValue('--vanish-delay')).toBe('')
  act(() => vi.advanceTimersByTime(ROLL_UP_DURATION - 1))
  expect([members, decks].every(sheet => sheet.isConnected)).toBe(true)
  act(() => vi.advanceTimersByTime(2))
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
})

const otherDeck = { ...deckFor(9), name: 'Zweitdeck' }
/** #548: a recorded game whose first seat (Same name …0002) owns a second deck; opens that seat's deck picker. */
async function openDeckChange(game = recorded()) {
  allowMotion()
  const api = gameApi()
  api.next(`/api/groups/${group.id}/members/${uid(2)}/decks`, () => response([deckFor(2), otherDeck]))
  const view = show(game)
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 bearbeiten' }))
  fireEvent.click(card(1).getByRole('button', { name: 'Deck ändern' }))
  const decks = await screen.findByRole('dialog', { name: 'Deck auswählen' })
  const entries = { other: await within(decks).findByRole('button', { name: /Zweitdeck/ }), recorded: within(decks).getByRole('button', { name: /Deck 2/ }) }
  return { ...view, decks, entries }
}

test('a deck chosen in a standalone picker reaches the seat once the sheet has left; the toggle keeps the focus (#548)', async () => {
  const { decks, entries } = await openDeckChange()
  vi.useFakeTimers()
  fireEvent.click(entries.other)
  expect(decks).toHaveAttribute('data-rolling-up')
  // Nothing beneath changes while the sheet rolls up; the focus is back on the seat's toggle at once.
  const toggle = card(1).getByRole('button', { name: 'Spieler 1 einklappen' })
  expect(toggle).toHaveFocus()
  expect(card(1).getByText('Commander 2')).toBeInTheDocument()
  expect(card(1).queryByText('Commander 9')).not.toBeInTheDocument()
  act(() => vi.advanceTimersByTime(CLOSE_DURATION - 1))
  expect(card(1).getByRole('button', { name: 'Deck ändern' })).toBeInTheDocument()
  act(() => vi.advanceTimersByTime(2))
  expect(decks).not.toBeInTheDocument()
  // The seat updates once the frame in which the sheet left has been drawn.
  expect(card(1).queryByText('Commander 9')).not.toBeInTheDocument()
  act(() => vi.advanceTimersByTime(NEXT_FRAME))
  expect(card(1).getByText('Commander 9')).toBeInTheDocument()
  expect(card(1).queryByText('Commander 2')).not.toBeInTheDocument()
  expect(toggle).toHaveFocus()
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
})

test('saving while the deck sheet still rolls up saves the chosen deck once (#548)', async () => {
  const { entries, onSubmit } = await openDeckChange()
  vi.useFakeTimers()
  fireEvent.click(entries.other)
  save()
  expect(onSubmit).toHaveBeenCalledOnce()
  expect(onSubmit.mock.lastCall![0].participants.map((p: { userId: string; deckId: string }) => [p.userId, p.deckId]))
    .toEqual([[uid(2), otherDeck.id], [uid(3), deckFor(3).id]])
  act(() => vi.advanceTimersByTime(CLOSE_DURATION + 1))
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
  expect(card(1).getAllByText('Commander 9')).toHaveLength(1)
  expect(card(2).getByText('Commander 3')).toBeInTheDocument()
  expect(onSubmit).toHaveBeenCalledOnce()
})

test('reopening the picker during the roll-up shows the chosen deck; the earlier sheet leaving applies nothing again (#548)', async () => {
  const { entries } = await openDeckChange()
  vi.useFakeTimers()
  fireEvent.click(entries.other)
  // Another picker opened right away: the seat takes the chosen deck first.
  fireEvent.click(card(1).getByRole('button', { name: 'Deck ändern' }))
  // The page beneath the open picker is hidden from assistive technology.
  const seat = within(screen.getByRole('region', { name: 'Spieler 1', hidden: true }))
  expect(seat.getByText('Commander 9')).toBeInTheDocument()
  const reopened = screen.getByRole('dialog', { name: 'Deck auswählen' })
  expect(within(reopened).getByRole('button', { name: /Zweitdeck/ })).toHaveClass('Mui-selected')
  // The first sheet leaves while the second is open: nothing changes.
  act(() => vi.advanceTimersByTime(CLOSE_DURATION + 1))
  expect(screen.getByRole('dialog', { name: 'Deck auswählen' })).toBe(reopened)
  expect(seat.getByText('Commander 9')).toBeInTheDocument()
  // The second choice is applied once its own sheet has left, and stays.
  fireEvent.click(within(reopened).getByRole('button', { name: /Deck 2/ }))
  act(() => vi.advanceTimersByTime(CLOSE_DURATION + 1))
  expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
  expect(card(1).getByText('Commander 2')).toBeInTheDocument()
  expect(card(1).queryByText('Commander 9')).not.toBeInTheDocument()
  expect(card(2).getByText('Commander 3')).toBeInTheDocument()
})

test('a deck chosen for a seat stays with that seat when another seat is changed during the roll-up (#548)', async () => {
  const { entries } = await openDeckChange()
  vi.useFakeTimers()
  fireEvent.click(entries.other)
  fireEvent.click(card(2).getByRole('button', { name: 'Spieler 2 bearbeiten' }))
  expect(card(1).getByText('Commander 9')).toBeInTheDocument()
  expect(card(2).getByRole('button', { name: 'Spieler 2 einklappen' })).toHaveAttribute('aria-expanded', 'true')
  act(() => vi.advanceTimersByTime(CLOSE_DURATION + 1))
  expect(card(1).getByText('Commander 9')).toBeInTheDocument()
  expect(card(2).getByText('Commander 3')).toBeInTheDocument()
  expect(card(2).getByRole('button', { name: 'Spieler 2 einklappen' })).toHaveAttribute('aria-expanded', 'true')
})

test('leaving the editor while the deck sheet rolls up applies nothing afterwards (#548)', async () => {
  const errors = vi.spyOn(console, 'error')
  const { entries, unmount } = await openDeckChange()
  vi.useFakeTimers()
  fireEvent.click(entries.other)
  unmount()
  act(() => vi.advanceTimersByTime(CLOSE_DURATION + 1))
  expect(document.querySelector('[data-parchment-dialog], [data-seat-key]')).toBeNull()
  expect(errors).not.toHaveBeenCalled()
})

test('leaving the editor after the deck sheet has left but before the seat updates cancels the update (#548)', async () => {
  const errors = vi.spyOn(console, 'error')
  const { entries, unmount } = await openDeckChange()
  vi.useFakeTimers()
  fireEvent.click(entries.other)
  act(() => vi.advanceTimersByTime(CLOSE_DURATION + 1))
  expect(card(1).queryByText('Commander 9')).not.toBeInTheDocument()
  expect(vi.getTimerCount()).toBeGreaterThan(0)
  unmount()
  // Nothing is left to run: the pending seat update was cancelled with the editor.
  expect(vi.getTimerCount()).toBe(0)
  act(() => vi.advanceTimersByTime(NEXT_FRAME))
  expect(errors).not.toHaveBeenCalled()
})

test.each([['another', true], ['the recorded', false]] as const)('choosing %s deck guards leaving at once while its sheet rolls up (#548)', async (_which, guarded) => {
  allowMotion()
  gameApi().next(`/api/groups/${group.id}/members/${uid(2)}/decks`, () => response([deckFor(2), otherDeck]))
  const register = vi.fn<(blocked: boolean, pending?: boolean) => () => void>(() => () => {})
  renderApp(<EditorGuard.Provider value={register}><GameEditor group={group} game={recorded()} currentUserId={uid(1)} busy={false} onSubmit={vi.fn()} onAccessError={vi.fn()} /></EditorGuard.Provider>)
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 bearbeiten' }))
  fireEvent.click(card(1).getByRole('button', { name: 'Deck ändern' }))
  const decks = await screen.findByRole('dialog', { name: 'Deck auswählen' })
  const entry = await within(decks).findByRole('button', { name: guarded ? /Zweitdeck/ : /Deck 2/ })
  expect(register.mock.lastCall?.[0]).toBe(false)
  vi.useFakeTimers()
  fireEvent.click(entry)
  // The seat still shows the recorded deck, yet leaving now would ask first if the draft changed.
  expect(card(1).getByText('Commander 2')).toBeInTheDocument()
  expect(register.mock.lastCall).toEqual(guarded ? [true, false] : [false, false, undefined])
  act(() => vi.advanceTimersByTime(CLOSE_DURATION + 1))
  expect(register.mock.lastCall?.[0]).toBe(guarded)
})

test('under reduced motion the seat takes a chosen deck at once (#548)', async () => {
  gameApi(); show()
  await selectGameMember(1, name(1))
  const decks = screen.getByRole('dialog', { name: 'Deck auswählen' })
  fireEvent.click(await within(decks).findByRole('button', { name: /Deck 1/ }))
  const toggle = card(1).getByRole('button', { name: 'Spieler 1 bearbeiten' })
  expect(toggle).toHaveFocus()
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(card(1).getByText('Commander 1')).toBeInTheDocument()
  await waitFor(() => expect(screen.queryAllByRole('dialog', { hidden: true })).toEqual([]))
})

test('a game saved while the stacked deck sheet rolls up includes the deck just chosen (#548)', async () => {
  allowMotion()
  gameApi(); const { onSubmit } = show()
  await selectGamePlayer(1, name(2), deckFor(2))
  selectGameWinner(name(2))
  await selectGameMember(2, name(3))
  const decks = screen.getByRole('dialog', { name: 'Deck auswählen' })
  const entry = await within(decks).findByRole('button', { name: /Deck 3/ })
  vi.useFakeTimers()
  fireEvent.click(entry)
  expect(card(2).queryByText('Commander 3')).not.toBeInTheDocument()
  save()
  expect(onSubmit).toHaveBeenCalledOnce()
  expect(onSubmit.mock.lastCall![0].participants.map((p: { userId: string; deckId: string }) => [p.userId, p.deckId]))
    .toEqual([[uid(2), deckFor(2).id], [uid(3), deckFor(3).id]])
})

test('another member uncovers the same sheet and focuses the previous choice (#480)', async () => {
  allowMotion()
  gameApi().next(`/api/groups/${group.id}/members/${uid(4)}/decks`, () => response([]))
  show()
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 auswählen' }))
  const members = screen.getByRole('dialog')
  const fourth = within(members).getByRole('button', { name: /^Fourth/ })
  fireEvent.click(fourth)
  const decks = screen.getByRole('dialog', { name: 'Deck auswählen' })
  fireEvent.click(await within(decks).findByRole('button', { name: 'Anderes Mitglied auswählen' }))
  expect(decks).toHaveAttribute('inert')
  expect(screen.getByRole('dialog')).toBe(members)
  expect(members).not.toHaveAttribute('inert')
  expect(fourth).toHaveFocus()
})

test('a standalone deck picker exits before a fresh member picker opens (#480)', async () => {
  allowMotion()
  gameApi().next(`/api/groups/${group.id}/members/${uid(4)}/decks`, () => response([]))
  show(null, group, [uid(4)])
  fireEvent.click(card(1).getByRole('button', { name: 'Deck auswählen' }))
  const decks = screen.getByRole('dialog')
  const other = await within(decks).findByRole('button', { name: 'Anderes Mitglied auswählen' })
  vi.useFakeTimers()
  fireEvent.click(other)
  fireEvent.click(other)
  // The revealed sheet fades its content before it rolls down.
  act(() => vi.advanceTimersByTime(CLOSE_DURATION - 1))
  expect(screen.getAllByRole('dialog', { hidden: true })).toEqual([decks])
  expect(decks).toHaveAttribute('inert')
  act(() => vi.advanceTimersByTime(2))
  expect(decks).not.toBeInTheDocument()
  expect(screen.getByRole('dialog', { name: 'Gruppenmitglied auswählen' })).toBeInTheDocument()
})

test('a former member keeps the recorded pair and closes only the member sheet (#480)', async () => {
  allowMotion()
  gameApi()
  show(recorded(), { ...group, members: group.members.filter(member => member.userId !== uid(2)) })
  fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 bearbeiten' }))
  fireEvent.click(card(1).getByRole('button', { name: 'Mitglied ändern' }))
  const members = screen.getByRole('dialog')
  fireEvent.click(within(members).getByRole('button', { name: /Ehemaliges Mitglied/ }))
  expect(screen.getAllByRole('dialog', { hidden: true })).toEqual([members])
  expect(members).toHaveAttribute('inert')
  expect(card(1).getByRole('button', { name: 'Spieler 1 bearbeiten' })).toHaveFocus()
  expect(card(1).getByText('Commander 2')).toBeInTheDocument()
  await waitFor(() => expect(members).not.toBeInTheDocument())
})

test('discarding a nested deck draft is a trash seal; staying keeps the focus and a stale discard is ignored (#462)', async () => {
  allowMotion()
  gameApi(); show()
  await selectGameMember(1, 'Owner')
  fireEvent.click(await within(await screen.findByRole('dialog', { name: 'Deck auswählen' })).findByRole('button', { name: /Deck erstellen/ }))
  fireEvent.change(await screen.findByRole('textbox', { name: /Deckname/ }), { target: { value: 'Half-built' } })
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  const dialog = await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' })
  expect(dialog.closest('[data-parchment-dialog]')).toBeInTheDocument()
  expect(within(dialog).getAllByRole('button').map(button => button.textContent)).toEqual(['Verwerfen und zurück', 'Im Editor bleiben'])
  const seal = within(dialog).getByRole('button', { name: 'Verwerfen und zurück' })
  expect(seal.querySelector('.wax-seal')).toBeInTheDocument()
  expect(within(dialog).getByRole('button', { name: 'Im Editor bleiben' })).toHaveFocus()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Im Editor bleiben' }))
  fireEvent.click(seal)
  await waitFor(() => expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument())
  expect(screen.getByRole('textbox', { name: /Deckname/ })).toHaveValue('Half-built')
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  const again = await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' })
  fireEvent.click(within(again).getByRole('button', { name: 'Verwerfen und zurück' }))
  // The sheet rolls up over the editor while the deck picker opens.
  expect(await screen.findByRole('dialog', { name: 'Deck auswählen' })).toBeInTheDocument()
  expect(again).toBeInTheDocument()
  expect(screen.queryByRole('textbox', { name: /Deckname/ })).not.toBeInTheDocument()
})

// #469: an explicit entry positions the player section once and unrolls only the initial cards once.
describe('entry into the new-game editor (#469)', () => {
  const unrolling = () => [...document.querySelectorAll('[data-parchment-unroll]')].map(node => node.getAttribute('aria-label'))
  // The file prefers reduced motion for its dialogs (#462); the entry unroll needs motion unless a test opts out.
  beforeEach(allowMotion)
  // jsdom has no AnimationEvent, so React listens for the prefixed name there; both names cover either case.
  const animationEnd = (node: Element) => act(() => { for (const type of ['animationend', 'webkitAnimationEnd']) node.dispatchEvent(new Event(type, { bubbles: true })) })
  // Layout before the jump (jsdom's viewport is 768px high): the "Spieler" sheet and the four default cards.
  type Layout = { section: number; firstCard: number; cardHeight: number; gap: number }
  const visible: Layout = { section: 100, firstCard: 220, cardHeight: 100, gap: 16 }
  const belowFold: Layout = { section: 1200, firstCard: 1320, cardHeight: 100, gap: 16 }
  function enter(layout: Layout) {
    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const shift = scrollTo.mock.calls.length ? (scrollTo.mock.calls[0][0] as ScrollToOptions).top! : 0
      if (this.matches('[data-parchment-sheet]:has(#game-players-heading)')) return DOMRect.fromRect({ y: layout.section - shift, height: 100 })
      const seat = this.getAttribute('data-seat-key')
      if (seat === null) return DOMRect.fromRect({ y: 0, height: 0 })
      return DOMRect.fromRect({ y: layout.firstCard + Number(seat) * (layout.cardHeight + layout.gap) - shift, height: layout.cardHeight })
    })
    gameApi()
    const onSubmit = vi.fn()
    renderApp(<GameEditor entry group={group} game={null} currentUserId={uid(1)} busy={false} onSubmit={onSubmit} onAccessError={vi.fn()} />)
    return scrollTo
  }

  test('jumps to the player section once and focuses its heading without opening a picker', async () => {
    const scrollTo = enter(belowFold)
    expect(scrollTo).toHaveBeenCalledTimes(1)
    expect(scrollTo).toHaveBeenCalledWith({ top: 1184, behavior: 'instant' })
    expect(screen.getByRole('heading', { level: 3, name: 'Spieler' })).toHaveFocus()
    expect(pickerOpen('Gruppenmitglied auswählen')).not.toBeInTheDocument()
    // Picker return, asynchronous deck loads, reordering, details and window refocus never jump again.
    await fill(1, 2)
    fireEvent.click(card(1).getByRole('button', { name: 'Spieler 1 bearbeiten' }))
    fireEvent.keyDown(card(1).getByRole('button', { name: `${name(1)} verschieben` }), { key: 'ArrowDown' })
    fireEvent.focus(window)
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })

  test('does not move a player section whose four default cards are already visible', () => {
    const scrollTo = enter(visible)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 3, name: 'Spieler' })).toHaveFocus()
  })

  // PO review: a visible heading and first card are not enough; all four default cards must be in view.
  test('moves on until all four default cards are visible, with the heading at the top', () => {
    const scrollTo = enter({ section: 300, firstCard: 420, cardHeight: 100, gap: 16 })
    // The fourth card ends at 420 + 3 × 116 + 100 = 868px, below the 768px viewport.
    expect(scrollTo).toHaveBeenCalledWith({ top: 284, behavior: 'instant' })
  })

  test('when the cards do not all fit, they win over the heading but the first card stays in view', () => {
    // Heading and cards span 1000–1768px, more than the 768px viewport: the fourth card is aligned to the bottom
    // edge (1768 + 16 − 768) and the heading is cut at the top instead.
    const partly = enter({ section: 1000, firstCard: 1120, cardHeight: 150, gap: 16 })
    expect(partly).toHaveBeenCalledWith({ top: 1016, behavior: 'instant' })
    vi.restoreAllMocks(); cleanup()
    // Even the cards alone are taller than the viewport: the first card is aligned to the top edge.
    const tall = enter({ section: 1000, firstCard: 1120, cardHeight: 240, gap: 16 })
    expect(tall).toHaveBeenCalledWith({ top: 1104, behavior: 'instant' })
  })

  test('the initial cards unroll once; added cards and later updates never replay it', async () => {
    enter(belowFold)
    expect(unrolling()).toEqual(['Spieler 1', 'Spieler 2', 'Spieler 3', 'Spieler 4'])
    const first = screen.getByRole('region', { name: 'Spieler 1' })
    // The roll's own end and animations inside the card do not count; the sheet's clip ending does.
    animationEnd(first.querySelector('button')!)
    expect(unrolling()).toContain('Spieler 1')
    animationEnd(first)
    expect(unrolling()).toEqual(['Spieler 2', 'Spieler 3', 'Spieler 4'])
    for (const slot of [2, 3, 4]) animationEnd(screen.getByRole('region', { name: `Spieler ${slot}` }))
    expect(unrolling()).toEqual([])
    await fill(1)
    fireEvent.click(screen.getByRole('button', { name: 'Spieler hinzufügen' }))
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.getAllByRole('region', { name: /^Spieler \d$/ }).length).toBeGreaterThanOrEqual(4)
    expect(unrolling()).toEqual([])
  })

  test('cards that never report the end of their unroll come to rest anyway', async () => {
    enter(belowFold)
    expect(unrolling()).toHaveLength(4)
    await waitFor(() => expect(unrolling()).toEqual([]), { timeout: 2000 })
  })

  test('reduced motion shows the cards at rest at once', () => {
    preferReducedMotion()
    enter(belowFold)
    expect(unrolling()).toEqual([])
    expect(screen.getByRole('heading', { level: 3, name: 'Spieler' })).toHaveFocus()
  })

  test('without an entry the editor neither moves, focuses the players nor unrolls', () => {
    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    pinClock(); gameApi(); show()
    expect(scrollTo).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 3, name: 'Spieler' })).not.toHaveFocus()
    expect(unrolling()).toEqual([])
  })
})
