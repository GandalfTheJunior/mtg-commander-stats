import { statistics, emptyStatistics } from '../../test/statisticsFixtures'
import { stubLanHttpCrypto } from '../../test/lanHttp'
import { StrictMode } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeEach, expect, inject, test, vi } from 'vitest'
import App from '../../app/App'
import { AppRouter } from '../../app/AppRouter'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { appTheme } from '../../theme/theme'
import { selectTab } from '../../test/groupEntry'
import { gameAction, gameCard, openGameDetails, selectGameMember } from '../../test/gameEntry'
import { deckFor, deferred, gameApi, group, recorded, response, uid } from '../../test/gameFixtures'
import { gameUrl } from './gamePresentation'
import { groupUnavailable, groupUrl } from '../groups/groupNavigation'
import { goTo } from '../../test/renderApp'
import type { CurrentUser } from '../auth/api'
import type { Game } from './api'
import type { GroupDetails } from '../groups/api'
import { listEntries } from '../../test/groupListFixtures'

const groupPath = `/api/groups/${group.id}`
const gamePath = `${groupPath}/games/${uid(20)}`
const detailUrl = gameUrl(group.id, uid(20))
function setup() {
  const api = gameApi([recorded()])
  const state = { user: { id: uid(1), username: 'Owner' } as CurrentUser | null, loginUser: { id: uid(1), username: 'Owner' }, details: { ...group } as GroupDetails | null }
  const replies = new Map<string, Array<() => Response | Promise<Response>>>()
  const next = (path: string, reply: () => Response | Promise<Response>, method = 'GET') => {
    const key = `${method} ${path}`
    replies.set(key, [...replies.get(key) ?? [], reply])
  }
  const fetchMock = vi.fn(async (url: string, init?: RequestInit): Promise<Response> => {
    const method = init?.method ?? 'GET'
    const reply = replies.get(`${method} ${url}`)?.shift()
    if (reply) return reply()
    if (url === '/api/me') return response(state.user ?? {}, state.user ? 200 : 401)
    if (url === '/api/session') {
      state.user = method === 'DELETE' ? null : state.loginUser
      return method === 'DELETE' ? new Response(null, { status: 204 }) : response(state.user)
    }
    if (url.toLowerCase() === groupPath) return response(state.details ?? {}, state.details ? 200 : 403)
    if (url === '/api/groups') return response(state.details ? listEntries(state.details) : [])
    if (url === '/api/decks') return response([])
    return api.fetchMock(url.toLowerCase(), init)
  })
  vi.stubGlobal('fetch', fetchMock)
  const calls = (url: string, method = 'GET') => fetchMock.mock.calls.filter(([path, init]) => path === url && (init?.method ?? 'GET') === method)
  return { ...api, server: state, next, calls, fetchMock }
}
function clickLogout() {
  fireEvent.click(within(screen.getByRole('banner', { hidden: true })).getByRole('button', { hidden: true }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Abmelden' }))
}
function expectAccount(name: string) {
  expect(within(screen.getByRole('banner')).getByRole('button', { name })).toBeInTheDocument()
}
function show(path = detailUrl, state: unknown = null, strict = false) {
  window.history.replaceState({ usr: state, key: 'test' }, '', path)
  const ui = <AppThemeProvider><AppRouter><App /></AppRouter></AppThemeProvider>
  return render(strict ? <StrictMode>{ui}</StrictMode> : ui)
}
async function login() {
  const form = within((await screen.findByRole('heading', { name: 'Willkommen zurück!' })).closest('section')!)
  fireEvent.change(form.getByLabelText('E-Mail'), { target: { value: 'user@example.test' } })
  fireEvent.change(form.getByLabelText('Passwort'), { target: { value: 'a sufficient password' } })
  fireEvent.click(form.getByRole('button', { name: 'Anmelden' }))
  await screen.findByRole('navigation', { name: 'Main navigation' })
}
async function back() {
  act(() => window.history.back())
  await waitFor(() => expect(window.location.pathname).toBe(groupUrl(group.id, 'games')))
}
// Exercise navigation, guards and retirement with the capabilities of LAN HTTP.
beforeEach(stubLanHttpCrypto)

// A DRAW requires an explicit status for every participant; keep everyone in the game.
function recordDraw() {
  fireEvent.click(screen.getByRole('button', { name: 'Unentschieden' }))
  for (const field of screen.getAllByRole('combobox', { name: /^Ergebnis für / })) fireEvent.change(field, { target: { value: 'IN' } })
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
// Every test here drives the full App: about 2.5 s locally for the longer flows and twice that on CI
// runners where all suites run in parallel, as for GameSession.test.tsx (#472). They get ten seconds,
// never less than the configured default.
vi.setConfig({ testTimeout: Math.max(10_000, inject('testTimeout')) })
afterAll(() => { vi.resetConfig() })

test.each([false, true])('direct details verify session, group and game in order before exposing private fields (StrictMode %s)', async strict => {
  const api = setup(), me = deferred(), membership = deferred(), game = deferred()
  api.next('/api/me', () => me.promise.then(reply => reply.clone()))
  if (strict) api.next('/api/me', () => me.promise.then(reply => reply.clone()))
  api.next(groupPath, () => membership.promise)
  api.next(gamePath, () => game.promise)
  show(detailUrl, null, strict)
  expect(api.calls(groupPath)).toHaveLength(0)
  await act(async () => me.resolve(response(api.server.user)))
  await waitFor(() => expect(api.calls(groupPath).length).toBeGreaterThan(0))
  expect(api.calls(gamePath)).toHaveLength(0)
  expect(screen.queryByText('Deck 2')).not.toBeInTheDocument()
  await act(async () => membership.resolve(response(group)))
  await waitFor(() => expect(api.calls(gamePath)).toHaveLength(1))
  expect(screen.queryByRole('button', { name: 'Spiel löschen' })).not.toBeInTheDocument()
  await act(async () => game.resolve(response(recorded())))
  // The element can render before its passive focus effect runs.
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Spieldetails' })).toHaveFocus())
  expect(screen.getByText('Commander 2')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: 'Zur Spielehistorie' }))
  await waitFor(() => expect(window.location.pathname).toBe(groupUrl(group.id, 'games')))
  await waitFor(() => expect(api.calls(`${groupPath}/games/history`).length).toBeGreaterThan(0))
})

test('signed-out details resume after login and a reload starts fresh verification', async () => {
  const api = setup(); api.server.user = null
  const view = show()
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })
  expect(api.calls(groupPath)).toHaveLength(0)
  await login()
  await screen.findByRole('heading', { name: 'Spieldetails' })
  expect(window.location.pathname).toBe(detailUrl)
  view.unmount()
  show()
  await screen.findByRole('heading', { name: 'Spieldetails' })
  expect(api.calls(gamePath)).toHaveLength(2)
  expect(api.calls(groupPath)).toHaveLength(2)
})

