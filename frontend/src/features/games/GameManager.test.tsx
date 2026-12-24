import { AppRouter } from '../../app/AppRouter'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { selectTab } from '../../test/groupEntry'
import { statistics, emptyStatistics } from '../../test/statisticsFixtures'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, inject, test, vi } from 'vitest'
import { allowMotion, preferReducedMotion } from '../../test/motion'
import App from '../../app/App'
import { renderApp } from '../../test/renderApp'
import { deckFor, deferred, gameApi, group, recorded, response, uid } from '../../test/gameFixtures'
import { gameCard, selectGameMember, selectGamePlayer, selectGameWinner } from '../../test/gameEntry'
import { groupUrl } from '../groups/groupNavigation'
import { listEntries } from '../../test/groupListFixtures'

const gamesPath = groupUrl(group.id, 'games')
const editorPath = `${gamesPath}/new`
const apiPath = `/api/groups/${group.id}/games`
function setup(initial = [recorded()]) {
  const api = gameApi(initial)
  const previous = globalThis.fetch
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    if (path === '/api/me') return Promise.resolve(response({ id: uid(1), username: 'Owner' }))
    if (path === '/api/groups') return Promise.resolve(response(listEntries(group)))
    if (path === '/api/decks') return Promise.resolve(response([]))
    return previous(path, init)
  })
  vi.stubGlobal('fetch', fetchMock)
  return { api, fetchMock }
}
async function players() {
  await selectGamePlayer(1, 'Same name (…0002)', deckFor(2))
  await selectGamePlayer(2, 'Same name (…0003)', deckFor(3))
}
// Choosing a member makes the draft dirty; closing the chained deck picker keeps the member.
async function dirty() {
  await selectGameMember(1, 'Same name (…0002)')
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Deck auswählen' })).getByRole('button', { name: 'Schließen' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}
// Recording a game and then going through another route takes up to 4.9 s of the default five seconds on passing CI
// runs and sometimes exceeds it. Such flows get ten seconds, never less than the configured default (as in #472).
const longFlow = { timeout: Math.max(10_000, inject('testTimeout')) }
beforeEach(preferReducedMotion)
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

test('direct new-game route verifies group and mounts the existing focused editor', async () => {
  setup([])
  renderApp(<App />, editorPath)
  expect(await screen.findByRole('form', { name: 'Spiel erfassen' })).toBeInTheDocument()
  // Only the group name is visible; the hidden prefix keeps the page purpose in the heading's name.
  const heading = screen.getByRole('heading', { level: 2, name: `Spiel erfassen: ${group.name}` })
  // #469: the entry lands on the player section; the page heading keeps the page purpose but takes no focus.
  expect(screen.getByRole('heading', { level: 3, name: 'Spieler' })).toHaveFocus()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(heading.closest('section')).toHaveAccessibleName(`Spiel erfassen: ${group.name}`)
  const sheet = heading.closest('[data-parchment-sheet]')
  expect(sheet).toContainElement(screen.getByLabelText('Spieldatum'))
  expect(sheet).toContainElement(screen.getByRole('button', { name: 'Unentschieden' }))
  expect(screen.getByRole('link', { name: 'Zur Spielehistorie' }).closest('[data-parchment-sheet]')).toContainElement(heading)
  expect(screen.queryByRole('tablist', { name: 'Playgroup-Bereiche' })).not.toBeInTheDocument()
})

test('the editor page lies on the decorative wood table; leaving it restores the plain background (#392)', async () => {
  setup([])
  renderApp(<App />, editorPath)
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  const backdrop = document.querySelector('[data-wood-backdrop]')
  expect(backdrop).toHaveAttribute('aria-hidden', 'true')
  expect(backdrop).toBeEmptyDOMElement()
  // Safari paints its status bar and toolbar areas with the document background: dark wood, not the legacy light page.
  expect(getComputedStyle(document.documentElement).backgroundColor).toBe('rgb(70, 40, 28)')
  fireEvent.click(screen.getByRole('link', { name: 'Zur Spielehistorie' }))
  await waitFor(() => expect(screen.queryByRole('form', { name: 'Spiel erfassen' })).not.toBeInTheDocument())
  expect(document.querySelector('[data-wood-backdrop]')).toBeNull()
  expect(getComputedStyle(document.documentElement).backgroundColor).not.toBe('rgb(70, 40, 28)')
})

// A full router flow (statistics, Games, editor, save, refreshed statistics) of about 2 s on its own, also on main;
// the burn-in runs four copies side by side on four CPUs, where the default 5 s budget is too tight (#462).
test('confirmed save uses the selected group and returns to refreshed Games history', { timeout: 10_000 }, async () => {
  const { api } = setup([])
  api.state.statistics = statistics()
  renderApp(<App />, groupUrl(group.id, 'statistics'))
  await screen.findByRole('list', { name: 'Spieler mit den meisten Partien' })
  await selectTab('Spiele')
  fireEvent.click(await screen.findByRole('link', { name: 'Spiel erfassen' }))
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  await players()
  selectGameWinner('Same name (…0002)')
  api.state.statistics = emptyStatistics()
  fireEvent.click(screen.getByRole('button', { name: 'Spiel speichern' }))
  expect(await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })).toBeInTheDocument()
  expect(screen.queryByRole('dialog', { name: 'Änderungen verwerfen?' })).not.toBeInTheDocument()
  expect(await screen.findByRole('article')).toBeInTheDocument()
  expect(screen.queryByRole('form', { name: 'Spiel erfassen' })).not.toBeInTheDocument()
  expect(api.fetchMock.mock.calls.some(([path, init]) => path === apiPath && init?.method === 'POST')).toBe(true)
  await selectTab('Statistiken')
  await screen.findByText('Noch keine Spielerstatistiken.')
  expect(api.fetchMock.mock.calls.filter(([path]) => path.endsWith('/statistics'))).toHaveLength(2)
})

