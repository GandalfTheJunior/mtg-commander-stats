import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, inject, test, vi } from 'vitest'
import App from '../../app/App'
import { renderApp } from '../../test/renderApp'
import { gameCard, selectGameDeck, selectGamePlayer, selectGameWinner } from '../../test/gameEntry'
import { preferReducedMotion } from '../../test/motion'
import { deckFor, deferred, group, members, response, uid } from '../../test/gameFixtures'
import { problem, runningGame, runningGamesServer, seatFor, stopped } from '../../test/runningGameFixtures'

vi.setConfig({ testTimeout: Math.max(10_000, inject('testTimeout')) })
beforeEach(preferReducedMotion)
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })

const games = `/playgroups/${group.id}/games`
const page = `${games}/running/${uid(50)}`
const open = (path: string) => renderApp(<App />, path)
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = async (name: string | RegExp) => { fireEvent.click(await screen.findByRole('button', { name })) }
const returnToForeground = async () => { await act(async () => { document.dispatchEvent(new Event('visibilitychange')); await Promise.resolve() }) }
const player2 = 'Same name (…0002)'

async function startForm() {
  open(`${games}/new`)
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  await selectGamePlayer(1, 'Owner', deckFor(1))
  await selectGamePlayer(2, player2, deckFor(2))
}
const resultForm = async () => {
  open(`${page}/result`)
  return screen.findByRole('form', { name: 'Ergebnis eintragen' })
}

test('starts from the known form and keeps players, decks and results across the switch', async () => {
  const { server } = runningGamesServer()
  await startForm()
  expect(button('Fertiges Spiel')).toHaveAttribute('aria-pressed', 'true')
  selectGameWinner('Owner')
  fireEvent.click(button('Jetzt starten'))
  expect(screen.getByText('Datum und Ergebnis trägst du nach dem Spiel ein.')).toBeInTheDocument()
  expect(screen.queryByLabelText('Spieldatum')).not.toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'Spielausgang' })).not.toBeInTheDocument()
  expect(gameCard(1).queryByText(/Sieger/)).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Spiel speichern' })).not.toBeInTheDocument()
  fireEvent.click(button('Fertiges Spiel'))
  expect(gameCard(1).getByRole('img', { name: 'Owner: Sieger des Spiels, Platz 1' })).toBeInTheDocument()
  fireEvent.click(button('Jetzt starten'))
  expect(server.requests).toEqual([])
  const seal = button('Spiel starten')
  fireEvent.click(seal)
  fireEvent.click(seal)
  expect(await screen.findByText('Läuft')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Laufendes Spiel' })).toHaveFocus()
  expect(screen.getByText('unter 1 Min.')).toBeInTheDocument()
  expect(server.requests).toHaveLength(1)
  expect(server.requests[0].body).toEqual({ playedOnTimeZone: expect.any(String) as string,
    participants: [{ userId: uid(1), deckId: deckFor(1).id, startPosition: 1 }, { userId: uid(2), deckId: deckFor(2).id, startPosition: 2 }] })
  const lineup = within(screen.getByRole('list', { name: 'Spieler und Decks' }))
  expect(lineup.getAllByRole('listitem').map(item => item.textContent)).toEqual([expect.stringContaining('Commander 1'), expect.stringContaining('Commander 2')])
})

test('a start needs two complete players but no result', async () => {
  const { server } = runningGamesServer()
  open(`${games}/new`)
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  fireEvent.click(button('Jetzt starten'))
  fireEvent.click(button('Spiel starten'))
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Bitte 2–6 Spieler mit Deck auswählen.')
  expect(alert).not.toHaveTextContent('Sieger')
  expect(server.requests).toEqual([])
})

test('an unconfirmed start is locked and repeats exactly the same request', async () => {
  const { server } = runningGamesServer()
  await startForm()
  fireEvent.click(button('Jetzt starten'))
  server.lost = 1
  fireEvent.click(button('Spiel starten'))
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Start nicht bestätigt')
  expect(alert).toHaveTextContent('Prüfe deine Verbindung und versuche es erneut. Dabei entsteht keine zweite Partie.')
  expect(button('Fertiges Spiel')).toBeDisabled()
  expect(button('Spieler 1 bearbeiten')).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Spieler hinzufügen' })).not.toBeInTheDocument()
  await press('Erneut versuchen')
  expect(await screen.findByRole('heading', { name: 'Laufendes Spiel' })).toBeInTheDocument()
  expect(server.requests).toHaveLength(2)
  expect(server.requests[1]).toEqual(server.requests[0])
  expect(server.games).toHaveLength(1)
})