test('UUID identity accepts mixed case without accepting other games or unsupported detail subpaths', async () => {
  const api = setup()
  const id = 'aabbccdd-1234-4abc-8def-abcdef123456'
  api.next(`${groupPath}/games/${id.toUpperCase()}`, () => response(recorded({ id })))
  const view = show(gameUrl(group.id.toUpperCase(), id.toUpperCase()))
  await screen.findByRole('heading', { name: 'Spieldetails' })
  view.unmount()
  show(`${detailUrl}/edit`)
  await screen.findByRole('form', { name: 'Spiel bearbeiten' })
  expect(api.calls(gamePath)).toHaveLength(1)
})

test.each(['group', 'game'])('invalid %s UUID never requests private game data', async which => {
  const api = setup()
  show(gameUrl(which === 'group' ? 'join-code' : group.id, which === 'game' ? 'not-a-uuid' : uid(20)))
  await screen.findByText(which === 'group' ? groupUnavailable : 'Spiel nicht mehr verfügbar')
  expect(api.calls(gamePath)).toHaveLength(0)
  expect(screen.queryByRole('heading', { name: 'Spieldetails' })).not.toBeInTheDocument()
})

test.each([403, 404])('group %s returns generically to Playgroups before requesting a game', async status => {
  const api = setup(); api.next(groupPath, () => response({}, status)); show()
  await screen.findByText(groupUnavailable)
  expect(window.location.pathname).toBe('/playgroups')
  expect(api.calls(gamePath)).toHaveLength(0)
})

test('game 404 in an accessible group returns to fresh games with generic feedback', async () => {
  const api = setup(); api.state.history = []; show()
  await screen.findByText('Spiel nicht mehr verfügbar')
  expect(window.location.pathname).toBe(detailUrl)
  expect(screen.getByRole('link', { name: 'Zur Spielehistorie' })).toHaveAttribute('href', groupUrl(group.id, 'games'))
  expect(screen.queryByText(/Spiel gelöscht/)).not.toBeInTheDocument()
})

test.each([403, 404])('game %s rechecks membership and distinguishes lost group access', async status => {
  const api = setup()
  api.next(groupPath, () => response(group)); api.next(groupPath, () => response({}, 403))
  api.next(gamePath, () => response({}, status)); show()
  await screen.findByText(groupUnavailable)
  expect(api.calls(groupPath)).toHaveLength(2)
  expect(screen.queryByRole('list', { name: 'Teilnehmende und Decks' })).not.toBeInTheDocument()
})

test.each(['group', 'game', 'malformed', 'wrong-group', 'wrong-game', 'network', 'forbidden'] as const)('unavailable/invalid %s keeps private data hidden until explicit safe retry', async failure => {
  const api = setup()
  if (failure === 'group') api.next(groupPath, () => response({}, 500))
  else api.next(gamePath, () => {
    if (failure === 'network') throw new Error('offline')
    if (failure === 'malformed') return response({ ...recorded(), participants: [] })
    if (failure === 'wrong-group') return response(recorded({ groupId: uid(99) }))
    if (failure === 'wrong-game') return response(recorded({ id: uid(99) }))
    return response({}, failure === 'forbidden' ? 403 : 500)
  })
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Spieldetails erneut prüfen' }))
  expect(screen.queryByRole('list', { name: 'Teilnehmende und Decks' })).not.toBeInTheDocument()
  await screen.findByRole('heading', { name: 'Spieldetails' })
  expect(screen.getByRole('button', { name: 'Spiel löschen' })).toBeInTheDocument()
})

test.each([['OWNER', 1, true], ['MEMBER', 2, true], ['MEMBER', 3, false], ['ADMIN', 1, true]] as const)('fresh %s viewer %s has actions only when entitled', async (role, actor, allowed) => {
  const api = setup(); api.server.details = { ...group, role }; api.server.user = { id: uid(actor), username: 'Viewer' }; show()
  await screen.findByRole('heading', { name: 'Spieldetails' })
  expect(Boolean(screen.queryByRole('button', { name: 'Spiel löschen' }))).toBe(allowed)
  expect(Boolean(screen.queryByRole('button', { name: 'Spiel bearbeiten' }))).toBe(allowed)
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
})

test('historical names/ordered assignments, duplicate names, archived and colorless decks and neutral creator fallback are truthful', async () => {
  const api = setup(), game = recorded({ creatorId: uid(99), result: 'DRAW', winnerUserId: null })
  game.participants[0].deck.archived = true
  game.participants[0].deck.colorIdentity = []
  game.participants[1].deck.colorIdentity = ['W', 'U', 'B', 'R', 'G']
  api.state.history = [game]
  api.server.details = { ...group, members: group.members.filter(person => person.userId !== uid(2)) }
  show()
  await screen.findByText('Unentschieden')
  const assignments = within(screen.getByRole('list', { name: 'Teilnehmende und Decks' })).getAllByRole('listitem')
  expect(assignments[0]).toHaveTextContent('Same name (…0002)')
  expect(assignments[0]).toHaveTextContent('Ehemaliges Mitglied')
  expect(assignments[0]).toHaveTextContent('Archiviertes Deck')
  expect(assignments[0]).toHaveTextContent('Farbidentität: Farblos')
  expect(assignments[1]).toHaveTextContent('W (Weiß) · U (Blau) · B (Schwarz) · R (Rot) · G (Grün)')
  expect(screen.getByText(`Ersteller: ${uid(99)}`)).toBeInTheDocument()
  expect(screen.queryByText(/Gewonnen:/)).not.toBeInTheDocument()
  expect(screen.getByText(/Erfasst am/).querySelector('time')).toHaveAttribute('datetime', game.recordedAt)
})

