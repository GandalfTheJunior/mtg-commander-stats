import { savedCommander } from '../../test/commanderFixtures'
import { openNewDeck } from '../../test/editorEntry'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../app/App'
import { renderApp as render, goTo } from '../../test/renderApp'
import type { CurrentUser } from './api'
import { listEntries } from '../../test/groupListFixtures'

const user = { id: 'f058bf9c-c4ce-4b88-a252-aa176a5ef539', username: 'Gandalf' }
const deck = { everUsed: false, archived: false, id: 'deck-id', name: 'Private deck', commanders: [savedCommander('Atraxa')], colorIdentity: [] }
const group = { id: '11111111-1111-4111-8111-111111111111', name: 'Private group', role: 'OWNER' }
const code = 'abcdefghijklmnopqrstuv'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function deferred() {
  let resolve!: (response: Response) => void
  let reject!: (error: Error) => void
  const promise = new Promise<Response>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

function setup() {
  const server = {
    identity: user as CurrentUser | null,
    async me(): Promise<Response> { return json(server.identity ?? {}, server.identity ? 200 : 401) },
    async logout(): Promise<Response> { server.identity = null; return new Response(null, { status: 204 }) },
    async csrf(): Promise<Response> { return json({ headerName: 'X-CSRF-TOKEN', token: 'logout-token' }) },
    async decks(): Promise<Response> { return json([deck]) },
    async createDeck(): Promise<Response> { return json(deck, 201) },
    async groups(): Promise<Response> { return json(listEntries(group)) },
    async createGroup(): Promise<Response> { return json(group, 201) },
    async code(): Promise<Response> { return json({ code }) },
  }
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    if (path.startsWith('/api/scryfall/commanders?')) return Promise.resolve(json([{ ...savedCommander('Atraxa'), thumbnailUrl: null }]))
    if (path === '/api/me') return server.me()
    if (path === '/api/csrf') return server.csrf()
    if (path === '/api/session' && init?.method === 'DELETE') return server.logout()
    if (path === '/api/session') { server.identity = user; return Promise.resolve(json(user)) }
    if (path === '/api/decks') return init?.method ? server.createDeck() : server.decks()
    if (path === '/api/groups') return init?.method ? server.createGroup() : server.groups()
    if (path === `/api/groups/${group.id}`) return Promise.resolve(json({ ...group, members: [] }))
    if (path.endsWith('/statistics')) return Promise.resolve(json({ players: [], decks: [] }))
    if (path.endsWith('/games')) return Promise.resolve(json([]))
    if (path.endsWith('/join-code')) return server.code()
    throw new Error(`Unexpected request: ${path}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  return { server, fetchMock }
}

async function openGroup() {
  await goTo('Playgroups')
  fireEvent.click(await screen.findByRole('button', { name: 'Private group' }))
  await screen.findByRole('heading', { name: 'Private group' })
}
function clickLogout() {
  fireEvent.click(within(screen.getByRole('banner', { hidden: true })).getByRole('button', { hidden: true }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Abmelden' }))
}
async function signIn() {
  const form = within(screen.getByRole('heading', { name: 'Willkommen zurück!' }).closest('section')!)
  fireEvent.change(form.getByLabelText('E-Mail'), { target: { value: 'gandalf@example.com' } })
  fireEvent.change(form.getByLabelText('Passwort'), { target: { value: 'correct horse battery' } })
  fireEvent.click(form.getByRole('button', { name: 'Anmelden' }))
  await screen.findByText('Anmeldung erfolgreich.')
}

function expectProtectedDataHidden() {
  expect(screen.queryByRole('heading', { name: 'Meine Decks' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Meine Playgroups', level: 2 })).not.toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Group details' })).not.toBeInTheDocument()
  expect(screen.queryByDisplayValue(code)).not.toBeInTheDocument()
}

afterEach(() => { vi.unstubAllGlobals() })

test('logout uses CSRF and waits for 204, clears protected data and restores signed-out UI on reload', async () => {
  const { server, fetchMock } = setup()
  const pending = deferred()
  server.logout = () => pending.promise
  const view = render(<App />)
  await screen.findByText(deck.name)
  await openGroup()
  expect(screen.queryByRole('heading', { name: 'Willkommen zurück!' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Konto erstellen' })).not.toBeInTheDocument()
  clickLogout()
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/session', {
    credentials: 'same-origin', method: 'DELETE', headers: { 'X-CSRF-TOKEN': 'logout-token' },
  }))
  expectProtectedDataHidden()
  expect(screen.getByText('Abmeldung läuft …')).toBeInTheDocument()
  expect(screen.queryByText('Du wurdest abgemeldet.')).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Willkommen zurück!' })).not.toBeInTheDocument()
  server.identity = null
  await act(async () => { pending.resolve(new Response(null, { status: 204 })) })
  await screen.findByText('Du wurdest abgemeldet.')
  expect(screen.getByRole('heading', { name: 'Willkommen zurück!' })).toBeInTheDocument()
  // #277: the signed-out entry shows only sign-in; registration is one switch away.
  expect(screen.queryByRole('heading', { name: 'Konto erstellen' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Noch kein Konto? Registrieren' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: user.username })).not.toBeInTheDocument()
  view.unmount()
  render(<App />)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })
  expectProtectedDataHidden()
})

test.each(['403', '500', '200', 'network', 'csrf'])('failed or ambiguous logout (%s) rechecks a valid session and permits retry', async (failure) => {
  const { server, fetchMock } = setup()
  const view = render(<App />)
  await openGroup()
  server.logout = async () => {
    if (failure === 'network') throw new Error('Network disconnected')
    return json({}, failure === 'csrf' ? 403 : Number(failure))
  }
  if (failure === 'csrf') server.csrf = async () => json({}, 403)
  clickLogout()
  await screen.findByText('Die Abmeldung konnte nicht bestätigt werden. Du bist weiterhin angemeldet. Bitte versuche es erneut.')
  expect(screen.getByText(user.username)).toBeInTheDocument()
  await goTo('Decks')
  expect(await screen.findByText(deck.name)).toBeInTheDocument()
  expect(screen.queryByText('Du wurdest abgemeldet.')).not.toBeInTheDocument()
  expect(screen.queryByDisplayValue(code)).not.toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Group details' })).not.toBeInTheDocument()
  if (failure === 'csrf') expect(fetchMock.mock.calls.some(([path, init]) => path === '/api/session' && init?.method === 'DELETE')).toBe(false)
  view.unmount()
  render(<App />)
  await screen.findByRole('button', { name: user.username })
  server.csrf = async () => json({ headerName: 'X-CSRF-TOKEN', token: 'retry-token' })
  server.logout = async () => { server.identity = null; return new Response(null, { status: 204 }) }
  clickLogout()
  await screen.findByText('Du wurdest abgemeldet.')
  expectProtectedDataHidden()
})

test.each(['401', 'network'])('ambiguous logout (%s) with a lost server session clears data without claiming success', async (failure) => {
  const { server } = setup()
  const view = render(<App />)
  await openGroup()
  server.logout = async () => {
    server.identity = null
    if (failure === 'network') throw new Error('Response lost after server logout')
    return json({}, 401)
  }
  clickLogout()
  await screen.findByText('Die Abmeldung konnte nicht bestätigt werden. Deine Sitzung ist nicht mehr aktiv.')
  expect(screen.queryByText('Du wurdest abgemeldet.')).not.toBeInTheDocument()
  expectProtectedDataHidden()
  view.unmount()
  render(<App />)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })
  expectProtectedDataHidden()
})

test('failed session recheck hides protected data and can recover through an explicit check', async () => {
  const { server } = setup()
  render(<App />)
  await openGroup()
  server.logout = async () => { throw new Error('Network unavailable') }
  server.me = async () => { throw new Error('Still unavailable') }
  clickLogout()
  await screen.findByText('Die Abmeldung konnte nicht bestätigt werden. Bitte prüfe deine Sitzung, bevor du fortfährst.')
  expect(screen.getByText('Sitzung konnte nicht überprüft werden.')).toBeInTheDocument()
  expectProtectedDataHidden()
  server.me = async () => json(user)
  fireEvent.click(screen.getByRole('button', { name: 'Erneut prüfen' }))
  await screen.findByRole('button', { name: user.username })
  await goTo('Decks')
  expect(await screen.findByText(deck.name)).toBeInTheDocument()
  expect(screen.queryByDisplayValue(code)).not.toBeInTheDocument()
})

for (const logoutFails of [false, true]) {
  for (const resource of ['deck list', 'deck mutation', 'group list', 'group mutation']) {
    test.each(['success', '401', '500', 'network'])(`late ${resource} %s cannot affect the session after ${logoutFails ? "failed" : "successful"} logout`, async (outcome) => {
      const { server } = setup()
      const pending = deferred()
      const oldRequest = vi.fn(() => pending.promise)
      if (resource === 'deck list') server.decks = oldRequest
      if (resource === 'group list') server.groups = oldRequest
      if (resource === 'deck mutation') server.createDeck = oldRequest
      if (resource === 'group mutation') server.createGroup = oldRequest
      render(<App />, resource.startsWith('deck') ? '/decks' : '/playgroups')
      await screen.findByRole('button', { name: user.username })
      if (resource === 'deck mutation') {
        await screen.findByText(deck.name)
        fireEvent.change(await openNewDeck(), { target: { value: deck.name } })
        fireEvent.change(screen.getByRole('combobox', { name: /Commander/ }), { target: { value: deck.commanders[0].name } })
        fireEvent.focus(screen.getByRole('combobox', { name: /Commander/ }))
        fireEvent.click(await screen.findByRole('option', { name: 'Atraxa' }))
        fireEvent.click(screen.getByRole('button', { name: 'Deck erstellen' }))
      }
      if (resource === 'group mutation') {
        await screen.findByRole('button', { name: 'Playgroup erstellen' })
        fireEvent.click(screen.getByRole('button', { name: 'Playgroup erstellen' }))
        fireEvent.change(screen.getByLabelText(/Name der Playgroup/), { target: { value: group.name } })
        fireEvent.click(screen.getByRole('button', { name: 'Erstellen' }))
      }
      await waitFor(() => expect(oldRequest).toHaveBeenCalledTimes(1))
      server.decks = async () => json([])
      server.groups = async () => json([])
      if (logoutFails) server.logout = async () => json({}, 403)
      clickLogout()
      if (logoutFails) {
        await screen.findByText('Die Abmeldung konnte nicht bestätigt werden. Du bist weiterhin angemeldet. Bitte versuche es erneut.')
      } else {
        await screen.findByText('Du wurdest abgemeldet.')
        expectProtectedDataHidden()
        await signIn()
      }
      await goTo('Decks')
      await screen.findByText(/Noch keine Decks vorhanden/)
      await goTo('Playgroups')
      await screen.findByText('Du bist noch keiner Playgroup beigetreten. Erstelle eine eigene Playgroup oder öffne einen Einladungslink.')
      await act(async () => {
        if (outcome === 'network') pending.reject(new Error('Stale network failure'))
        else if (outcome !== 'success') pending.resolve(json({ detail: 'Stale failure' }, Number(outcome)))
        else if (resource.startsWith('deck')) pending.resolve(json(resource.endsWith('list') ? [deck] : deck, 200))
        else pending.resolve(json(resource.endsWith('list') ? [group] : group, resource.endsWith('mutation') ? 201 : 200))
      })
      expect(screen.getByText(user.username)).toBeInTheDocument()
      await goTo('Decks')
      expect(await screen.findByRole('button', { name: 'Deck erstellen' })).toBeEnabled()
      await goTo('Playgroups')
      await screen.findByRole('button', { name: 'Playgroup erstellen' })
      expect(screen.getByRole('button', { name: 'Playgroup erstellen' })).toBeEnabled()
      expect(screen.queryByText(deck.name)).not.toBeInTheDocument()
      expect(screen.queryByText(/Private group/)).not.toBeInTheDocument()
      expect(screen.queryByDisplayValue(code)).not.toBeInTheDocument()
      expect(screen.queryByText(/Stale failure|Stale network failure|session expired/)).not.toBeInTheDocument()
    })
  }
}