test('a refused start can be corrected and gets a new key', async () => {
  const { server, next, base } = runningGamesServer()
  await startForm()
  fireEvent.click(button('Jetzt starten'))
  next(base, () => response({ detail: 'invalid' }, 400), 'POST')
  fireEvent.click(button('Spiel starten'))
  expect(await screen.findByText(/Bitte Spieler und Decks prüfen/)).toBeInTheDocument()
  expect(button('Fertiges Spiel')).toBeEnabled()
  fireEvent.click(button('Spiel starten'))
  expect(await screen.findByRole('heading', { name: 'Laufendes Spiel' })).toBeInTheDocument()
  expect(server.requests).toHaveLength(1)
})

test.each([['Overview', `/playgroups/${group.id}`], ['Games', games]])('lists running games on %s, own first and oldest on top', async (_tab, path) => {
  const now = Date.now()
  runningGamesServer([
    runningGame({ id: uid(51), starterId: uid(4), participants: [seatFor(3, 1), seatFor(4, 2)] }, now - 3 * 3_600_000),
    runningGame({ id: uid(52) }, now - 45 * 60_000),
    stopped(runningGame({ id: uid(53) }, now - 100 * 60_000), 70 * 60_000),
    runningGame({ id: uid(54), starterId: uid(4) }, now - 13 * 3_600_000),
  ])
  open(path)
  const list = within(await screen.findByRole('list', { name: 'Laufende Spiele' }))
  const cards = list.getAllByRole('link')
  expect(cards.map(card => card.getAttribute('href'))).toEqual([53, 52, 54, 51].map(n => `${games}/running/${uid(n)}`))
  expect(cards[0]).toHaveAccessibleName(/^Ergebnis fehlt .*1 Std\. 10 Min\. Owner, Same name \(…0002\) Gestartet von Owner$/)
  expect(cards[1]).toHaveAccessibleName(/^Läuft seit .*45 Min\./)
  expect(cards[2]).toHaveAccessibleName(/Zeit nicht gemessen Ergebnis bis \d\d\.\d\d\., \d\d:\d\d eintragen$/)
  expect(cards[2]).not.toHaveAccessibleName(/Std\./)
  expect(cards[3]).toHaveAccessibleName(/Gestartet von Fourth/)
})

test('without running games there is no section; a failure stays inside it and offers a retry', async () => {
  const { next, base, put } = runningGamesServer()
  next(base, () => response({}, 500))
  open(games)
  expect(await screen.findByText('Die laufenden Spiele konnten nicht geladen werden.')).toBeInTheDocument()
  expect(await screen.findByText(/Tamiyo hat noch keine Aufzeichnungen/)).toBeInTheDocument()
  fireEvent.click(button('Laufende Spiele erneut laden'))
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Laufende Spiele' })).not.toBeInTheDocument())
  put(runningGame())
  await returnToForeground()
  expect(await screen.findByRole('list', { name: 'Laufende Spiele' })).toBeInTheDocument()
})