test('cards retain API order, winner, Commander and unknown play dates; active draft blocks detail entry', async () => {
  const api = setup()
  api.state.history = [recorded({ id: uid(21), result: 'DRAW', winnerUserId: null }), recorded()]
  show(groupUrl(group.id, 'games'))
  const cards = await screen.findAllByRole('link', { name: /^Spieldetails:/ })
  expect(cards.map(card => card.getAttribute('href'))).toEqual([gameUrl(group.id, uid(21)), detailUrl])
  expect(cards[0]).toHaveTextContent('Unentschieden')
  expect(cards[1]).toHaveTextContent('Same name (…0002) Commander 2')
  expect(cards[1]).not.toHaveTextContent('Deck:')
  expect(cards[1]).not.toHaveTextContent('Teilnehmende')
  expect(cards[1]).toHaveTextContent('Spieldatum unbekannt')
  fireEvent.click(screen.getByRole('link', { name: 'Spiel erfassen' }))
  await screen.findByRole('form', { name: 'Spiel erfassen' })
  await selectGameMember(1, 'Same name (…0002)')
  fireEvent.click(within(await screen.findByRole('dialog', { name: 'Deck auswählen' })).getByRole('button', { name: 'Schließen' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(window.location.pathname).toBe(`${groupUrl(group.id, 'games')}/new`)
  expect(gameCard(1).getByText('Same name (…0002)')).toBeInTheDocument()
  expect(cards[1]).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /^Spieldetails:/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: 'Zur Spielehistorie' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Verwerfen und verlassen' }))
  fireEvent.click(await screen.findByRole('link', { name: /^Spieldetails: Same name/ }))
  await screen.findByRole('heading', { name: 'Spieldetails' })
  await back()
  await screen.findByRole('link', { name: /^Spieldetails: Same name/ })
  act(() => window.history.forward())
  await screen.findByRole('heading', { name: 'Spieldetails' })
  expect(api.calls(gamePath)).toHaveLength(2)
})

test.each(['rights', 'gone'])('edit intent validates new membership/history when target is %s', async change => {
  const api = setup(); show(); await screen.findByRole('heading', { name: 'Spieldetails' })
  if (change === 'rights') api.server.details = { ...group, role: 'MEMBER' }
  else api.state.history = []
  await gameAction('Bearbeiten', false)
  if (change === 'rights') await screen.findByText('Dieses Spiel kann nicht bearbeitet werden.')
  else await screen.findByRole('button', { name: 'Erneut versuchen' })
  expect(screen.queryByRole('form', { name: 'Spiel bearbeiten' })).not.toBeInTheDocument()
  expect(window.location.pathname).toBe(`${detailUrl}/edit`)
})

test('direct edit verifies membership and game while the back action returns to the game', async () => {
  setup(); show(`${detailUrl}/edit`)
  await screen.findByRole('form', { name: 'Spiel bearbeiten' })
  fireEvent.click(screen.getByRole('link', { name: 'Zurück zum Spiel' }))
  await screen.findByRole('heading', { name: 'Spieldetails' })
  expect(window.location.pathname).toBe(detailUrl)
  expect(screen.queryByRole('form', { name: 'Spiel bearbeiten' })).not.toBeInTheDocument()
})

test('cancel/Escape/backdrop send zero DELETEs and restore a reachable actions trigger', async () => {
  const api = setup(); show()
  for (const cancelBy of ['button', 'escape', 'backdrop']) {
    await gameAction('Löschen', false)
    const dialog = await screen.findByRole('dialog', { name: 'Spiel endgültig löschen?' })
    expect(dialog).toHaveTextContent(uid(20))
    expect(dialog).toHaveTextContent('endgültig')
    expect(dialog).toHaveTextContent('Decknutzung wird nicht zurückgesetzt')
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Abbrechen' })).toHaveFocus())
    if (cancelBy === 'button') fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }))
    else if (cancelBy === 'escape') fireEvent.keyDown(dialog, { key: 'Escape' })
    else { const backdrop = document.querySelector('.MuiDialog-container')!; fireEvent.mouseDown(backdrop); fireEvent.click(backdrop) }
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Spiel löschen' })).toHaveFocus())
  }
  expect(api.calls(gamePath, 'DELETE')).toHaveLength(0)
})

test('DELETE guards CSRF and write lifetime, accepts only 204, replaces detail entry, and Back refetches', async () => {
  const api = setup(), csrf = deferred(), write = deferred()
  show(groupUrl(group.id, 'games')); await openGameDetails(); await gameAction('Löschen', false)
  api.next('/api/csrf', () => csrf.promise)
  api.next(gamePath, () => write.promise, 'DELETE')
  const confirm = screen.getByRole('button', { name: 'Endgültig löschen' })
  fireEvent.click(confirm); fireEvent.click(confirm)
  expect(screen.queryByRole('list', { name: 'Teilnehmende und Decks' })).not.toBeInTheDocument()
  expect(screen.queryByText(/Spiel gelöscht/)).not.toBeInTheDocument()
  await act(async () => csrf.resolve(response({ headerName: 'X-CSRF-TOKEN', token: 'token' })))
  await waitFor(() => expect(api.calls(gamePath, 'DELETE')).toHaveLength(1))
  api.state.history = []
  await act(async () => write.resolve(new Response(null, { status: 204 })))
  await screen.findByText('Spiel gelöscht. Die bisherige Decknutzung bleibt erhalten.')
  expect(window.location.pathname).toBe(groupUrl(group.id, 'games'))
  await back()
  await screen.findByText('Tamiyo hat noch keine Aufzeichnungen angefertigt. Sobald ihr ein paar Runden gespielt habt, seht ihr hier eure Historie.')
  expect(api.calls(gamePath)).toHaveLength(1)
})

test.each([200, 400, 403, 404, 409, 500, 'network'] as const)('unacknowledged DELETE %s hides old content and safely rechecks membership/game once', async status => {
  const api = setup(), check = deferred()
  show(); await gameAction('Löschen', false)
  api.next(gamePath, () => { if (status === 'network') throw new Error('offline'); return response({}, status) }, 'DELETE')
  api.next(groupPath, () => check.promise)
  fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }))
  await waitFor(() => expect(api.calls(groupPath)).toHaveLength(2))
  expect(screen.queryByRole('list', { name: 'Teilnehmende und Decks' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Spiel löschen' })).not.toBeInTheDocument()
  expect(screen.queryByText(/Spiel gelöscht/)).not.toBeInTheDocument()
  await act(async () => check.resolve(response({ ...group, role: 'MEMBER' })))
  await screen.findByRole('heading', { name: 'Spieldetails' })
  expect(screen.queryByRole('button', { name: 'Spiel löschen' })).not.toBeInTheDocument()
  expect(screen.getByText(/Die Löschung wurde nicht bestätigt/)).toBeInTheDocument()
  expect(api.calls(gamePath, 'DELETE')).toHaveLength(1)
  expect(api.calls(gamePath)).toHaveLength(2)
  expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument()
})

test.each(['csrf', 'write'])('current %s 401 expires the session without exposing game data', async stage => {
  const api = setup(); show(); await gameAction('Löschen', false)
  api.next(stage === 'csrf' ? '/api/csrf' : gamePath, () => response({}, 401), stage === 'csrf' ? 'GET' : 'DELETE')
  fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }))
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })
  expect(screen.queryByRole('list', { name: 'Teilnehmende und Decks' })).not.toBeInTheDocument()
  expect(screen.queryByText(/Spiel gelöscht/)).not.toBeInTheDocument()
})