test('dirty exit asks before discarding the focused form', async () => {
  setup([])
  renderApp(<App />, editorPath)
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  await dirty()
  fireEvent.click(screen.getByRole('link', { name: 'Zur Spielehistorie' }))
  expect(await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Im Editor bleiben' }))
  expect(await screen.findByRole('form', { name: 'Spiel erfassen' })).toBeInTheDocument()
})

test('400 validation failure preserves the draft for correction', async () => {
  const { api } = setup([])
  api.next(apiPath, () => response({}, 400), 'POST')
  renderApp(<App />, editorPath)
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  await players()
  selectGameWinner('Same name (…0002)')
  fireEvent.click(screen.getByRole('button', { name: 'Spiel speichern' }))
  expect(await screen.findByText(/Der Server hat die Angaben abgelehnt/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: 'Zur Spielehistorie' }))
  await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' })
  fireEvent.click(screen.getByRole('button', { name: 'Im Editor bleiben' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(screen.getByRole('form', { name: 'Spiel erfassen' })).toBeInTheDocument()
})

test('an ambiguous write gives no success and keeps the draft', async () => {
  const { api } = setup([])
  api.next(apiPath, () => { throw new Error('Network lost') }, 'POST')
  renderApp(<App />, editorPath)
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  await players()
  selectGameWinner('Same name (…0002)')
  fireEvent.click(screen.getByRole('button', { name: 'Spiel speichern' }))
  expect(await screen.findByText(/könnte bereits gespeichert worden sein/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: 'Zur Spielehistorie' }))
  await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' })
  fireEvent.click(screen.getByRole('button', { name: 'Im Editor bleiben' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(screen.getByRole('form', { name: 'Spiel erfassen' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Spiel erfolgreich gespeichert' })).not.toBeInTheDocument()
})

test.each(['MEMBER'])('a direct edit route refuses a cross-creator %s edit', async role => {
  const { api } = setup([recorded({ creatorId: uid(3) })])
  api.next(`/api/groups/${group.id}`, () => response({ ...group, role }))
  renderApp(<App />, `${gamesPath}/${uid(20)}/edit`)
  expect(await screen.findByText('Dieses Spiel kann nicht bearbeitet werden.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Zurück zum Spiel' })).toHaveAttribute('href', `${gamesPath}/${uid(20)}`)
  expect(screen.queryByRole('form', { name: 'Spiel bearbeiten' })).not.toBeInTheDocument()
})

test('a confirmed group 403 retires the editor and returns to Playgroups', async () => {
  const { api } = setup([])
  api.next(`/api/groups/${group.id}`, () => response({}, 403))
  renderApp(<App />, editorPath)
  expect(await screen.findByText('Du hast keinen Zugriff mehr auf diese Playgroup.')).toBeInTheDocument()
  expect(screen.queryByRole('form', { name: 'Spiel erfassen' })).not.toBeInTheDocument()
})

test('a late group response after navigation cannot restore a retired editor', async () => {
  const { api } = setup([])
  const pending = deferred()
  api.next(`/api/groups/${group.id}`, () => pending.promise)
  const view = renderApp(<App />, editorPath)
  view.unmount()
  await act(async () => pending.resolve(response(group)))
  expect(screen.queryByRole('form', { name: 'Spiel erfassen' })).not.toBeInTheDocument()
})

 test.each(['loading', 'error'] as const)('focused editor has a fixed exit while %s', async status => {
  const { api } = setup([])
  api.next(`/api/groups/${group.id}`, () => status === 'loading' ? deferred().promise : response({}, 503))
  renderApp(<App />, editorPath)
  expect(await screen.findByRole('link', { name: 'Zur Spielehistorie' })).toHaveAttribute('href', gamesPath)
  // Without a loaded group the page keeps its purpose as the visible heading.
  expect(screen.getByRole('heading', { level: 2, name: 'Spiel erfassen' })).toBeVisible()
  if (status === 'error') expect(await screen.findByRole('button', { name: 'Erneut versuchen' })).toBeInTheDocument()
})

test('cancelled creation returns to unchanged server statistics without a POST', async () => {
  const { api } = setup([])
  api.state.statistics = statistics()
  renderApp(<App />, groupUrl(group.id, 'statistics'))
  await screen.findByRole('list', { name: 'Spieler mit den meisten Partien' })
  await selectTab('Spiele')
  fireEvent.click(await screen.findByRole('link', { name: 'Spiel erfassen' }))
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  fireEvent.click(screen.getByRole('link', { name: 'Zur Spielehistorie' }))
  await selectTab('Statistiken')
  await screen.findByRole('list', { name: 'Spieler mit den meisten Partien' })
  expect(api.fetchMock.mock.calls.filter(([path]) => path.endsWith('/statistics'))).toHaveLength(2)
  expect(api.fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
})

test.each(['visible Back', 'browser Back'] as const)('dirty new-game %s requires stay/discard and retains the draft on stay', async exit => {
  const { api } = setup([])
  window.history.replaceState(null, '', exit === 'browser Back' ? gamesPath : editorPath)
  render(<AppThemeProvider><AppRouter><App /></AppRouter></AppThemeProvider>)
  if (exit === 'browser Back') fireEvent.click(await screen.findByRole('link', { name: 'Spiel erfassen' }))
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  await dirty()
  const leave = () => {
    if (exit === 'browser Back') act(() => window.history.back())
    else fireEvent.click(screen.getByRole('link', { name: 'Zur Spielehistorie' }))
  }
  leave()
  await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' })
  await waitFor(() => expect(window.location.pathname).toBe(editorPath))
  fireEvent.click(screen.getByRole('button', { name: 'Im Editor bleiben' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(gameCard(1).getByText('Same name (…0002)')).toBeInTheDocument()
  const unload = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(unload)
  expect(unload.defaultPrevented).toBe(true)
  leave()
  await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' })
  fireEvent.click(screen.getByRole('button', { name: 'Verwerfen und verlassen' }))
  await screen.findByRole('link', { name: 'Spiel erfassen' })
  expect(window.location.pathname).toBe(gamesPath)
  expect(screen.queryByRole('form', { name: 'Spiel erfassen' })).not.toBeInTheDocument()
  expect(api.fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  if (exit === 'browser Back') {
    act(() => window.history.forward())
    await screen.findByRole('form', { name: 'Spiel erfassen' })
    expect(window.location.pathname).toBe(editorPath)
    expect(gameCard(1).getByRole('button', { name: 'Spieler 1 auswählen' })).toBeInTheDocument()
  }
})


test('an active ADMIN can open a cross-creator game edit with saved assignments', async () => {
  // With motion allowed, the missing unroll below is the edit's own behaviour, not reduced motion (#469).
  allowMotion()
  const { api } = setup([recorded({ creatorId: uid(3) })])
  api.next(`/api/groups/${group.id}`, () => response({ ...group, role: 'ADMIN' }))
  renderApp(<App />, `${gamesPath}/${uid(20)}/edit`)
  await screen.findByRole('form', { name: 'Spiel bearbeiten' })
  expect(screen.getByText('Commander 2')).toBeInTheDocument()
  expect(screen.getByText('Commander 3')).toBeInTheDocument()
  // #469 leaves editing alone: the heading keeps the focus and the saved cards do not unroll.
  expect(screen.getByRole('heading', { level: 2, name: 'Spiel bearbeiten' })).toHaveFocus()
  expect(document.querySelector('[data-parchment-unroll]')).toBeNull()
})

// #469: loading and error screens have no player section; the ready editor after a retry is positioned once.
test('a failed access check positions nothing; the successful retry lands on the player section once', async () => {
  // The entry unroll is part of what is checked here, so this test keeps motion.
  allowMotion()
  const { api } = setup([])
  api.next(`/api/groups/${group.id}`, () => response({}, 503))
  const scrollTo = vi.fn()
  vi.stubGlobal('scrollTo', scrollTo)
  // The player section lies below the fold until it has been moved into view.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const below = this.matches('[data-parchment-sheet]:has(#game-players-heading), [data-seat-key]') && scrollTo.mock.calls.length === 0
    return DOMRect.fromRect({ y: below ? 900 : 0, height: below ? 100 : 0 })
  })
  renderApp(<App />, editorPath)
  fireEvent.click(await screen.findByRole('button', { name: 'Erneut versuchen' }))
  expect(scrollTo).not.toHaveBeenCalled()
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  expect(screen.getByRole('heading', { level: 3, name: 'Spieler' })).toHaveFocus()
  expect(scrollTo).toHaveBeenCalledTimes(1)
  expect(scrollTo).toHaveBeenCalledWith({ top: 884, behavior: 'instant' })
  expect(document.querySelectorAll('[data-parchment-unroll]')).toHaveLength(4)
})

test('the success panel announces the save and offers the same players again', longFlow, async () => {
  const { api } = setup([])
  renderApp(<App />, editorPath)
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  fireEvent.change(screen.getByLabelText('Spieldatum'), { target: { value: '2026-10-31' } })
  await players()
  fireEvent.click(gameCard(1).getByRole('button', { name: 'Spieler 1 bearbeiten' }))
  fireEvent.click(gameCard(1).getByRole('button', { name: / verschieben$/ }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Spieler 1 nach unten' }))
  selectGameWinner('Same name (…0002)')
  fireEvent.click(screen.getByRole('button', { name: 'Spiel speichern' }))
  const panel = within(await screen.findByRole('region', { name: 'Spiel erfolgreich gespeichert' }))
  expect(panel.getByRole('status')).toHaveTextContent('Deine Partie ist jetzt in der Spielehistorie dieser Playgroup sichtbar.')
  expect(panel.queryByRole('button', { name: 'Zur Playgroup-Übersicht' })).not.toBeInTheDocument()
  expect(await screen.findByRole('article')).toBeInTheDocument()
  expect(screen.getByRole('tab', { name: 'Games' })).toHaveAttribute('aria-selected', 'true')
  // Clickable history coexists with the nonblocking panel; nothing auto-dismisses it.
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)) })
  expect(screen.getByRole('region', { name: 'Spiel erfolgreich gespeichert' })).toBeInTheDocument()
  fireEvent.click(panel.getByRole('button', { name: 'Noch ein Spiel – gleiche Spieler' }))
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  // Only the members return: no decks, seat order, results or the previous date.
  expect(gameCard(1).getByText('Same name (…0002)')).toBeInTheDocument()
  expect(gameCard(2).getByText('Same name (…0003)')).toBeInTheDocument()
  expect(gameCard(1).getByText('Noch kein Deck ausgewählt')).toBeInTheDocument()
  expect(gameCard(3).getByRole('button', { name: 'Spieler 3 auswählen' })).toBeInTheDocument()
  expect(screen.getByLabelText('Spieldatum')).not.toHaveValue('2026-10-31')
  expect(screen.getByRole('button', { name: 'Sieg' })).toHaveAttribute('aria-pressed', 'true')
  expect(api.fetchMock.mock.calls.filter(([path, init]) => path === apiPath && init?.method === 'POST')).toHaveLength(1)
})

// Two full recording flows: split in two tests, so neither runs both flows within one test's time budget.
test('closing the success panel clears the saved handoff and returns focus to the Games page heading', async () => {
  setup([])
  window.history.replaceState(null, '', editorPath)
  render(<AppThemeProvider><AppRouter><App /></AppRouter></AppThemeProvider>)
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  await players()
  selectGameWinner('Same name (…0002)')
  fireEvent.click(screen.getByRole('button', { name: 'Spiel speichern' }))
  const panel = within(await screen.findByRole('region', { name: 'Spiel erfolgreich gespeichert' }))
  expect(window.history.state.usr.gameSaved).toEqual(expect.any(String))
  fireEvent.click(panel.getByRole('button', { name: 'Hinweis schließen' }))
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Spiel erfolgreich gespeichert' })).not.toBeInTheDocument())
  expect(window.location.pathname).toBe(gamesPath)
  expect(window.history.state.usr).toBeNull()
  expect(screen.getByRole('heading', { level: 2, name: group.name })).toHaveFocus()
  expect(screen.getByRole('tab', { name: 'Games' })).toHaveAttribute('aria-selected', 'true')
})

test('the Overview tab remains available while the success panel is shown', async () => {
  setup([])
  renderApp(<App />, editorPath)
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  await players()
  selectGameWinner('Same name (…0002)')
  fireEvent.click(screen.getByRole('button', { name: 'Spiel speichern' }))
  await screen.findByRole('region', { name: 'Spiel erfolgreich gespeichert' })
  fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
  await waitFor(() => expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true'))
  expect(screen.queryByRole('region', { name: 'Spiel erfolgreich gespeichert' })).not.toBeInTheDocument()
})

test('leaving the Games view retires the success panel; browser Back does not restore it', longFlow, async () => {
  setup([])
  window.history.replaceState(null, '', editorPath)
  render(<AppThemeProvider><AppRouter><App /></AppRouter></AppThemeProvider>)
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  await players()
  selectGameWinner('Same name (…0002)')
  fireEvent.click(screen.getByRole('button', { name: 'Spiel speichern' }))
  await screen.findByRole('region', { name: 'Spiel erfolgreich gespeichert' })
  fireEvent.click(await screen.findByRole('link', { name: /^Spieldetails:/ }))
  await screen.findByRole('heading', { name: 'Spieldetails' })
  act(() => window.history.back())
  await screen.findByRole('link', { name: /^Spieldetails:/ })
  expect(window.location.pathname).toBe(gamesPath)
  expect(screen.queryByRole('region', { name: 'Spiel erfolgreich gespeichert' })).not.toBeInTheDocument()
})

test('the leave dialog stamps the discard seal above the ink buttons, keeps focus on staying and ignores a stale discard (#462)', async () => {
  allowMotion()
  const { api } = setup([])
  window.history.replaceState(null, '', editorPath)
  render(<AppThemeProvider><AppRouter><App /></AppRouter></AppThemeProvider>)
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  await dirty()
  fireEvent.click(screen.getByRole('link', { name: 'Zur Spielehistorie' }))
  const dialog = await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' })
  expect(dialog.closest('[data-parchment-dialog]')).toBeInTheDocument()
  expect(within(dialog).getAllByRole('button').map(button => button.textContent)).toEqual(['Verwerfen und verlassen', 'Im Editor bleiben'])
  const seal = within(dialog).getByRole('button', { name: 'Verwerfen und verlassen' })
  expect(seal.querySelector('.wax-seal')).toBeInTheDocument()
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Im Editor bleiben' })).toHaveFocus())
  fireEvent.click(within(dialog).getByRole('button', { name: 'Im Editor bleiben' }))
  // The sheet still rolls up: a stale click on its seal neither discards nor navigates.
  expect(seal).toBeInTheDocument()
  fireEvent.click(seal)
  await waitFor(() => expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument())
  expect(window.location.pathname).toBe(editorPath)
  expect(gameCard(1).getByText('Same name (…0002)')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: 'Zur Spielehistorie' }))
  await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' })
  const discard = screen.getByRole('button', { name: 'Verwerfen und verlassen' })
  fireEvent.click(discard); fireEvent.click(discard)
  await screen.findByRole('link', { name: 'Spiel erfassen' })
  expect(window.location.pathname).toBe(gamesPath)
  expect(api.fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
})