test('a denied list only counts as lost access if the group is gone', async () => {
  const { next, base, server } = runningGamesServer()
  next(base, () => response({}, 404))
  open(games)
  expect(await screen.findByText('Die laufenden Spiele konnten nicht geladen werden.')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Spielehistorie' })).toBeInTheDocument()
  server.group = { ...group }
  next(base, () => { next(`/api/groups/${group.id}`, () => response({}, 403)); return response({}, 403) })
  next(`/api/groups/${group.id}`, () => response({}, 403))
  server.group = group
  fireEvent.click(button('Laufende Spiele erneut laden'))
  expect(await screen.findByText('Du hast keinen Zugriff mehr auf diese Playgroup.')).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Spielehistorie' })).not.toBeInTheDocument()
})

test('ends without a question, saves 85 minutes and offers the next live game', async () => {
  const started = Date.now() - 85 * 60_000
  const { server } = runningGamesServer([runningGame({}, started)])
  open(page)
  expect(await screen.findByText('1 Std. 25 Min.')).toBeInTheDocument()
  await press('Beenden & Ergebnis eintragen')
  const form = within(await screen.findByRole('form', { name: 'Ergebnis eintragen' }))
  expect(form.getByText(/ bis .* · 1 Std\. 25 Min\.$/)).toBeInTheDocument()
  expect(form.getByRole('switch', { name: 'Spielzeit speichern' })).toBeChecked()
  expect(form.getByLabelText('Spieldatum')).toHaveValue(server.games[0].startedOn)
  // Players and their order are fixed; only the deck may change.
  expect(form.queryByRole('button', { name: /verschieben|entfernen|hinzufügen/ })).not.toBeInTheDocument()
  fireEvent.click(gameCard(1).getByRole('button', { name: 'Spieler 1 bearbeiten' }))
  expect(gameCard(1).getByRole('button', { name: 'Deck ändern' })).toBeInTheDocument()
  expect(gameCard(1).queryByRole('button', { name: 'Mitglied ändern' })).not.toBeInTheDocument()
  selectGameWinner('Owner')
  const save = button('Spiel speichern')
  fireEvent.click(save)
  fireEvent.click(save)
  expect(await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })).toBeInTheDocument()
  expect(server.requests.map(request => request.step)).toEqual(['stop', 'result'])
  // An unchanged date is left to the server, which knows the day of the start.
  expect(server.requests[1].body).toEqual({ version: 2, game: { result: 'WIN', alternateWinCon: false, participants: [
    { userId: uid(1), deckId: deckFor(1).id, startPosition: 1, placement: 1 }, { userId: uid(2), deckId: deckFor(2).id, startPosition: 2 }] } })
  await press('Noch ein Spiel – gleiche Spieler')
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  expect(button('Jetzt starten')).toHaveAttribute('aria-pressed', 'true')
  expect(gameCard(1).getByRole('heading', { name: 'Owner' })).toBeInTheDocument()
})

test('switching off the time and changing the date reach the server', async () => {
  const { server } = runningGamesServer([stopped(runningGame())])
  await resultForm()
  fireEvent.click(screen.getByRole('switch', { name: 'Spielzeit speichern' }))
  fireEvent.change(screen.getByLabelText('Spieldatum'), { target: { value: '2026-01-02' } })
  fireEvent.click(button('Unentschieden'))
  fireEvent.click(button('Spiel speichern'))
  expect(await screen.findByText(/Bitte für jeden Spieler/)).toBeInTheDocument()
  for (const name of ['Owner', player2]) fireEvent.change(screen.getByRole('combobox', { name: `Ergebnis für ${name}` }), { target: { value: 'IN' } })
  fireEvent.click(button('Spiel speichern'))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(server.requests[0].body).toMatchObject({ discardDuration: true, game: { result: 'DRAW', playedOn: '2026-01-02', playedOnTimeZone: expect.any(String) as string } })
})