test('ambiguous committed delete is inspected as gone and never automatically repeated or announced as success', async () => {
  const api = setup(); show(); await gameAction('Löschen', false)
  api.next(gamePath, () => { api.state.history = []; throw new Error('response lost') }, 'DELETE')
  fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }))
  await screen.findByText('Spiel nicht mehr verfügbar')
  expect(window.location.pathname).toBe(detailUrl)
  expect(screen.queryByRole('list', { name: 'Teilnehmende und Decks' })).not.toBeInTheDocument()
  expect(api.calls(gamePath, 'DELETE')).toHaveLength(1)
  expect(screen.queryByText(/Spiel gelöscht/)).not.toBeInTheDocument()
})

test.each(['denied', 'unavailable', 'invalid-game'])('failed delete recovery %s never restores stale details and explicit retry is read-only', async failure => {
  const api = setup(); show(); await gameAction('Löschen', false)
  api.next(gamePath, () => response({}, 403), 'DELETE')
  if (failure === 'denied') api.next(groupPath, () => response({}, 403))
  else if (failure === 'unavailable') api.next(groupPath, () => { throw new Error('offline') })
  else api.next(gamePath, () => response({ ...recorded(), creatorId: null }))
  fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }))
  if (failure === 'denied') await screen.findByText(groupUnavailable)
  else {
    fireEvent.click(await screen.findByRole('button', { name: 'Spieldetails erneut prüfen' }))
    await screen.findByRole('heading', { name: 'Spieldetails' })
  }
  expect(api.calls(gamePath, 'DELETE')).toHaveLength(1)
  expect(screen.queryByText(/Spiel gelöscht/)).not.toBeInTheDocument()
})

test.each((['read', 'csrf', 'delete', 'retry'] as const).flatMap(stage => [200, 401].map(status => ({ stage, status }))))('late $stage/$status after route retirement cannot restore/expire private state or send a prepared write', async ({ stage, status }) => {
  const api = setup(), late = deferred()
  if (stage === 'read') api.next(gamePath, () => late.promise)
  show()
  if (stage === 'read') await waitFor(() => expect(api.calls(gamePath)).toHaveLength(1))
  else if (stage === 'retry') {
    api.next(gamePath, () => response({}, 403), 'DELETE')
    await gameAction('Löschen', false)
    api.next(groupPath, () => late.promise)
    fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }))
    await waitFor(() => expect(api.calls(groupPath)).toHaveLength(2))
  } else {
    await gameAction('Löschen', false)
    api.next(stage === 'csrf' ? '/api/csrf' : gamePath, () => late.promise, stage === 'csrf' ? 'GET' : 'DELETE')
    fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }))
    await waitFor(() => expect(api.calls(stage === 'csrf' ? '/api/csrf' : gamePath, stage === 'csrf' ? 'GET' : 'DELETE')).toHaveLength(1))
  }
  fireEvent.click(await screen.findByRole('link', { name: 'Decks' }))
  await screen.findByRole('button', { name: 'Deck erstellen' })
  await act(async () => late.resolve(response(stage === 'csrf' ? { headerName: 'X-CSRF-TOKEN', token: 'late' } : stage === 'read' ? recorded() : group, status)))
  expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Spieldetails' })).not.toBeInTheDocument()
  if (stage === 'csrf') expect(api.calls(gamePath, 'DELETE')).toHaveLength(0)
})

test.each([1, 4])('logout and same/different UUID login (%s) retire old game GET/401 and CSRF writes', async actor => {
  const api = setup(), late = deferred()
  api.next(gamePath, () => late.promise)
  show(); await waitFor(() => expect(api.calls(gamePath)).toHaveLength(1))
  clickLogout()
  await screen.findByText('Du wurdest abgemeldet.')
  api.server.loginUser = { id: uid(actor), username: 'New session' }
  await login()
  await act(async () => late.resolve(response({}, 401)))
  expectAccount('New session')
  fireEvent.click(screen.getByRole('link', { name: 'Playgroups' }))
  fireEvent.click(await screen.findByRole('button', { name: group.name }))
  await selectTab('Spiele')
  await gameAction('Löschen')
  const csrf = deferred()
  api.next('/api/csrf', () => csrf.promise)
  fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }))
  await waitFor(() => expect(api.calls('/api/csrf').length).toBeGreaterThan(0))
  clickLogout()
  await screen.findByText('Du wurdest abgemeldet.')
  await login()
  await act(async () => csrf.resolve(response({ headerName: 'X-CSRF-TOKEN', token: 'retired' })))
  expect(api.calls(gamePath, 'DELETE')).toHaveLength(0)
  expectAccount('New session')
})


test.each([1, 4].flatMap(actor => [204, 401].map(status => ({ actor, status }))))('retired DELETE $status cannot affect a new session with user $actor', async ({ actor, status }) => {
  const api = setup(), late = deferred()
  show(); await gameAction('Löschen', false)
  api.next(gamePath, () => late.promise, 'DELETE')
  fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }))
  await waitFor(() => expect(api.calls(gamePath, 'DELETE')).toHaveLength(1))
  clickLogout()
  await screen.findByText('Du wurdest abgemeldet.')
  api.server.loginUser = { id: uid(actor), username: 'Replacement session' }
  await login()
  await act(async () => late.resolve(status === 204 ? new Response(null, { status: 204 }) : response({}, status)))
  expectAccount('Replacement session')
  expect(screen.queryByText(/Spiel gelöscht/)).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Spieldetails' })).not.toBeInTheDocument()
  expect(api.calls(gamePath, 'DELETE')).toHaveLength(1)
})


