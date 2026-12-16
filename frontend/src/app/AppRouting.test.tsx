import { clickAccountLogout } from '../test/accountActions'
import { savedCommander } from '../test/commanderFixtures'
import { stubLanHttpCrypto } from '../test/lanHttp'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AppRouter as BrowserRouter } from './AppRouter'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { AppThemeProvider } from '../theme/AppThemeProvider'
import { deferred, group, recorded, response, uid } from '../test/gameFixtures'
import { goTo } from '../test/renderApp'
import type { CurrentUser } from '../features/auth/api'
import { listEntries } from '../test/groupListFixtures'

const owner = { id: uid(1), username: 'Owner' }
const deck = { id: uid(101), name: 'Current deck', commanders: [savedCommander('Karn')], colorIdentity: [], everUsed: false, archived: false }

function setup() {
  const state = { user: owner as CurrentUser | null, loginUser: owner, groups: [group], decks: [deck] }
  const pending = new Map<string, Array<() => Response | Promise<Response>>>()
  function next(path: string, reply: () => Response | Promise<Response>, method = 'GET') {
    const key = `${method} ${path}`
    pending.set(key, [...pending.get(key) ?? [], reply])
  }
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const reply = pending.get(`${method} ${path}`)?.shift()
    if (reply) return reply()
    if (path.startsWith('/api/scryfall/commanders?')) return response([{ ...savedCommander('Karn'), thumbnailUrl: null }])
    if (path === '/api/me') return response(state.user ?? {}, state.user ? 200 : 401)
    if (path === '/api/csrf') return response({ headerName: 'X-CSRF-TOKEN', token: 'routing-token' })
    if (path === '/api/session') {
      state.user = method === 'DELETE' ? null : state.loginUser
      return method === 'DELETE' ? new Response(null, { status: 204 }) : response(state.user)
    }
    if (path === '/api/decks') return response(state.decks)
    if (path === '/api/groups') return response(listEntries(...state.groups))
    if (path === `/api/groups/${group.id}`) return response(group)
    if (path.endsWith('/games')) return response([recorded()])
    if (path.endsWith('/statistics')) return response({ players: [], decks: [] })
    throw new Error(`Unexpected request ${method} ${path}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  return { state, fetchMock, next }
}

function show(path: string) {
  window.history.replaceState(null, '', path)
  return render(<AppThemeProvider><BrowserRouter><App /></BrowserRouter></AppThemeProvider>)
}

async function signIn() {
  const form = within(screen.getByRole('heading', { name: 'Willkommen zurück!' }).closest('section')!)
  fireEvent.change(form.getByLabelText('E-Mail'), { target: { value: 'owner@example.test' } })
  fireEvent.change(form.getByLabelText('Passwort'), { target: { value: 'correct horse battery' } })
  fireEvent.click(form.getByRole('button', { name: 'Anmelden' }))
  await screen.findByText('Anmeldung erfolgreich.')
}

function hidden() {
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  expect(screen.queryByText(deck.name)).not.toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Group details' })).not.toBeInTheDocument()
}

async function destination(name: 'Playgroups' | 'Decks') {
  const link = await screen.findByRole('link', { name, current: 'page' })
  expect(link).toHaveAttribute('href', `/${name.toLowerCase()}`)
  const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
  expect(within(navigation).getAllByRole('link')).toHaveLength(2)
  expect(within(navigation).getAllByRole('link', { current: 'page' })).toHaveLength(1)
}

// Exercise navigation, guards and retirement with the capabilities of LAN HTTP.
beforeEach(stubLanHttpCrypto)

afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, '', '/') })

test.each(['/unknown', '/decks/123'])('signed-out invalid %s becomes the default entry and opens the sole group after login', async path => {
  const api = setup(); api.state.user = null
  const length = window.history.length
  show(path)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })
  expect(window.location.pathname).toBe('/')
  hidden()
  expect(api.fetchMock.mock.calls.some(([url]) => url === '/api/groups')).toBe(false)
  await signIn()
  await screen.findByRole('heading', { name: group.name })
  expect(window.location.pathname).toBe(`/playgroups/${group.id}`)
  expect(window.history.length).toBe(length)
  expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
})

test.each([
  ['/', 'Playgroups'], ['/dashboard', 'Playgroups'], ['/decks', 'Decks'], ['/playgroups', 'Playgroups'],
  ['/unknown', 'Playgroups'], ['/decks/123', 'Playgroups'], ['/playgroups/123', 'Playgroups'],
] as const)('signed-out %s is safe and sign-in opens only the valid destination %s', async (path, target) => {
  const api = setup(); api.state.user = null
  api.state.groups = [group, { ...group, id: uid(11), name: 'Another group' }]
  show(path)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })
  hidden()
  expect(api.fetchMock).toHaveBeenCalledTimes(1)
  await signIn()
  await destination(target)
  expect(window.location.pathname).toBe(`/${target.toLowerCase()}`)
  if (target === 'Decks') await screen.findByText(deck.name)
  else {
    await screen.findByRole('button', { name: group.name })
    expect(screen.getByRole('heading', { level: 2, name: 'Meine Playgroups' })).toBeInTheDocument()
    // #433: the Playgroups landing reads only groups; deck reads belong to the Decks destination.
    expect(api.fetchMock.mock.calls.some(([url]) => url === '/api/decks')).toBe(false)
  }
})

test.each([
  ['/', 'Playgroups'], ['/dashboard', 'Playgroups'], ['/decks', 'Decks'], ['/playgroups', 'Playgroups'],
  ['/missing', 'Playgroups'],
] as const)('restores %s only after confirming the session, canonicalizing with replace', async (path, target) => {
  const api = setup(), checking = deferred()
  api.state.groups = [group, { ...group, id: uid(11), name: 'Another group' }]
  api.next('/api/me', () => checking.promise)
  const length = window.history.length
  show(path)
  expect(screen.getByText('Sitzung wird geprüft …')).toBeInTheDocument()
  hidden()
  await act(async () => checking.resolve(response(owner)))
  await destination(target)
  expect(window.location.pathname).toBe(`/${target.toLowerCase()}`)
  expect(window.history.length).toBe(length)
})

test('Back and Forward follow the URL and remount only the destination manager with fresh data', async () => {
  const api = setup(); show('/playgroups'); await destination('Playgroups')
  await screen.findByRole('button', { name: group.name })
  await goTo('Decks'); await screen.findByText(deck.name)
  expect(screen.queryByRole('heading', { name: 'Meine Playgroups', level: 2 })).not.toBeInTheDocument()
  await goTo('Playgroups'); await screen.findByRole('button', { name: group.name })
  expect(screen.queryByRole('heading', { name: 'Meine Decks' })).not.toBeInTheDocument()
  api.state.decks = [{ ...deck, name: 'Refreshed deck' }]
  await act(async () => window.history.back())
  await destination('Decks'); await screen.findByText('Refreshed deck')
  api.state.groups = [{ ...group, name: 'Refreshed group' }]
  await act(async () => window.history.forward())
  await destination('Playgroups')
  // Route selection can commit before the remounted manager's request effect.
  // Wait for fresh response content before checking exact request counts.
  await screen.findByRole('button', { name: 'Refreshed group' })
  expect(screen.queryByText('Refreshed deck')).not.toBeInTheDocument()
  expect(api.fetchMock.mock.calls.filter(([url]) => url === '/api/decks')).toHaveLength(2)
  expect(api.fetchMock.mock.calls.filter(([url]) => url === '/api/groups')).toHaveLength(3)
})

test.each(['Decks', 'Playgroups'] as const)('a current %s route 401 retires the session; Back still shows only safe authentication', async name => {
  const api = setup()
  const start = name === 'Decks' ? 'Playgroups' : 'Decks'
  show(`/${start.toLowerCase()}`); await destination(start)
  await screen.findByText(start === 'Decks' ? deck.name : group.name)
  api.next(`/api/${name === 'Decks' ? 'decks' : 'groups'}`, () => response({}, 401))
  await goTo(name)
  await screen.findByText('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.'); hidden()
  await act(async () => window.history.back())
  await waitFor(() => expect(window.location.pathname).toBe(`/${start.toLowerCase()}`))
  hidden()
  expect(screen.getByRole('heading', { name: 'Willkommen zurück!' })).toBeInTheDocument()
})

test('Playgroup entries require fresh authorization and returning refetches the list', async () => {
  const api = setup(), checking = deferred()
  const detailPath = `/api/groups/${group.id}`
  show('/playgroups')
  const entry = await screen.findByRole('button', { name: group.name })
  expect(entry).toHaveAccessibleDescription(`4 Mitglieder · 0 Spiele, Übersicht, ${group.id}`)
  expect(api.fetchMock.mock.calls.some(([url]) => url === detailPath || url.endsWith('/join-code') || url.endsWith('/games'))).toBe(false)

  api.next(detailPath, () => checking.promise)
  fireEvent.click(entry)
  await screen.findByText('Gruppenberechtigung wird geprüft…')
  expect(window.location.pathname).toBe(`/playgroups/${group.id}`)
  expect(screen.queryByRole('heading', { name: group.name })).not.toBeInTheDocument()
  expect(api.fetchMock.mock.calls.some(([url]) => url.endsWith('/join-code') || url.endsWith('/games'))).toBe(false)
  await act(async () => checking.resolve(response(group)))
  await screen.findByRole('heading', { name: group.name })

  fireEvent.click(screen.getByRole('link', { name: 'Zurück zu Playgroups' }))
  fireEvent.click(await screen.findByRole('button', { name: group.name }))
  await screen.findByRole('heading', { name: group.name })
  expect(api.fetchMock.mock.calls.filter(([url]) => url === '/api/groups')).toHaveLength(2)
  expect(api.fetchMock.mock.calls.filter(([url]) => url === detailPath)).toHaveLength(2)
  expect(api.fetchMock.mock.calls.some(([url]) => url.endsWith('/join-code'))).toBe(false)
  expect(api.fetchMock.mock.calls.some(([, init]) => init?.method && init.method !== 'GET')).toBe(false)
})

test('the playgroup page stays mounted across its tabs instead of re-checking access on each switch', async () => {
  setup()
  show(`/playgroups/${group.id}`)
  const heading = await screen.findByRole('heading', { name: group.name, level: 2 })
  for (const name of ['Games', 'Members', 'Overview']) {
    fireEvent.click(screen.getByRole('tab', { name }))
    expect(screen.queryByText('Gruppenberechtigung wird geprüft…')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: group.name, level: 2 })).toBe(heading)
    expect(await screen.findByRole('tab', { name, selected: true })).toBeInTheDocument()
  }
})

test('entering a statistics subview of the mounted group page still re-checks group access', async () => {
  const api = setup()
  show(`/playgroups/${group.id}/statistics`)
  await screen.findByRole('heading', { name: group.name, level: 2 })
  const chooser = await screen.findByRole('link', { name: /Alle Statistiken anzeigen/ })
  api.next(`/api/groups/${group.id}`, () => response({}, 403))
  fireEvent.click(chooser)
  await waitFor(() => expect(window.location.pathname).toBe('/playgroups'))
  expect(await screen.findByText('Du hast keinen Zugriff mehr auf diese Playgroup.')).toBeInTheDocument()
})

test('an ownership outcome that arrives after the group page opened is shown on the next tab switch', async () => {
  const api = setup()
  const notices = `/api/groups/${group.id}/ownership-transfer/notices`
  const declined = { id: uid(72), groupId: group.id, requesterId: owner.id, requesterUsername: owner.username,
    targetUserId: uid(3), targetUsername: 'Saruman', state: 'DECLINED' }
  api.next(notices, () => response([]))
  show(`/playgroups/${group.id}`)
  await screen.findByRole('heading', { name: group.name, level: 2 })
  await waitFor(() => expect(api.fetchMock.mock.calls.filter(([url]) => url === notices)).toHaveLength(1))
  api.next(notices, () => response([declined]))
  api.next(notices, () => response([]))
  api.next(`${notices}/${declined.id}/acknowledge`, () => new Response(null, { status: 204 }), 'POST')
  fireEvent.click(screen.getByRole('tab', { name: 'Members' }))
  expect(await screen.findByText('Saruman hat dein Angebot zur Eigentümerübertragung abgelehnt. Du bleibst Owner.')).toBeInTheDocument()
  await waitFor(() => expect(api.fetchMock.mock.calls.filter(([url, init]) => url === `${notices}/${declined.id}/acknowledge` && init?.method === 'POST')).toHaveLength(1))
})

test('a successful login POST does not expose navigation until rotated CSRF and identity are verified', async () => {
  const api = setup(), csrf = deferred()
  api.state.user = null
  show('/playgroups'); await screen.findByRole('heading', { name: 'Willkommen zurück!' })
  api.next('/api/csrf', () => response({ headerName: 'X-CSRF-TOKEN', token: 'before-login' }))
  api.next('/api/csrf', () => csrf.promise)
  const form = within(screen.getByRole('heading', { name: 'Willkommen zurück!' }).closest('section')!)
  fireEvent.change(form.getByLabelText('E-Mail'), { target: { value: 'owner@example.test' } })
  fireEvent.change(form.getByLabelText('Passwort'), { target: { value: 'correct horse battery' } })
  fireEvent.click(form.getByRole('button', { name: 'Anmelden' }))
  await waitFor(() => expect(api.fetchMock.mock.calls.filter(([url]) => url === '/api/session')).toHaveLength(1))
  // While rotation and identity verification run, the form stays pending without a false error or success.
  expect(screen.getByRole('button', { name: 'Anmeldung läuft …' })).toBeDisabled()
  expect(screen.queryByText('Sitzung konnte nicht überprüft werden.')).not.toBeInTheDocument()
  expect(screen.queryByText('Anmeldung erfolgreich.')).not.toBeInTheDocument()
  hidden()
  expect(api.fetchMock.mock.calls.some(([url]) => url === '/api/groups')).toBe(false)
  await act(async () => csrf.resolve(response({ headerName: 'X-CSRF-TOKEN', token: 'after-login' })))
  await destination('Playgroups')
})


test('a signed-out protected Games deep link resumes the exact route after login and rechecks group access', async () => {
  const api = setup(); api.state.user = null
  const path = `/playgroups/${group.id}/games`
  show(path)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })
  expect(api.fetchMock.mock.calls.some(([url]) => url === `/api/groups/${group.id}`)).toBe(false)
  await signIn()
  expect(await screen.findByRole('tab', { name: 'Games' })).toHaveAttribute('aria-selected', 'true')
  expect(window.location.pathname).toBe(path)
  expect(api.fetchMock.mock.calls.some(([url]) => url === `/api/groups/${group.id}`)).toBe(true)
})

test('confirmed group access loss redirects to collection with the approved message', async () => {
  const api = setup()
  api.next(`/api/groups/${group.id}`, () => response({}, 403))
  show(`/playgroups/${group.id}/members`)
  await screen.findByText('Du hast keinen Zugriff mehr auf diese Playgroup.')
  expect(window.location.pathname).toBe('/playgroups')
  expect(screen.queryByRole('heading', { name: group.name })).not.toBeInTheDocument()
})

test('ambiguous logout gates navigation during recovery and confirms a fresh identity before the landing page', async () => {
  const api = setup(), checking = deferred()
  show('/decks'); await screen.findByText(deck.name)
  api.next('/api/session', () => response({}, 403), 'DELETE')
  api.next('/api/me', () => checking.promise)
  clickAccountLogout()
  hidden()
  await waitFor(() => expect(api.fetchMock.mock.calls.filter(([url]) => url === '/api/me')).toHaveLength(2))
  await act(async () => checking.resolve(response({ id: uid(4), username: 'Fourth' })))
  await destination('Playgroups')
  expect(screen.getByRole('banner')).toHaveTextContent('Fourth')
  expect(screen.getByText(/Die Abmeldung konnte nicht bestätigt werden/)).toBeInTheDocument()
  expect(screen.queryByText('Du wurdest abgemeldet.')).not.toBeInTheDocument()
})

test('failed restoration and uncertain logout recovery never enable protected navigation', async () => {
  const api = setup()
  api.next('/api/me', () => response({}, 503))
  show('/decks'); await screen.findByText('Sitzung konnte nicht überprüft werden.'); hidden()
  fireEvent.click(screen.getByRole('button', { name: 'Erneut prüfen' }))
  await screen.findByText(deck.name)
  api.next('/api/session', () => response({}, 500), 'DELETE')
  api.next('/api/me', () => response({}, 503))
  clickAccountLogout()
  await screen.findByText('Die Abmeldung konnte nicht bestätigt werden. Bitte prüfe deine Sitzung, bevor du fortfährst.'); hidden()
  fireEvent.click(screen.getByRole('button', { name: 'Erneut prüfen' }))
  await destination('Playgroups')
})

test.each([200, 401])('a retired deck list (%s) cannot overwrite the reopened manager or expire its session', async status => {
  const api = setup(), pending = deferred()
  api.next('/api/decks', () => pending.promise)
  show('/decks'); await destination('Decks')
  await screen.findByText('Decks werden geladen…')
  const signal = api.fetchMock.mock.calls.find(([url]) => url === '/api/decks')![1]!.signal!
  await goTo('Playgroups'); await destination('Playgroups')
  expect(signal.aborted).toBe(true)
  api.state.decks = [{ ...deck, name: 'Fresh deck' }]
  await goTo('Decks'); await screen.findByText('Fresh deck')
  await act(async () => pending.resolve(response([deck], status)))
  expect(screen.queryByText(deck.name)).not.toBeInTheDocument()
  expect(screen.queryByText(/session expired/)).not.toBeInTheDocument()
  await destination('Decks')
})

test.each([200, 401])('a retired Playgroups list (%s) cannot overwrite the reopened manager or expire its session', async status => {
  const api = setup(), pending = deferred()
  api.next('/api/groups', () => pending.promise)
  show('/playgroups'); await destination('Playgroups')
  await waitFor(() => expect(api.fetchMock.mock.calls.some(([url]) => url === '/api/groups')).toBe(true))
  const signal = api.fetchMock.mock.calls.find(([url]) => url === '/api/groups')![1]!.signal!
  await goTo('Decks'); await destination('Decks')
  expect(signal.aborted).toBe(true)
  api.state.groups = [{ ...group, name: 'Fresh Playgroup' }]
  await goTo('Playgroups'); await screen.findByRole('button', { name: 'Fresh Playgroup' })
  await act(async () => pending.resolve(response(listEntries(group), status)))
  expect(screen.queryByRole('button', { name: group.name })).not.toBeInTheDocument()
  expect(screen.queryByText(/session expired/)).not.toBeInTheDocument()
  await destination('Playgroups')
})


test('pending logout retires group details and browser Back cannot resurrect them', async () => {
  const api = setup(), pending = deferred()
  show('/decks'); await destination('Decks')
  await goTo('Playgroups')
  fireEvent.click(await screen.findByRole('button', { name: group.name }))
  await screen.findByRole('heading', { name: group.name })
  api.next('/api/session', () => pending.promise, 'DELETE')
  clickAccountLogout()
  hidden()
  await act(async () => window.history.back())
  await waitFor(() => expect(window.location.pathname).toBe('/playgroups'))
  hidden()
  api.state.user = null
  await act(async () => pending.resolve(new Response(null, { status: 204 })))
  await screen.findByText('Du wurdest abgemeldet.')
  api.state.loginUser = { id: uid(4), username: 'Fourth' }
  api.state.groups = [] // The next account has no membership; no old group content may return.
  await signIn()
  await destination('Playgroups')
  expect(screen.queryByRole('region', { name: 'Group details' })).not.toBeInTheDocument()
})

test('a malformed signed-in claim link is unavailable with a safe exit and no claim request', async () => {
  const api = setup(); show('/claim/token')
  expect(await screen.findByRole('heading', { name: 'Einladung nicht verfügbar' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Zur Startseite' })).toHaveAttribute('href', '/playgroups')
  expect(screen.getByRole('heading', { level: 1, name: 'Profilübernahme' })).toBeInTheDocument()
  expect(api.fetchMock.mock.calls.some(([path]) => String(path).startsWith('/api/profile-invitations'))).toBe(false)
})

test('a malformed signed-in invitation link is unavailable without any invitation request', async () => {
  const api = setup(); show('/invite/token')
  expect(await screen.findByRole('heading', { name: 'Einladung nicht verfügbar' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Zu meinen Playgroups' })).toHaveAttribute('href', '/playgroups')
  expect(api.fetchMock.mock.calls.some(([path]) => path.startsWith('/api/invitations') || path === '/api/groups/join')).toBe(false)
})

test.each([200, 401])('late group details %s cannot affect a different selected group', async status => {
  const api = setup(), pending = deferred()
  const other = { ...group, id: uid(11), name: 'Another group', role: 'MEMBER' as const }
  api.next(`/api/groups/${group.id}`, () => pending.promise)
  api.next(`/api/groups/${other.id}`, () => response(other))
  show(`/playgroups/${group.id}`)
  await waitFor(() => expect(api.fetchMock.mock.calls.some(([path]) => path === `/api/groups/${group.id}`)).toBe(true))
  const signal = api.fetchMock.mock.calls.find(([path]) => path === `/api/groups/${group.id}`)![1]!.signal!
  api.state.groups = [other]
  await goTo('Playgroups')
  fireEvent.click(await screen.findByRole('button', { name: other.name }))
  await screen.findByRole('heading', { name: other.name })
  expect(signal.aborted).toBe(true)
  await act(async () => pending.resolve(response(group, status)))
  expect(screen.getByRole('heading', { name: other.name })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: group.name })).not.toBeInTheDocument()
  expect(screen.queryByText(/session expired/)).not.toBeInTheDocument()
})

test.each(['restore', 'login'] as const)('default entry after %s opens the sole group with replacement and list exits remain available', async mode => {
  const api = setup()
  if (mode === 'login') api.state.user = null
  const length = window.history.length
  show('/')
  if (mode === 'login') {
    await screen.findByRole('heading', { name: 'Willkommen zurück!' })
    await signIn()
  }
  await screen.findByRole('heading', { name: group.name })
  expect(window.location.pathname).toBe(`/playgroups/${group.id}`)
  expect(window.history.length).toBe(length)
  expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
  expect(api.fetchMock.mock.calls.filter(([url]) => url === '/api/groups')).toHaveLength(1)
  fireEvent.click(screen.getByRole('link', { name: 'Zurück zu Playgroups' }))
  await screen.findByRole('button', { name: group.name })
  expect(window.location.pathname).toBe('/playgroups')
  fireEvent.click(screen.getByRole('button', { name: group.name }))
  await screen.findByRole('heading', { name: group.name })
  await goTo('Playgroups')
  await screen.findByRole('button', { name: group.name })
  expect(screen.getByRole('button', { name: 'Playgroup erstellen' })).toBeVisible()
})

test('default entry with no memberships keeps the empty list', async () => {
  const api = setup(); api.state.groups = []
  show('/')
  await screen.findByText('Du bist noch keiner Playgroup beigetreten. Erstelle eine eigene Playgroup oder öffne einen Einladungslink.')
  expect(window.location.pathname).toBe('/playgroups')
  expect(api.fetchMock.mock.calls.filter(([url]) => url === '/api/groups')).toHaveLength(1)
})

test('default entry shows only loading, then retains the list error and a successful retry never auto-opens', async () => {
  const api = setup(), pending = deferred()
  api.next('/api/groups', () => pending.promise)
  show('/')
  await screen.findByText('Playgroups werden geladen…')
  expect(screen.queryByRole('heading', { name: 'Meine Playgroups' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Playgroup erstellen' })).not.toBeInTheDocument()
  await act(async () => pending.resolve(response({}, 503)))
  await screen.findByRole('button', { name: 'Playgroups aktualisieren' })
  expect(window.location.pathname).toBe('/playgroups')
  expect(api.fetchMock.mock.calls.filter(([url]) => url === '/api/groups')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Playgroups aktualisieren' }))
  await screen.findByRole('button', { name: group.name })
  expect(window.location.pathname).toBe('/playgroups')
})

test('explicit navigation to the list while default loading cancels automatic opening', async () => {
  const api = setup(), pending = deferred()
  api.next('/api/groups', () => pending.promise)
  show('/')
  await screen.findByText('Playgroups werden geladen…')
  await goTo('Playgroups')
  await waitFor(() => expect(window.location.pathname).toBe('/playgroups'))
  await act(async () => pending.resolve(response(listEntries(group))))
  await screen.findByRole('button', { name: group.name })
  expect(window.location.pathname).toBe('/playgroups')
})

test.each([200, 401])('a default-entry response (%s) retired by logout cannot navigate or affect the next account', async status => {
  const api = setup(), pending = deferred()
  api.next('/api/groups', () => pending.promise)
  show('/')
  await screen.findByText('Playgroups werden geladen…')
  // Loading renders before the request effect; retire an actual in-flight read.
  await waitFor(() => expect(api.fetchMock.mock.calls.some(([url]) => url === '/api/groups')).toBe(true))
  const signal = api.fetchMock.mock.calls.find(([url]) => url === '/api/groups')![1]!.signal!
  clickAccountLogout()
  await screen.findByText('Du wurdest abgemeldet.')
  expect(signal.aborted).toBe(true)
  api.state.loginUser = { id: uid(4), username: 'Fourth' }
  api.state.groups = []
  await signIn()
  await screen.findByText('Du bist noch keiner Playgroup beigetreten. Erstelle eine eigene Playgroup oder öffne einen Einladungslink.')
  await act(async () => pending.resolve(response(listEntries(group), status)))
  expect(window.location.pathname).toBe('/playgroups')
  expect(screen.getByRole('banner')).toHaveTextContent('Fourth')
  expect(screen.queryByRole('heading', { name: group.name })).not.toBeInTheDocument()
})

test('lost access after automatic opening returns to the list without opening the stale sole membership again', async () => {
  const api = setup()
  api.next(`/api/groups/${group.id}`, () => response({}, 403))
  show('/')
  await screen.findByText('Du hast keinen Zugriff mehr auf diese Playgroup.')
  await screen.findByRole('button', { name: group.name })
  expect(window.location.pathname).toBe('/playgroups')
  expect(api.fetchMock.mock.calls.filter(([url]) => url === `/api/groups/${group.id}`)).toHaveLength(1)
})

test.each(['/playgroups', '/dashboard'])('explicit %s remains a list destination after login with one membership', async path => {
  const api = setup(); api.state.user = null
  show(path)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })
  await signIn()
  await screen.findByRole('button', { name: group.name })
  expect(window.location.pathname).toBe('/playgroups')
  expect(api.fetchMock.mock.calls.some(([url]) => url === `/api/groups/${group.id}`)).toBe(false)
})

test('a history change before the router commit wins over a pending default-entry response', async () => {
  const api = setup(), pending = deferred()
  api.next('/api/groups', () => pending.promise)
  show('/')
  await screen.findByText('Playgroups werden geladen…')
  // Model BrowserRouter's window after history changes but before React commits.
  window.history.pushState(null, '', '/playgroups')
  await act(async () => pending.resolve(response(listEntries(group))))
  expect(window.location.pathname).toBe('/playgroups')
  act(() => window.dispatchEvent(new PopStateEvent('popstate')))
  await screen.findByRole('button', { name: group.name })
  expect(window.location.pathname).toBe('/playgroups')
})