test('a game stopped after twelve hours is saved without a duration', async () => {
  const { server } = runningGamesServer([{ ...stopped(runningGame()), durationMillis: null }])
  await resultForm()
  expect(screen.getByText('Zeit nicht gemessen')).toBeInTheDocument()
  expect(screen.getByText('Die Partie wird ohne Dauer gespeichert.')).toBeInTheDocument()
  expect(screen.queryByRole('switch', { name: 'Spielzeit speichern' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Weiterspielen' })).not.toBeInTheDocument()
  selectGameWinner('Owner')
  fireEvent.click(button('Spiel speichern'))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(server.requests[0].body).not.toHaveProperty('discardDuration')
})

test('resuming keeps the start; entered results ask first', async () => {
  const game = stopped(runningGame())
  const { server } = runningGamesServer([game])
  await resultForm()
  selectGameWinner('Owner')
  fireEvent.click(button('Weiterspielen'))
  const dialog = within(await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Im Editor bleiben' }))
  expect(server.requests).toEqual([])
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  fireEvent.click(button('Weiterspielen'))
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' })).getByRole('button', { name: 'Verwerfen und verlassen' }))
  expect(await screen.findByRole('heading', { name: 'Laufendes Spiel' })).toBeInTheDocument()
  expect(await screen.findByText('Läuft')).toBeInTheDocument()
  expect(server.games[0]).toMatchObject({ state: 'RUNNING', startedAt: game.startedAt })
})

test('a stopped game shows all three ways on; cancelling asks first', async () => {
  const { server } = runningGamesServer([stopped(runningGame())])
  open(page)
  expect(await screen.findByText('Ergebnis fehlt')).toBeInTheDocument()
  expect(button('Weiterspielen')).toBeInTheDocument()
  expect(button('Ergebnis eintragen')).toBeInTheDocument()
  fireEvent.click(button('Partie abbrechen'))
  let dialog = within(await screen.findByRole('dialog', { name: 'Partie abbrechen?' }))
  expect(dialog.getByText('Sie wird nicht gespeichert und zählt in keiner Statistik. Das lässt sich nicht rückgängig machen.')).toBeInTheDocument()
  fireEvent.click(dialog.getByRole('button', { name: 'Zurück' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(server.requests).toEqual([])
  fireEvent.click(button('Partie abbrechen'))
  dialog = within(await screen.findByRole('dialog', { name: 'Partie abbrechen?' }))
  fireEvent.click(dialog.getByRole('button', { name: 'Partie abbrechen' }))
  expect(await screen.findByText('Partie abgebrochen. Sie wurde nicht gespeichert.')).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: 'Spielehistorie' })).toBeInTheDocument()
  expect(server.games[0].state).toBe('CANCELLED')
})

test('others see the game without actions, also at the result address', async () => {
  runningGamesServer([stopped(runningGame({ starterId: uid(4) }))])
  open(`${page}/result`)
  expect(await screen.findByText('Nur Fourth kann diese Partie beenden.')).toBeInTheDocument()
  for (const name of ['Ergebnis eintragen', 'Weiterspielen', 'Partie abbrechen']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
})

test('an unconfirmed end keeps the clock visible and continues after the retry', async () => {
  const { server } = runningGamesServer([runningGame()])
  server.lost = 1
  open(page)
  await press('Beenden & Ergebnis eintragen')
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Ende nicht bestätigt')
  expect(screen.getByText('Läuft')).toBeInTheDocument()
  await press('Erneut versuchen')
  // The lost request had stopped the game; its own version keeps the retry from moving the end.
  expect(await screen.findByRole('form', { name: 'Ergebnis eintragen' })).toBeInTheDocument()
  expect(server.requests.map(request => request.body)).toEqual([{ version: 1 }, { version: 1 }])
  expect(server.games[0].version).toBe(2)
})

test('an unconfirmed result is locked and repeats the same request', async () => {
  const { server } = runningGamesServer([stopped(runningGame())])
  await resultForm()
  selectGameWinner('Owner')
  server.lost = 1
  fireEvent.click(button('Spiel speichern'))
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Speichern nicht bestätigt')
  expect(button('Unentschieden')).toBeDisabled()
  expect(screen.getByRole('switch', { name: 'Spielzeit speichern' })).toBeDisabled()
  expect(button('Weiterspielen')).toBeDisabled()
  // Its own save must not appear as someone else's while its outcome is open here.
  await returnToForeground()
  expect(screen.queryByText('Bereits gespeichert')).not.toBeInTheDocument()
  await press('Erneut versuchen')
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(server.requests[1]).toEqual(server.requests[0])
})

const changedDeck = (n: number, more: object = {}) => ({ startPosition: n, userId: uid(n), deckId: deckFor(n).id, reason: 'DECK_CHANGED',
  startedCommanders: [`Commander ${n}`], currentCommanders: [`New ${n}`], deckRevision: `rev-${n}`, ...more })

test('changed decks are confirmed together and entered results stay', async () => {
  const { server, next, base } = runningGamesServer([stopped(runningGame())])
  await resultForm()
  selectGameWinner('Owner')
  next(`${base}/${uid(50)}/result`, () => problem('RUNNING_GAME_DECK_CONFLICT', { conflicts: [changedDeck(1), changedDeck(2)] }), 'POST')
  fireEvent.click(button('Spiel speichern'))
  const dialog = within(await screen.findByRole('dialog', { name: 'Deck seit dem Start geändert' }))
  const items = dialog.getAllByRole('listitem')
  expect(items[0]).toHaveTextContent('OwnerBeim StartCommander 1JetztNew 1Anderes Deck wählen')
  expect(items[1]).toHaveTextContent('Commander 2JetztNew 2')
  fireEvent.click(dialog.getByRole('button', { name: 'Trotzdem speichern' }))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(server.requests[0].body).toMatchObject({ confirmedDecks: [{ deckId: deckFor(1).id, deckRevision: 'rev-1' }, { deckId: deckFor(2).id, deckRevision: 'rev-2' }],
    game: { participants: [{ placement: 1 }, {}] } })
})

test('another deck can be chosen from the conflict', async () => {
  const { server, next, base } = runningGamesServer([stopped(runningGame())])
  const other = { ...deckFor(9), name: 'Other' }
  for (let i = 0; i < 3; i++) next(`/api/groups/${group.id}/members/${uid(1)}/decks`, () => response([deckFor(1), other]))
  await resultForm()
  selectGameWinner('Owner')
  next(`${base}/${uid(50)}/result`, () => problem('RUNNING_GAME_DECK_CONFLICT', { conflicts: [changedDeck(1)] }), 'POST')
  fireEvent.click(button('Spiel speichern'))
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Deck seit dem Start geändert' })).getByRole('button', { name: 'Anderes Deck wählen: Owner' }))
  await selectGameDeck(1, other)
  expect(gameCard(1).getByRole('img', { name: /Sieger des Spiels/ })).toBeInTheDocument()
  fireEvent.click(button('Spiel speichern'))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(server.requests[0].body).toMatchObject({ game: { participants: [{ deckId: other.id, placement: 1 }, {}] } })
  expect(server.requests[0].body).not.toHaveProperty('confirmedDecks')
})

const without2 = { ...group, members: members.filter(member => member.userId !== uid(2)) }
const other2 = { ...deckFor(9), name: 'Other' }
/** Player 2 gets another deck and Owner wins; then player 2 leaves the group. */
async function replaceDeckOf2(api: ReturnType<typeof runningGamesServer>) {
  for (let i = 0; i < 3; i++) api.next(`/api/groups/${group.id}/members/${uid(2)}/decks`, () => response([deckFor(2), other2]))
  await resultForm()
  selectGameWinner('Owner')
  fireEvent.click(gameCard(2).getByRole('button', { name: 'Spieler 2 bearbeiten' }))
  fireEvent.click(gameCard(2).getByRole('button', { name: 'Deck ändern' }))
  await selectGameDeck(2, other2)
  expect(gameCard(2).getByText('Commander 9')).toBeInTheDocument()
}
const savedDecks = (body: Record<string, unknown>) => (body.game as { participants: { deckId: string }[] }).participants.map(player => player.deckId)

test('a player leaving the group gets the deck of the start back and the result can be saved', async () => {
  const api = runningGamesServer([stopped(runningGame())])
  await replaceDeckOf2(api)
  api.server.group = without2
  await returnToForeground()
  expect(await screen.findByRole('alert')).toHaveTextContent('Same name (…0002) ist nicht mehr in der Gruppe. Eingetragen ist wieder das Deck vom Start: Commander 2. Deine Ergebnisse bleiben erhalten.')
  expect(gameCard(2).getByText('Commander 2')).toBeInTheDocument()
  expect(gameCard(2).queryByRole('button', { name: /bearbeiten|Deck/ })).not.toBeInTheDocument()
  expect(gameCard(1).getByRole('img', { name: /Sieger des Spiels/ })).toBeInTheDocument()
  fireEvent.click(button('Spiel speichern'))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(savedDecks(api.server.requests[0].body)).toEqual([deckFor(1).id, deckFor(2).id])
})

test('a departure noticed only while saving also restores the deck instead of offering another one', async () => {
  const api = runningGamesServer([stopped(runningGame())])
  await replaceDeckOf2(api)
  api.server.group = without2
  api.next(`${api.base}/${uid(50)}/result`, () => problem('RUNNING_GAME_DECK_CONFLICT', { conflicts: [
    { startPosition: 2, userId: uid(2), deckId: other2.id, reason: 'DECK_NOT_ELIGIBLE', startedCommanders: ['Commander 2'] }] }), 'POST')
  fireEvent.click(button('Spiel speichern'))
  expect(await screen.findByText(/^Nicht gespeichert: Ein Spieler ist nicht mehr in der Gruppe/)).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(gameCard(2).getByText('Commander 2')).toBeInTheDocument()
  fireEvent.click(button('Spiel speichern'))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(savedDecks(api.server.requests[0].body)).toEqual([deckFor(1).id, deckFor(2).id])
})

test('a changed deck of a former member can be confirmed but not replaced', async () => {
  const { server, next, base } = runningGamesServer([stopped(runningGame())], without2)
  await resultForm()
  selectGameWinner('Owner')
  next(`${base}/${uid(50)}/result`, () => problem('RUNNING_GAME_DECK_CONFLICT', { conflicts: [changedDeck(2)] }), 'POST')
  fireEvent.click(button('Spiel speichern'))
  const dialog = within(await screen.findByRole('dialog', { name: 'Deck seit dem Start geändert' }))
  expect(dialog.queryByRole('button', { name: /Anderes Deck/ })).not.toBeInTheDocument()
  fireEvent.click(dialog.getByRole('button', { name: 'Trotzdem speichern' }))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(server.requests[0].body).toMatchObject({ confirmedDecks: [{ deckId: deckFor(2).id, deckRevision: 'rev-2' }] })
})

test('confirming decks never saves a time that changed on another device meanwhile', async () => {
  const game = stopped(runningGame())
  const { server, put, next, base } = runningGamesServer([game])
  await resultForm()
  selectGameWinner('Owner')
  next(`${base}/${uid(50)}/result`, () => problem('RUNNING_GAME_DECK_CONFLICT', { conflicts: [changedDeck(1)] }), 'POST')
  fireEvent.click(button('Spiel speichern'))
  const dialog = within(await screen.findByRole('dialog', { name: 'Deck seit dem Start geändert' }))
  // Resumed and stopped again on a second device.
  put({ ...stopped(game, 110 * 60_000), version: 4 })
  await returnToForeground()
  await screen.findByText(/1 Std\. 50 Min\.$/)
  fireEvent.click(dialog.getByRole('button', { name: 'Trotzdem speichern' }))
  expect(await screen.findByText(/^Nicht gespeichert: Die Partie wurde auf einem anderen Gerät geändert/)).toBeInTheDocument()
  expect(server.requests.map(request => request.body.version)).toEqual([2])
  expect(server.games[0]).toMatchObject({ state: 'AWAITING_RESULT', version: 4 })
  expect(gameCard(1).getByRole('img', { name: /Sieger des Spiels/ })).toBeInTheDocument()
  fireEvent.click(button('Spiel speichern'))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(server.requests[1].body).toMatchObject({ version: 4 })
})

test('saving without placements also keeps the state it was asked for', async () => {
  const game = stopped(runningGame({ participants: [seatFor(1, 1), seatFor(2, 2), seatFor(3, 3)] }))
  const { server, put } = runningGamesServer([game])
  await resultForm()
  selectGameWinner('Owner')
  fireEvent.change(screen.getByRole('combobox', { name: 'Ergebnis für Same name (…0002)' }), { target: { value: '2' } })
  fireEvent.click(button('Spiel speichern'))
  const dialog = within(await screen.findByRole('dialog', { name: 'Fehlende Platzierungen' }))
  put({ ...stopped(game, 110 * 60_000), version: 4 })
  await returnToForeground()
  await screen.findByText(/1 Std\. 50 Min\.$/)
  fireEvent.click(dialog.getByRole('button', { name: 'Spiel ohne Platzierungen speichern' }))
  expect(await screen.findByText(/^Nicht gespeichert: Die Partie wurde auf einem anderen Gerät geändert/)).toBeInTheDocument()
  expect(server.requests.map(request => request.body.version)).toEqual([2])
  expect(server.games[0].state).toBe('AWAITING_RESULT')
})

test('a deleted deck is marked at once and needs a replacement', async () => {
  const { server } = runningGamesServer([stopped(runningGame({ participants: [seatFor(1, 1), seatFor(2, 2, { deckId: null, deck: null })] }))])
  await resultForm()
  const seat = gameCard(2)
  expect(seat.getByText('Deck gelöscht, bitte ein anderes wählen')).toBeInTheDocument()
  expect(seat.getByText('Beim Start: Commander 2')).toBeInTheDocument()
  selectGameWinner(player2)
  fireEvent.click(button('Spiel speichern'))
  expect(await screen.findByText('Spieler 2: Deck gelöscht, bitte ein anderes wählen.')).toBeInTheDocument()
  expect(server.requests).toEqual([])
  fireEvent.click(seat.getByRole('button', { name: 'Deck wählen' }))
  await selectGameDeck(2, deckFor(2))
  fireEvent.click(button('Spiel speichern'))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(server.requests[0].body).toMatchObject({ game: { participants: [{}, { deckId: deckFor(2).id, placement: 1 }] } })
})

test('a deleted deck of a former member leaves only cancelling', async () => {
  const roster = { ...group, members: members.filter(member => member.userId !== uid(2)) }
  const { server } = runningGamesServer([stopped(runningGame({ participants: [seatFor(1, 1), seatFor(2, 2, { username: 'Legolas', deckId: null, deck: null })] }))], roster)
  open(`${page}/result`)
  expect(await screen.findByRole('heading', { name: 'Diese Partie lässt sich nicht speichern' })).toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent('Legolas ist nicht mehr in der Gruppe, und das Deck wurde gelöscht. Du kannst die Partie nur abbrechen.')
  expect(screen.queryByRole('form')).not.toBeInTheDocument()
  await press('Partie abbrechen')
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Partie abbrechen?' })).getByRole('button', { name: 'Partie abbrechen' }))
  expect(await screen.findByText('Partie abgebrochen. Sie wurde nicht gespeichert.')).toBeInTheDocument()
  expect(server.games[0].state).toBe('CANCELLED')
})

test('a former member keeps the recorded deck without a way to change it', async () => {
  const roster = { ...group, members: members.filter(member => member.userId !== uid(2)) }
  const { server } = runningGamesServer([stopped(runningGame({ participants: [seatFor(1, 1), seatFor(2, 2, { username: 'Legolas' })] }))], roster)
  await resultForm()
  expect(gameCard(2).queryByRole('button', { name: /bearbeiten|Deck/ })).not.toBeInTheDocument()
  selectGameWinner('Legolas')
  fireEvent.click(button('Spiel speichern'))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(server.requests).toHaveLength(1)
})

test.each([
  ['COMPLETED', uid(20), 'Bereits gespeichert', 'schon auf einem anderen Gerät gespeichert'], ['COMPLETED', null, 'Bereits gespeichert', 'inzwischen gelöscht'],
  ['CANCELLED', null, 'Partie abgebrochen', 'abgebrochen und nicht gespeichert'], ['EXPIRED', null, 'Partie abgelaufen', 'Innerhalb von 7 Tagen'],
] as const)('names a game closed elsewhere (%s, %s)', async (state, gameId, title, text) => {
  const game = stopped(runningGame())
  const { put, server } = runningGamesServer([game])
  await resultForm()
  selectGameWinner('Owner')
  put({ ...game, state, gameId, version: 3, participants: [] })
  fireEvent.click(button('Spiel speichern'))
  expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent(text)
  expect(screen.getByRole('alert')).toHaveTextContent('Deine Eingaben hier wurden nicht übernommen.')
  expect(screen.queryByRole('form')).not.toBeInTheDocument()
  const link = screen.queryByRole('link', { name: 'Zum gespeicherten Spiel' })
  if (gameId) expect(link).toHaveAttribute('href', `${games}/${gameId}`)
  else expect(link).not.toBeInTheDocument()
  expect(server.requests).toHaveLength(1)
})

test('a change on another device keeps results where the player is unchanged', async () => {
  const game = stopped(runningGame({ participants: [seatFor(1, 1), seatFor(2, 2), seatFor(3, 3)] }))
  const { put, server } = runningGamesServer([game])
  await resultForm()
  selectGameWinner('Owner')
  fireEvent.change(screen.getByRole('combobox', { name: 'Ergebnis für Same name (…0002)' }), { target: { value: '2' } })
  fireEvent.change(screen.getByRole('combobox', { name: 'Ergebnis für Same name (…0003)' }), { target: { value: '3' } })
  // A claimed quick profile moves its seat to another account.
  put({ ...game, version: 3, participants: [seatFor(1, 1), seatFor(2, 2), seatFor(4, 3)] })
  fireEvent.click(button('Spiel speichern'))
  expect(await screen.findByText(/Nicht gespeichert: Die Partie wurde auf einem anderen Gerät geändert/)).toBeInTheDocument()
  expect(gameCard(1).getByRole('img', { name: /Sieger des Spiels/ })).toBeInTheDocument()
  expect(screen.getByRole('combobox', { name: 'Ergebnis für Same name (…0002)' })).toHaveValue('2')
  expect(screen.getByRole('combobox', { name: 'Ergebnis für Fourth' })).toHaveValue('')
  fireEvent.change(screen.getByRole('combobox', { name: 'Ergebnis für Fourth' }), { target: { value: '3' } })
  fireEvent.click(button('Spiel speichern'))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(server.requests.map(request => request.body.version)).toEqual([2, 3])
  expect(server.requests[0].key).not.toBe(server.requests[1].key)
})

test('a game resumed elsewhere keeps the form and can be ended again', async () => {
  const game = stopped(runningGame())
  const { put } = runningGamesServer([game])
  await resultForm()
  selectGameWinner('Owner')
  put({ ...game, state: 'RUNNING', version: 3, endedAt: null, durationMillis: null })
  await returnToForeground()
  expect(await screen.findByRole('heading', { name: 'Die Partie läuft wieder' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Spiel speichern' })).not.toBeInTheDocument()
  fireEvent.click(button('Beenden & Ergebnis eintragen'))
  expect(await screen.findByRole('switch', { name: 'Spielzeit speichern' })).toBeInTheDocument()
  expect(gameCard(1).getByRole('img', { name: /Sieger des Spiels/ })).toBeInTheDocument()
})

test('the page follows the server on return and keeps the known state when that fails', async () => {
  const game = runningGame()
  const { put, next, base } = runningGamesServer([game])
  open(page)
  await screen.findByText('Läuft')
  next(`${base}/${uid(50)}`, () => response({}, 503))
  await returnToForeground()
  expect(await screen.findByRole('heading', { name: 'Stand nicht aktualisiert' })).toBeInTheDocument()
  expect(screen.getByText('Läuft')).toBeInTheDocument()
  put({ ...game, state: 'CANCELLED', version: 2, participants: [] })
  fireEvent.click(button('Erneut laden'))
  expect(await screen.findByRole('heading', { name: 'Partie abgebrochen' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Partie abbrechen' })).not.toBeInTheDocument()
})

test('an older answer never replaces a newer state', async () => {
  const { next, base } = runningGamesServer([runningGame()])
  open(page)
  await screen.findByText('Läuft')
  const late = deferred()
  next(`${base}/${uid(50)}`, () => late.promise)
  await returnToForeground()
  fireEvent.click(button('Beenden & Ergebnis eintragen'))
  await screen.findByRole('form', { name: 'Ergebnis eintragen' })
  await act(async () => { late.resolve(response(runningGame())); await late.promise })
  expect(screen.getByRole('form', { name: 'Ergebnis eintragen' })).toBeInTheDocument()
})

test('the result address survives a required sign-in', async () => {
  const { server } = runningGamesServer([stopped(runningGame())])
  server.user = null
  open(`${page}/result`)
  fireEvent.change(await screen.findByLabelText('E-Mail'), { target: { value: 'owner@example.test' } })
  const password = screen.getByLabelText('Passwort')
  fireEvent.change(password, { target: { value: 'secret-password' } })
  fireEvent.submit(password.closest('form')!)
  expect(await screen.findByRole('form', { name: 'Ergebnis eintragen' })).toBeInTheDocument()
})

test('losing the group hides the running game', async () => {
  const { next } = runningGamesServer([runningGame()])
  open(page)
  await screen.findByText('Läuft')
  next(`/api/groups/${group.id}`, () => response({}, 403))
  await returnToForeground()
  expect(await screen.findByText('Du hast keinen Zugriff mehr auf diese Playgroup.')).toBeInTheDocument()
  expect(screen.queryByText('Commander 1')).not.toBeInTheDocument()
})

test('an unknown running game is named without private data', async () => {
  runningGamesServer()
  open(page)
  expect(await screen.findByText('Diese Partie ist nicht verfügbar.')).toBeInTheDocument()
})