test('focused edit retains its draft until save and returns to the Games route', async () => {
  const api = setup()
  show(); await gameAction('Bearbeiten', false)
  await screen.findByRole('form', { name: 'Spiel bearbeiten' })
  expect(window.location.pathname).toBe(`${detailUrl}/edit`)
  recordDraw()
  expect(screen.getByRole('button', { name: 'Unentschieden' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(screen.getByRole('button', { name: 'Spiel speichern' }))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(window.location.pathname).toBe(groupUrl(group.id, 'games'))
  expect(api.calls(gamePath, 'PUT')).toHaveLength(1)
})

test.each([['OWNER', 1], ['MEMBER', 2]] as const)('LAN HTTP hands off %s game edits with fresh authorization, then prevents Forward replay', async (role, actor) => {
  const api = setup()
  api.server.user = { id: uid(actor), username: role === 'OWNER' ? 'Owner' : 'Creator' }
  api.server.details = { ...group, role }
  show(); await gameAction('Bearbeiten', false)
  await screen.findByRole('form', { name: 'Spiel bearbeiten' })
  expect(window.location.pathname).toBe(`${detailUrl}/edit`)
  recordDraw()
  fireEvent.click(screen.getByRole('button', { name: 'Spiel speichern' }))
  await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
  expect(api.calls(gamePath, 'PUT')).toHaveLength(1)
  expect(JSON.parse(api.calls(gamePath, 'PUT')[0][1]!.body as string)).toMatchObject({ result: 'DRAW', alternateWinCon: false })
  act(() => window.history.back())
  await screen.findByRole('heading', { name: 'Spieldetails' })
  act(() => window.history.forward())
  await screen.findByRole('link', { name: 'Spiel erfassen' })
  expect(screen.queryByRole('form', { name: 'Spiel bearbeiten' })).not.toBeInTheDocument()
})

test.each([1, 4])('LAN HTTP logout and login as %s retire a game draft and its history token', async actor => {
  const api = setup()
  show(); await gameAction('Bearbeiten', false)
  await screen.findByRole('form', { name: 'Spiel bearbeiten' })
  recordDraw()
  clickLogout()
  await screen.findByText('Du wurdest abgemeldet.')
  api.server.loginUser = { id: uid(actor), username: 'Replacement' }
  await login()
  // #434: the default login entry opens the sole active group's fresh Overview.
  await screen.findByRole('heading', { name: group.name })
  expect(window.location.pathname).toBe(groupUrl(group.id))
  act(() => window.history.back())
  await waitFor(() => expect(window.location.pathname).not.toBe(`${detailUrl}/edit`))
  expect(screen.queryByRole('form', { name: 'Spiel bearbeiten' })).not.toBeInTheDocument()
  expect(api.calls(gamePath, 'PUT')).toHaveLength(0)
})

test.each([
  { mode: 'normal', ranks: [2, 4, 1, 2], seats: [4, 2, 3, 1], order: [4, 2, 3, 1] },
  { mode: 'alternate', ranks: [4, 2, 4, 1, 2], seats: [2, 4, 5, 3, 1], order: [5, 1, 4, 2, 3] },
  { mode: 'draw', ranks: [null, null, null, null], seats: [4, 2, 3, 1], order: [4, 2, 3, 1] },
])('$mode orders strictly by saved start seat and labels results independently', async ({ mode, ranks, seats, order }) => {
  const api = setup()
  const participants = ranks.map((placement, i) => ({ ...recorded().participants[0], userId: uid(i + 1), username: `Player ${i + 1}`,
    placement, startPosition: seats[i], stillInGame: mode === 'draw' ? i % 2 === 0 : placement === 1 || (mode === 'alternate' && placement === 2),
  }))
  api.state.history = [recorded({ result: mode === 'draw' ? 'DRAW' : 'WIN', alternateWinCon: mode === 'alternate',
    winnerUserId: mode === 'draw' ? null : participants.find(p => p.placement === 1)!.userId, participants })]
  show()
  const list = await screen.findByRole('list', { name: 'Teilnehmende und Decks' })
  const cards = within(list).getAllByRole('listitem')
  expect(cards.map(card => within(card).getByRole('heading').textContent)).toEqual(order.map(i => `Player ${i}`))
  cards.forEach((card, i) => expect(card).toHaveTextContent(`Startplatz ${seats[order[i] - 1]}`))
  if (mode === 'draw') {
    expect(within(list).queryByText(/^Platz \d/)).not.toBeInTheDocument()
    expect(within(list).queryByText(/Sieg/)).not.toBeInTheDocument()
    expect(within(list).getAllByText('Noch im Spiel')).toHaveLength(2)
    expect(within(list).getAllByText('Ausgeschieden')).toHaveLength(2)
  } else {
    expect(within(list).getAllByRole('button', { name: mode === 'alternate' ? 'Alternative Siegbedingung' : 'Normaler Sieg' })).toHaveLength(1)
    cards.forEach((card, i) => {
      expect(within(card).getByText(`Platz ${ranks[order[i] - 1]}`)).toBeInTheDocument()
      expect(getComputedStyle(card).marginLeft).not.toMatch(/[1-9]/)
    })
  }
})

test('fresh details use current deck snapshots, including one to two commanders and missing artwork', async () => {
  const api = setup(), game = recorded()
  game.participants[0].deck.commanders[0].artCropUrl = 'https://cards.scryfall.io/old.jpg'
  api.state.history = [game]
  const first = show()
  fireEvent.error(await screen.findByRole('img', { name: 'Illustration für Commander 2', hidden: true }))
  first.unmount()
  const commander = game.participants[0].deck.commanders[0]
  const deck = { ...game.participants[0].deck, id: uid(999), commanders: [
    { ...commander, name: 'New first', artCropUrl: 'https://cards.scryfall.io/new.jpg' },
    { ...commander, name: 'New second', oracleId: uid(998), position: 2, artCropUrl: null },
  ] }
  api.state.history = [{ ...game, participants: [{ ...game.participants[0], deckId: deck.id, deck }, game.participants[1]] }]
  show()
  expect(await screen.findByRole('img', { name: 'Illustration für New first', hidden: true })).toHaveAttribute('src', 'https://cards.scryfall.io/new.jpg')
  expect(screen.getByRole('img', { name: 'Keine Illustration für New second verfügbar', hidden: true })).toBeInTheDocument()
  expect(screen.queryByText('Commander 2')).not.toBeInTheDocument()
  expect(api.fetchMock.mock.calls.some(([path]) => path.includes('scryfall'))).toBe(false)
})

const manaBoxUrl = 'https://manabox.app/decks/Synthetic-Mixed_123'
function linkedGame(count = 4): Game {
  return recorded({ winnerUserId: uid(1), participants: Array.from({ length: count }, (_, i) => ({
    userId: uid(i + 1), username: `Player ${i + 1}`, startPosition: i + 1, placement: i + 1, stillInGame: i === 0,
    deckId: deckFor(i + 1).id, deck: { ...deckFor(i + 1), archived: i === 1, manaBoxUrl: `${manaBoxUrl}-${i + 1}` },
  })) })
}

test.each([2, 4, 6])('associates exactly one safe independent ManaBox action with each authorized participant in a %s-player game', async count => {
  const api = setup(), game = linkedGame(count); api.state.history = [game]; show()
  const list = await screen.findByRole('list', { name: 'Teilnehmende und Decks' })
  const cards = within(list).getAllByRole('listitem')
  expect(within(list).getAllByRole('link', { name: /ManaBox/ })).toHaveLength(count)
  cards.forEach((card, index) => {
    const link = within(card).getByRole('link', { name: `Deck ${index + 1}: Deck in ManaBox ansehen (öffnet einen neuen Tab)` })
    expect(link).toHaveAttribute('href', game.participants[index].deck.manaBoxUrl)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link.closest('button')).toBeNull()
    expect(link.closest('a')).toBe(link)
  })
  expect(within(cards[1]).getByText(/Archiviertes Deck/)).toBeInTheDocument()
  fireEvent.click(within(cards[0]).getByRole('link'))
  expect(window.location.pathname).toBe(detailUrl)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('mixed availability preserves archived/former-member history while omitting absent, null and unsafe actions', async () => {
  const api = setup(), game = linkedGame(6)
  delete game.participants[2].deck.manaBoxUrl
  game.participants[3].deck.manaBoxUrl = null
  game.participants[4].deck.manaBoxUrl = 'https://evil.test/decks/id'
  delete game.participants[5].deck.manaBoxUrl
  api.state.history = [game]; show()
  const list = await screen.findByRole('list', { name: 'Teilnehmende und Decks' })
  expect(within(list).getAllByRole('link', { name: /ManaBox/ })).toHaveLength(2)
  const former = within(list).getAllByRole('listitem')[5]
  expect(former).toHaveTextContent('Ehemaliges Mitglied')
  expect(former).toHaveTextContent('Deck 6')
  expect(former).toHaveTextContent('Platz 6')
  expect(within(former).queryByRole('link')).not.toBeInTheDocument()
})

test.each([401, 403, 404, 'omitted'] as const)('fresh details after %s never recover an older authorized link', async outcome => {
  const api = setup(); api.state.history = [linkedGame()]; show()
  await screen.findByRole('link', { name: /Deck 1:.*ManaBox/ })
  fireEvent.click(screen.getByRole('link', { name: 'Zur Spielehistorie' }))
  await screen.findByRole('link', { name: /^Spieldetails:/ })
  api.next(gamePath, () => response(outcome === 'omitted' ? recorded() : {}, outcome === 'omitted' ? 200 : outcome))
  fireEvent.click(screen.getByRole('link', { name: /^Spieldetails:/ }))
  await waitFor(() => expect(api.calls(gamePath)).toHaveLength(2))
  await waitFor(() => expect(screen.queryByText('Gruppenberechtigung und Spiel werden geprüft…')).not.toBeInTheDocument())
  expect(screen.queryByRole('link', { name: /ManaBox/ })).not.toBeInTheDocument()
})

test('game navigation and logout retire links and ignore late authorized responses from an older context', async () => {
  const api = setup(), pending = deferred()
  api.state.history = [linkedGame(), linkedGame(2)]
  api.state.history[1].id = uid(21)
  api.state.history[1].participants.forEach(person => { delete person.deck.manaBoxUrl })
  show(); await screen.findByRole('link', { name: /Deck 1:.*ManaBox/ })
  fireEvent.click(screen.getByRole('link', { name: 'Zur Spielehistorie' }))
  await screen.findAllByRole('link', { name: /^Spieldetails:/ })
  expect(screen.queryByRole('link', { name: /ManaBox/ })).not.toBeInTheDocument()
  api.next(gamePath, () => pending.promise)
  fireEvent.click(screen.getAllByRole('link', { name: /^Spieldetails:/ })[0])
  await waitFor(() => expect(api.calls(gamePath)).toHaveLength(2))
  await goTo('Playgroups')
  fireEvent.click(await screen.findByRole('button', { name: group.name }))
  await selectTab('Spiele')
  const links = await screen.findAllByRole('link', { name: /^Spieldetails:/ })
  fireEvent.click(links[1]); await screen.findByRole('heading', { name: 'Spieldetails' })
  await act(async () => pending.resolve(response(linkedGame())))
  expect(window.location.pathname).toBe(gameUrl(group.id, uid(21)))
  expect(screen.queryByRole('link', { name: /ManaBox/ })).not.toBeInTheDocument()
  clickLogout()
  expect(screen.queryByRole('link', { name: /ManaBox/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Teilnehmende und Decks' })).not.toBeInTheDocument()
})

test.each([1, 4])('logout retires visible links and late authorized reads cannot restore them after login as %s', async actor => {
  const api = setup(), pending = deferred()
  api.state.history = [linkedGame()]; show()
  await screen.findByRole('link', { name: /Deck 1:.*ManaBox/ })
  clickLogout()
  expect(screen.queryByRole('link', { name: /ManaBox/ })).not.toBeInTheDocument()
  await screen.findByText('Du wurdest abgemeldet.')
  await login(); await goTo('Playgroups')
  fireEvent.click(await screen.findByRole('button', { name: group.name }))
  await selectTab('Spiele')
  api.next(gamePath, () => pending.promise)
  fireEvent.click(await screen.findByRole('link', { name: /^Spieldetails:/ }))
  await waitFor(() => expect(api.calls(gamePath)).toHaveLength(2))
  clickLogout()
  await screen.findByText('Du wurdest abgemeldet.')
  api.server.loginUser = { id: uid(actor), username: 'Replacement session' }
  await login()
  await act(async () => pending.resolve(response(linkedGame())))
  expectAccount('Replacement session')
  expect(screen.queryByRole('link', { name: /ManaBox/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Teilnehmende und Decks' })).not.toBeInTheDocument()
})

test.each(['edit', 'delete'].flatMap(action => [true, false].map(confirmed => ({ action, confirmed }))))('$action confirmed=$confirmed returns to freshly fetched statistics without fabricating a write', async ({ action, confirmed }) => {
  const api = setup()
  api.state.statistics = statistics()
  show(groupUrl(group.id, 'statistics'))
  await screen.findByRole('list', { name: 'Spieler mit den meisten Partien' })
  await selectTab('Spiele')
  await gameAction(action === 'edit' ? 'Bearbeiten' : 'Löschen')
  if (confirmed) api.state.statistics = emptyStatistics()
  if (action === 'edit') {
    await screen.findByRole('form', { name: 'Spiel bearbeiten' })
    if (confirmed) {
      recordDraw()
      fireEvent.click(screen.getByRole('button', { name: 'Spiel speichern' }))
      await screen.findByRole('heading', { name: 'Spiel erfolgreich gespeichert' })
    } else {
      fireEvent.click(screen.getByRole('link', { name: 'Zurück zum Spiel' }))
      fireEvent.click(await screen.findByRole('link', { name: 'Zur Spielehistorie' }))
    }
  } else if (confirmed) {
    fireEvent.click(screen.getByRole('button', { name: 'Endgültig löschen' }))
    await screen.findByText('Spiel gelöscht. Die bisherige Decknutzung bleibt erhalten.')
  } else {
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
    fireEvent.click(await screen.findByRole('link', { name: 'Zur Spielehistorie' }))
  }
  await selectTab('Statistiken')
  if (confirmed) await screen.findByText('Noch keine Spielerstatistiken.')
  else await screen.findByRole('list', { name: 'Spieler mit den meisten Partien' })
  expect(api.calls(`${groupPath}/statistics`)).toHaveLength(2)
  expect(api.calls(gamePath, action === 'edit' ? 'PUT' : 'DELETE')).toHaveLength(confirmed ? 1 : 0)
})

test.each([null, '2026-10-31'])('uses the real nullable play date %s separately from recording metadata', async playedOn => {
  const api = setup(); api.state.history = [recorded({ playedOn })]; show()
  await screen.findByRole('heading', { name: 'Spieldetails' })
  if (playedOn) expect(screen.getByText('31.10.2026').closest('p')).toHaveTextContent('Gespielt am 31.10.2026')
  else expect(screen.getByText('Spieldatum unbekannt')).toBeInTheDocument()
  const list = screen.getByRole('list', { name: 'Teilnehmende und Decks' })
  expect(list.compareDocumentPosition(screen.getByText(/Erfasst am/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(screen.queryByText(/Gewonnen:/)).not.toBeInTheDocument()
})

test.each([[5_159_999, 'Dauer: 1 Std. 25 Min.'], [0, 'Dauer: unter 1 Min.'], [null, null]] as const)('a duration of %s ms follows the play date only when measured (#582)', async (durationMillis, line) => {
  const api = setup(); api.state.history = [recorded({ playedOn: '2026-10-31', durationMillis })]; show()
  await screen.findByRole('heading', { name: 'Spieldetails' })
  if (line) expect(screen.getByText('31.10.2026').closest('p')!.nextElementSibling).toHaveTextContent(line)
  else expect(screen.queryByText(/Dauer/)).not.toBeInTheDocument()
})

test.each([false, true])('unknown ranks and status stay unknown with alternate=%s and winner in seat four', async alternateWinCon => {
  const api = setup(), game = linkedGame()
  game.alternateWinCon = alternateWinCon
  game.winnerUserId = game.participants[3].userId
  game.participants.forEach((person, index) => { person.placement = index === 3 ? 1 : null; person.stillInGame = index === 3 ? true : alternateWinCon ? null : false })
  api.state.history = [game]; show()
  const list = await screen.findByRole('list', { name: 'Teilnehmende und Decks' })
  expect(within(list).getAllByText(/^Platz \d/)).toHaveLength(1)
  const cards = within(list).getAllByRole('listitem')
  const label = alternateWinCon ? 'Alternative Siegbedingung' : 'Normaler Sieg'
  fireEvent.click(within(cards[3]).getByRole('button', { name: label }))
  const dialog = await screen.findByRole('dialog', { name: label })
  expect(within(dialog).getByText(label)).toBeInTheDocument()
  fireEvent.keyDown(dialog, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test('a real Companion gets the C-ring line instead of the popover, and the signet opens all cards in the shared viewer (#525)', async () => {
  const api = setup(), game = recorded(), deck = game.participants[0].deck
  deck.commanders.push({ ...deck.commanders[0], name: 'Second Commander', oracleId: uid(777), position: 2 })
  deck.companion = { ...deck.commanders[0], name: 'Saved Companion' }
  api.state.history = [game]; show()
  const frame = await screen.findByRole('button', { name: 'Karten anzeigen: Commander 2, Second Commander, Companion Saved Companion' })
  const card = frame.closest('li')!
  expect(screen.queryByRole('button', { name: 'Companion anzeigen' })).not.toBeInTheDocument()
  expect(card).not.toHaveTextContent('Ⓒ')
  expect(within(card).getByText('Companion:').parentElement).toHaveTextContent('Companion: Saved Companion')
  expect(within(card).queryByRole('group', { name: 'Gespeicherte Kartenillustrationen' })).not.toBeInTheDocument()
  // One frame target per participant; the Companion is the signet's centred bottom artwork, not a separate trigger.
  expect(within(card).getAllByRole('button', { name: /anzeigen/ })).toEqual([frame])
  expect(frame.firstElementChild).toHaveStyle({ width: '112px', height: '82px' })
  expect(frame.firstElementChild!.children[2]).toHaveStyle({ left: '30%', top: '55%' })
  // The page focuses its heading in a passive effect once loaded (#306). Without this wait, a slow runner lets that
  // focus land while the dialog opens, which then returns the focus to the heading.
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Spieldetails' })).toHaveFocus())
  frame.focus(); fireEvent.click(frame)
  const dialog = await screen.findByRole('dialog', { name: 'Commander 2' })
  fireEvent.click(within(dialog).getByRole('tab', { name: 'Saved Companion, Companion' }))
  expect(dialog).toHaveAccessibleName('Saved Companion')
  expect(dialog).toHaveTextContent('Kein Kartenbild gespeichert.')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Schließen' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  await waitFor(() => expect(frame).toHaveFocus())
})

test.each(['details', 'delete', 'victory', 'companion'])('window refocus preserves the loaded %s view and focus without another read', async mode => {
  const api = setup(), game = linkedGame()
  // A stored card image keeps the opened full card view free of the missing-image notice.
  game.participants[0].deck.companion = { ...game.participants[0].deck.commanders[0], name: 'Saved Companion',
    cardFaces: [{ faceIndex: null, name: 'Saved Companion', typeLine: null, oracleText: null, imageUrl: 'https://cards.scryfall.io/normal/companion.jpg' }] }
  api.state.history = [game]; show()
  const link = await screen.findByRole('link', { name: /Deck 1:.*ManaBox/ })
  // The page focuses its heading in a passive effect once loaded (#306). Wait for that initial
  // focus, so it cannot land after the baseline below and look like a refocus side effect.
  await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Spieldetails' })).toHaveFocus())
  const list = screen.getByRole('list', { name: 'Teilnehmende und Decks' })
  expect(within(list).getAllByRole('button', { name: /^Karten? anzeigen: / })).toHaveLength(4)
  let dialog: HTMLElement | null = null
  if (mode === 'delete') {
    await gameAction('Löschen', false)
    dialog = await screen.findByRole('dialog', { name: 'Spiel endgültig löschen?' })
    await waitFor(() => expect(within(dialog!).getByRole('button', { name: 'Abbrechen' })).toHaveFocus())
  } else if (mode !== 'details') {
    if (mode === 'victory') fireEvent.click(screen.getByRole('button', { name: 'Normaler Sieg' }))
    else fireEvent.click(screen.getByRole('button', { name: /Companion Saved Companion$/ }))
    dialog = await screen.findByRole('dialog', { name: mode === 'victory' ? 'Normaler Sieg' : 'Commander 1' })
    if (mode === 'companion') fireEvent.click(within(dialog).getByRole('tab', { name: 'Saved Companion, Companion' }))
    act(() => within(dialog!).getByRole('button', { name: 'Schließen' }).focus())
  } else act(() => link.focus())
  const focused = document.activeElement
  // An unavailable service must not turn a routine app/tab switch into an error.
  api.next(groupPath, () => { throw new Error('offline') })
  fireEvent(window, new Event('focus'))
  await act(async () => { await Promise.resolve() })
  expect(document.activeElement).toBe(focused)
  expect(list.isConnected).toBe(true)
  expect(link.isConnected).toBe(true)
  if (dialog) expect(dialog).toBeVisible()
  expect(screen.queryByText('Gruppenberechtigung und Spiel werden geprüft…')).not.toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(api.calls(groupPath)).toHaveLength(1)
  expect(api.calls(gamePath)).toHaveLength(1)
  expect(api.calls(gamePath, 'DELETE')).toHaveLength(0)
})

test('the delete dialog stamps the trash seal, keeps focus on Abbrechen and a stale click while it rolls up deletes nothing (#462)', async () => {
  const api = setup(); show()
  await gameAction('Löschen', false)
  const dialog = await screen.findByRole('dialog', { name: 'Spiel endgültig löschen?' })
  expect(dialog.closest('[data-parchment-dialog]')).toBeInTheDocument()
  expect(within(dialog).getAllByRole('button').map(button => button.textContent)).toEqual(['Endgültig löschen', 'Abbrechen'])
  const seal = within(dialog).getByRole('button', { name: 'Endgültig löschen' })
  expect(seal.querySelector('.wax-seal')).toBeInTheDocument()
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Abbrechen' })).toHaveFocus())
  fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }))
  expect(dialog).toHaveTextContent(uid(20))
  fireEvent.click(seal)
  await waitFor(() => expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument())
  await waitFor(() => expect(screen.getByRole('button', { name: 'Spiel löschen' })).toHaveFocus())
  expect(api.calls(gamePath, 'DELETE')).toHaveLength(0)
})

// #522: the stone wall lies behind every state, and nothing sits directly on the stone.
const detailsSection = () => screen.getByRole('region', { name: 'Spieldetails' })
const headingSheet = () => screen.getByRole('link', { name: 'Zur Spielehistorie' }).closest('[data-parchment-sheet]')!
function expectAllTextOnParchment() {
  expect(document.querySelectorAll('[data-stone-backdrop]')).toHaveLength(1)
  const walker = document.createTreeWalker(detailsSection(), NodeFilter.SHOW_TEXT)
  const loose: string[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent?.trim() && !node.parentElement?.closest('[data-parchment-sheet], [data-parchment-card]')) loose.push(node.textContent)
  }
  expect(loose).toEqual([])
}

test('checking, error, unavailable and loaded details lie on the stone wall with every text on parchment (#522)', async () => {
  const api = setup(), game = deferred()
  api.next(gamePath, () => game.promise)
  api.next(gamePath, () => response(recorded()))
  const view = show()
  const checking = await screen.findByText('Gruppenberechtigung und Spiel werden geprüft…')
  expect(headingSheet()).toContainElement(checking)
  expectAllTextOnParchment()
  await act(async () => game.resolve(response({}, 500)))
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Gruppenberechtigung oder Spieldaten konnten nicht sicher bestätigt werden.')
  expect(alert.closest('[data-parchment-sheet]')).not.toBe(headingSheet())
  expect(alert.closest('[data-parchment-sheet]')).toContainElement(screen.getByRole('button', { name: 'Spieldetails erneut prüfen' }))
  expectAllTextOnParchment()
  fireEvent.click(screen.getByRole('button', { name: 'Spieldetails erneut prüfen' }))
  const heading = await screen.findByRole('heading', { name: 'Spieldetails' })
  expect(headingSheet()).toContainElement(heading)
  expect(headingSheet()).toHaveTextContent('Spieldatum unbekannt')
  const cards = within(screen.getByRole('list', { name: 'Teilnehmende und Decks' })).getAllByRole('listitem')
  expect(cards).toHaveLength(2)
  for (const card of cards) expect(card).toHaveAttribute('data-parchment-card')
  // Metadata and the management seals share one sheet below the list, apart from the heading sheet.
  const footer = screen.getByText(/^Spielkennung:/).closest('[data-parchment-sheet]')
  expect(footer).not.toBe(headingSheet())
  expect(footer).toContainElement(screen.getByRole('button', { name: 'Spiel bearbeiten' }))
  expect(footer).toContainElement(screen.getByRole('button', { name: 'Spiel löschen' }))
  expectAllTextOnParchment()
  view.unmount()
  expect(document.querySelector('[data-stone-backdrop]')).toBeNull()

  api.state.history = []
  show(gameUrl(group.id, uid(21)))
  const missing = await screen.findByText('Spiel nicht mehr verfügbar')
  expect(headingSheet()).toContainElement(missing)
  expectAllTextOnParchment()
})

test('edit and delete are captioned wax seals, and only the winner card carries the ink frame (#522)', async () => {
  setup(); show()
  await screen.findByRole('heading', { name: 'Spieldetails' })
  for (const name of ['Spiel bearbeiten', 'Spiel löschen']) {
    const seal = screen.getByRole('button', { name })
    expect(seal.querySelector('svg.wax-seal')).toBeInTheDocument()
    expect(seal.querySelector('.wax-caption')).toHaveTextContent(name)
  }
  // The fixture's winner starts first.
  const cards = within(screen.getByRole('list', { name: 'Teilnehmende und Decks' })).getAllByRole('listitem')
  expect(cards.map(card => card.hasAttribute('data-winner'))).toEqual([true, false])
  expect(within(cards[0]).getByRole('button', { name: 'Normaler Sieg' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Spiel bearbeiten' }))
  await screen.findByRole('form', { name: 'Spiel bearbeiten' })
})

test('information popovers keep the dark style although they open from a parchment card (#522)', async () => {
  setup(); show()
  await screen.findByRole('heading', { name: 'Spieldetails' })
  fireEvent.click(screen.getByRole('button', { name: 'Normaler Sieg' }))
  const popover = await screen.findByRole('dialog', { name: 'Normaler Sieg' })
  const paper = popover.closest<HTMLElement>('.MuiPopover-paper')!
  expect(paper.closest('[data-parchment-card]')).toBeNull()
  expect(getComputedStyle(paper).backgroundColor).toBe(hexToRgb(appTheme.palette.background.paper))
})

function hexToRgb(hex: string) {
  const [r, g, b] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16))
  return `rgb(${r}, ${g}, ${b})`
}
