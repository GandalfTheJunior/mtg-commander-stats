import { clickAccountLogout } from '../../test/accountActions'
import { savedCommander } from '../../test/commanderFixtures'
import { stubLanHttpCrypto } from '../../test/lanHttp'
import { StrictMode } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AppRouter as BrowserRouter } from '../../app/AppRouter'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../../app/App'
import type { MagicColor } from './api'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { changeDeck, deck, deckApi, editDeck, menuAction, newDeck, owner, showDeckApp, signInDeck } from '../../test/deckFixtures'
import { deferred, response, uid } from '../../test/gameFixtures'
import { goTo } from '../../test/renderApp'

// Exercise navigation, guards and retirement with the capabilities of LAN HTTP.
beforeEach(stubLanHttpCrypto)

afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, '', '/') })
const field = () => screen.getByRole('textbox', { name: /Deckname/ })
const stay = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Weiter bearbeiten' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}
const discard = async () => { fireEvent.click(await screen.findByRole('button', { name: 'Änderungen verwerfen' })) }
const warning = () => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented }

const names: Record<MagicColor, string> = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün' }
test.each([[], ['R'], ['W', 'U', 'B'], ['W', 'U', 'B', 'R', 'G']].map(colors => ({ colors: colors as MagicColor[] })))('creates using authoritative selected colors $colors and read-only mana symbols', async ({ colors }) => {
  const api = deckApi(); showDeckApp(); await newDeck()
  expect(screen.queryByRole('img', { name: /Farbidentität/ })).not.toBeInTheDocument()
  api.next('/api/scryfall/commanders?q=Karn', () => response([{ ...savedCommander('Karn', colors), thumbnailUrl: null }]))
  await changeDeck('  Internal  spaces  ', 'Karn')
  expect(within(screen.getByRole('region', { name: 'Commander' })).getByRole('img', { name: `Farbidentität: ${colors.map(color => names[color]).join(', ') || 'Farblos'}` })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Deck erstellen' }))
  await screen.findByText(/wurde erstellt\./)
  expect(JSON.parse(api.writes()[0][1]!.body as string)).toEqual({ name: '  Internal  spaces  ', format: 'COMMANDER', commanders: [{ selectionRef: deck.commanders[0].selectionRef }] })
  expect(api.writes()[0][1]!.headers).toMatchObject({ 'Idempotency-Key': expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/) })
  expect(api.fetchMock.mock.calls.find(([path]) => path === '/api/csrf')?.[1]?.signal).toBe(api.writes()[0][1]!.signal)
  expect(warning()).toBe(false)
})
test.each(['', '\u00a0\u0085\u001c', '   '])('DisplayText blank %j shows field feedback after leaving it, keeps Save disabled and sends nothing', async value => {
  const api = deckApi(); showDeckApp('/decks/new'); await screen.findByRole('textbox', { name: /Deckname/ })
  await changeDeck(value, 'Karn')
  // Feedback is not shown on each keystroke, only after leaving the field.
  expect(screen.queryByText('Deckname darf nicht leer sein.')).not.toBeInTheDocument()
  fireEvent.blur(field())
  expect(screen.getByText('Deckname darf nicht leer sein.')).toBeInTheDocument()
  const save = screen.getByRole('button', { name: 'Deck erstellen' })
  expect(save).toBeDisabled()
  fireEvent.submit(save.closest('form')!)
  fireEvent.change(field(), { target: { value: 'Valid' } })
  expect(screen.queryByText('Deckname darf nicht leer sein.')).not.toBeInTheDocument()
  expect(save).toBeEnabled()
  expect(api.writes()).toHaveLength(0)
})
test('a missing Commander keeps Save disabled with an explicit empty selection', async () => {
  const api = deckApi(); showDeckApp('/decks/new'); await screen.findByRole('textbox', { name: /Deckname/ })
  await changeDeck('No commander')
  expect(screen.getByText('Kein Commander ausgewählt')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Deck erstellen' })).toBeDisabled()
  expect(api.writes()).toHaveLength(0)
})
test('zero width space and BOM are meaningful DisplayText and pass through unchanged', async () => {
  const api = deckApi(); showDeckApp('/decks/new'); await screen.findByRole('textbox', { name: /Deckname/ })
  await changeDeck('\u200b', 'Karn')
  fireEvent.click(screen.getByRole('button', { name: 'Deck erstellen' }))
  await waitFor(() => expect(api.writes()).toHaveLength(1))
  expect(JSON.parse(api.writes()[0][1]!.body as string)).toMatchObject({ name: '\u200b', commanders: [{ selectionRef: deck.commanders[0].selectionRef }] })
})
test.each(['/decks'] as const)('save/cancel/discard use trusted calling overview %s', async origin => {
  const api = deckApi(); showDeckApp(origin)
  await screen.findByRole('heading', { name: 'Meine Decks' })
  // The overview heading can render before its list effect starts. Establish
  // the initial read before asserting that entering create adds no list GET.
  await waitFor(() => expect(api.fetchMock.mock.calls.filter(([path]) => path === '/api/decks')).toHaveLength(1))
  const overviewLists = api.fetchMock.mock.calls.filter(([path]) => path === '/api/decks').length
  await newDeck()
  expect(api.fetchMock.mock.calls.filter(([path]) => path === '/api/decks')).toHaveLength(overviewLists)
  await changeDeck('New', 'Karn')
  fireEvent.click(screen.getByRole('button', { name: 'Deck erstellen' }))
  await screen.findByText('New wurde erstellt.')
  expect(window.location.pathname).toBe(origin)
  await screen.findByRole('heading', { name: 'Meine Decks' })
  await newDeck()
  fireEvent.click(screen.getByRole('button', { name: 'Zurück' }))
  await screen.findByRole('heading', { name: 'Meine Decks' })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await newDeck(); await changeDeck('Discard', 'Karn')
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  await stay(); expect(field()).toHaveValue('Discard')
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' })); await discard()
  await waitFor(() => expect(window.location.pathname).toBe(origin))
  expect(api.writes()).toHaveLength(1)
  await act(async () => {
    await new Promise<void>(resolve => {
      window.addEventListener('popstate', () => resolve(), { once: true })
      window.history.back()
    })
  })
  expect(screen.queryByRole('textbox', { name: /Deckname/ })).not.toBeInTheDocument()
})
test.each(['/decks/new', `/decks/${deck.id}/edit`])('direct authenticated route %s waits for identity and verifies an existing target; untrusted origin falls back', async path => {
  const api = deckApi(), checking = deferred(); api.next('/api/me', () => checking.promise)
  showDeckApp(path, { editorToken: 'forged', from: '/playgroups' })
  expect(screen.queryByRole('textbox', { name: /Deckname/ })).not.toBeInTheDocument()
  expect(api.fetchMock).toHaveBeenCalledTimes(1)
  await act(async () => checking.resolve(response(owner)))
  const nameInput = await screen.findByRole('textbox', { name: /Deckname/ })
  expect(nameInput.closest('[data-parchment-sheet]')).toBeInTheDocument()
  expect(document.querySelector('[data-stone-backdrop]')).toBeInTheDocument()
  const form = nameInput.closest('form')!
  const save = within(form).getByRole('button', { name: path.endsWith('/new') ? 'Deck erstellen' : 'Änderungen speichern' })
  const cancel = within(form).getByRole('button', { name: 'Abbrechen' })
  expect(save).toHaveAttribute('type', 'submit')
  expect(save.querySelector('.wax-caption')).toHaveTextContent(save.getAttribute('aria-label')!)
  expect(cancel).toHaveAttribute('type', 'button')
  expect(cancel.querySelector('.wax-caption')).toHaveTextContent('Abbrechen')
  expect(api.fetchMock.mock.calls.filter(([url]) => url === '/api/decks')).toHaveLength(path.endsWith('/new') ? 0 : 1)
  expect(screen.getByRole('heading', { name: path.endsWith('/new') ? 'Deck erstellen' : 'Deck bearbeiten' })).toHaveFocus()
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  await screen.findByRole('heading', { name: 'Meine Decks' })
  // The collection keeps the wall too (#503): exactly one, without a second copy left over from the editor.
  expect(document.querySelectorAll('[data-stone-backdrop]')).toHaveLength(1)
  expect(api.writes()).toHaveLength(0)
})
test.each(['/decks/new', `/decks/${deck.id}/edit`])('signed out route %s resumes only after login with fresh empty draft/origin', async path => {
  const api = deckApi(); api.state.user = null; showDeckApp(path)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })
  expect(window.location.pathname).toBe(path)
  await signInDeck(); await screen.findByRole('textbox', { name: /Deckname/ })
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  await screen.findByRole('heading', { name: 'Meine Decks' })
})
test.each(['malformed', uid(999)])('invalid/missing/foreign ID %s is unavailable without unsafe requests or fields', async id => {
  const api = deckApi(); showDeckApp(`/decks/${id}/edit`)
  const error = await screen.findByText(/Dieses Deck ist nicht verfügbar/)
  expect(error.closest('[data-parchment-sheet]')).toBeInTheDocument()
  expect(document.querySelector('[data-stone-backdrop]')).toBeInTheDocument()
  expect(screen.queryByRole('textbox', { name: /Deckname/ })).not.toBeInTheDocument()
  expect(api.writes()).toHaveLength(0)
  expect(screen.getByRole('link', { name: 'Zur Deckübersicht' })).toHaveAttribute('href', '/decks')
})
test('reload retains stable deck URL but never the previous collection origin/draft', async () => {
  deckApi(); const view = showDeckApp('/decks')
  await editDeck(); await screen.findByRole('textbox', { name: /Deckname/ })
  await changeDeck('Not persisted')
  const state = window.history.state.usr, path = window.location.pathname
  view.unmount(); showDeckApp(path, state); await screen.findByRole('textbox', { name: /Deckname/ })
  expect(field()).toHaveValue(deck.name)
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  await screen.findByRole('heading', { name: 'Meine Decks' })
})
test('a no-op draft is clean, dirty exits stay with intact input/focus, and beforeunload is scoped', async () => {
  deckApi(); showDeckApp(); await editDeck(); expect(warning()).toBe(false)
  await changeDeck('Changed'); expect(warning()).toBe(true)
  await changeDeck(deck.name); expect(warning()).toBe(false)
  await changeDeck('Changed'); field().focus()
  await goTo('Playgroups'); await stay()
  expect(field()).toHaveValue('Changed')
  await waitFor(() => expect(field()).toHaveFocus())
  await goTo('Playgroups'); await discard()
  await screen.findByRole('heading', { name: 'Meine Playgroups', level: 2 })
  expect(warning()).toBe(false)
})
test('actual BrowserRouter Back/Forward preserves dirty editor, stay restores URL, discard replays intended traversal', async () => {
  deckApi(); showDeckApp('/playgroups'); await goTo('Decks'); await editDeck(); await changeDeck('Draft')
  const editorPath = window.location.pathname
  await act(async () => window.history.back())
  await screen.findByRole('dialog')
  await waitFor(() => expect(window.location.pathname).toBe(editorPath))
  await stay(); expect(field()).toHaveValue('Draft')
  await act(async () => window.history.back()); await screen.findByRole('dialog')
  await waitFor(() => expect(window.location.pathname).toBe(editorPath))
  await discard(); await screen.findByRole('heading', { name: 'Meine Decks' })
  await act(async () => window.history.forward()); await screen.findByRole('textbox', { name: /Deckname/ })
  expect(field()).toHaveValue(deck.name)
  // Leave clean via Back, re-enter create and traverse Forward from a dirty editor.
  await act(async () => window.history.back()); await screen.findByRole('heading', { name: 'Meine Decks' })
})
test.each(['network', 'status', 'malformed'] as const)('ambiguous %s write cannot succeed or retry until explicit server recheck', async outcome => {
  const api = deckApi(); showDeckApp(); await editDeck(); await changeDeck('Ambiguous')
  api.next(`/api/decks/${deck.id}`, () => {
    if (outcome === 'network') throw new Error('offline')
    return response(outcome === 'malformed' ? {} : deck, outcome === 'status' ? 202 : 200)
  }, 'PUT')
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }))
  await screen.findByText('Speicherstatus unklar')
  expect(screen.getByRole('button', { name: 'Speichern erst nach Statusprüfung' })).toBeDisabled()
  expect(api.writes()).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Stand prüfen' }))
  // The authoritative list does not contain the attempted name, so nothing was saved.
  await screen.findByText('Nicht gespeichert')
  expect(field()).toHaveValue('Ambiguous')
  expect(api.writes()).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }))
  await screen.findByText('Ambiguous wurde gespeichert.')
  expect(api.writes()).toHaveLength(2)
})
test.each(['csrf', 'write'])('logout retires a pending %s immediately without dirty prompt; old 401 cannot expire same-UUID re-login', async source => {
  const api = deckApi(), pending = deferred(); showDeckApp(); await editDeck(); await changeDeck('Old')
  api.next(source === 'csrf' ? '/api/csrf' : `/api/decks/${deck.id}`, () => pending.promise, source === 'csrf' ? 'GET' : 'PUT')
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }))
  await waitFor(() => expect(api.fetchMock.mock.calls.some(([path]) => path === '/api/csrf')).toBe(true))
  clickAccountLogout()
  expect(screen.queryByRole('textbox', { name: /Deckname/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await screen.findByText('Du wurdest abgemeldet.'); await signInDeck()
  await act(async () => pending.resolve(response({}, 401)))
  expect(screen.getByRole('banner')).toHaveTextContent(owner.username)
  expect(screen.queryByText(/session expired/)).not.toBeInTheDocument()
  if (source === 'csrf') expect(api.writes().filter(([path]) => path === `/api/decks/${deck.id}`)).toHaveLength(0)
})
test.each([false, true])('archive current vs retired 401 expires only the active view (retired=%s)', async retired => {
  const api = deckApi([{ ...deck, everUsed: true }]), pending = deferred(); showDeckApp(); await editDeck()
  api.next(`/api/decks/${deck.id}/archive`, () => pending.promise, 'POST')
  await menuAction('Archivieren'); fireEvent.click(screen.getByRole('button', { name: 'Deck archivieren' }))
  await waitFor(() => expect(api.writes()).toHaveLength(1))
  if (retired) { clickAccountLogout(); await screen.findByText('Du wurdest abgemeldet.'); await signInDeck() }
  await act(async () => pending.resolve(response({}, 401)))
  if (retired) expect(screen.queryByText(/session expired/)).not.toBeInTheDocument()
  else await screen.findByText('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.')
})
test('StrictMode editor uses fresh confirmed fields without resetting user input on rerender', async () => {
  deckApi(); window.history.replaceState(null, '', `/decks/${deck.id}/edit`)
  render(<StrictMode><AppThemeProvider><BrowserRouter><App /></BrowserRouter></AppThemeProvider></StrictMode>)
  await screen.findByRole('textbox', { name: /Deckname/ }); await changeDeck('Keep draft')
  await menuAction('Löschen'); fireEvent.click(screen.getByRole('button', { name: 'Abbrechen', hidden: false }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(field()).toHaveValue('Keep draft')
})

test('dirty Forward traversal prompts and retains fields on stay, then discards to the intended page', async () => {
  deckApi(); showDeckApp('/decks/new'); await screen.findByRole('textbox', { name: /Deckname/ })
  await goTo('Decks'); await screen.findByRole('heading', { name: 'Meine Decks' })
  await act(async () => window.history.back()); await screen.findByRole('textbox', { name: /Deckname/ })
  await changeDeck('Forward draft', 'Karn')
  await act(async () => window.history.forward()); await screen.findByRole('dialog')
  await waitFor(() => expect(window.location.pathname).toBe('/decks/new'))
  await stay(); expect(field()).toHaveValue('Forward draft')
  await act(async () => window.history.forward()); await screen.findByRole('dialog')
  await waitFor(() => expect(window.location.pathname).toBe('/decks/new'))
  await discard(); await screen.findByRole('heading', { name: 'Meine Decks' })
})
test('native links leaving the editor prompt, same-page skip links do not, logout bypasses the prompt', async () => {
  deckApi(); showDeckApp('/decks/new'); await screen.findByRole('textbox', { name: /Deckname/ })
  await changeDeck('Native link draft', 'Karn')
  const link = document.createElement('a')
  link.href = '/playgroups'; link.textContent = 'Native exit'; document.body.append(link)
  fireEvent.click(link); await stay()
  expect(field()).toHaveValue('Native link draft')
  fireEvent.click(screen.getByRole('link', { name: 'Skip to content' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  fireEvent.click(link); await screen.findByRole('dialog')
  clickAccountLogout()
  await screen.findByText('Du wurdest abgemeldet.')
  expect(warning()).toBe(false)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  link.remove()
})
test('double submit during CSRF preparation sends a single create and keeps all controls restricted', async () => {
  const api = deckApi(), pending = deferred(); showDeckApp('/decks/new'); await screen.findByRole('textbox', { name: /Deckname/ })
  await changeDeck('Once', 'Karn'); api.next('/api/csrf', () => pending.promise)
  const submit = screen.getByRole('button', { name: 'Deck erstellen' })
  fireEvent.click(submit); fireEvent.click(submit)
  expect(field()).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Commander ändern' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Zurück' })).toBeDisabled()
  expect(api.writes()).toHaveLength(0)
  await act(async () => pending.resolve(response({ headerName: 'X-CSRF-TOKEN', token: 'once' })))
  await screen.findByRole('heading', { name: 'Meine Decks' })
  expect(api.writes()).toHaveLength(1)
})

test('duplicate display names still select the exact owned UUID', async () => {
  const second = { ...deck, id: uid(104), commanders: [savedCommander('Second commander')] }
  deckApi([deck, second]); showDeckApp(`/decks/${second.id}/edit`)
  await screen.findByRole('textbox', { name: /Deckname/ })
  expect(screen.getByRole('region', { name: 'Commander' })).toHaveTextContent('Second commander')
  expect(screen.queryByRole('combobox', { name: /Commander/ })).not.toBeInTheDocument()
})
test('a rejected 400 preserves input with attached feedback and no success, allowing an explicit correction', async () => {
  const api = deckApi(); showDeckApp('/decks/new'); await screen.findByRole('textbox', { name: /Deckname/ })
  await changeDeck('Rejected', 'Karn')
  api.next('/api/decks', () => response({ detail: 'Deck details are invalid.' }, 400), 'POST')
  fireEvent.click(screen.getByRole('button', { name: 'Deck erstellen' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Deck details are invalid.')
  expect(screen.getByRole('alert')).toHaveFocus()
  expect(field()).toHaveValue('Rejected')
  expect(window.location.pathname).toBe('/decks/new')
  expect(api.writes()).toHaveLength(1)
})
test('ambiguous create checks with the same Idempotency-Key and never duplicates a committed deck', async () => {
  const api = deckApi(); showDeckApp('/decks/new'); await screen.findByRole('textbox', { name: /Deckname/ })
  await changeDeck('Maybe saved', 'Karn')
  const committed = { ...deck, id: uid(102), name: 'Maybe saved' }
  api.next('/api/decks', () => { api.state.decks.push(committed); throw new Error('Connection lost after commit') }, 'POST')
  fireEvent.click(screen.getByRole('button', { name: 'Deck erstellen' }))
  await screen.findByText('Speicherstatus unklar')
  expect(screen.getByRole('button', { name: 'Speichern erst nach Statusprüfung' })).toBeDisabled()
  expect(field()).toHaveValue('Maybe saved')
  // The backend replays a keyed repeat with 200 and the already committed deck.
  api.next('/api/decks', () => response(committed, 200), 'POST')
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Stand prüfen' }))
  await screen.findByText('Maybe saved wurde erstellt.')
  const [first, second] = api.writes()
  expect(api.writes()).toHaveLength(2)
  expect((second[1]!.headers as Record<string, string>)['Idempotency-Key']).toBe((first[1]!.headers as Record<string, string>)['Idempotency-Key'])
  expect(second[1]!.body).toBe(first[1]!.body)
  await screen.findByRole('heading', { name: 'Meine Decks' })
  expect(await screen.findAllByRole('button', { name: 'Maybe saved bearbeiten' })).toHaveLength(1)
})
test('a confirmed 503 create failure keeps the draft and offers Retry with a fresh key', async () => {
  const api = deckApi(); showDeckApp('/decks/new'); await screen.findByRole('textbox', { name: /Deckname/ })
  await changeDeck('Moon', 'Karn')
  api.next('/api/decks', () => response({ detail: 'SCRYFALL_UNAVAILABLE' }, 503), 'POST')
  fireEvent.click(screen.getByRole('button', { name: 'Deck erstellen' }))
  await screen.findByText('Speichern fehlgeschlagen')
  expect(screen.getByRole('alert')).toHaveTextContent('Scryfall is currently imprisoned in the moon… Please try again later.')
  expect(screen.getByText('Dein Entwurf und die Artworks bleiben erhalten.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
  await screen.findByText('Moon wurde erstellt.')
  const keys = api.writes().map(([, init]) => (init!.headers as Record<string, string>)['Idempotency-Key'])
  expect(keys).toHaveLength(2)
  expect(keys[0]).not.toBe(keys[1])
})

test.each(['network', 500, 403, 401] as const)('direct create needs no deck list and can save even when the next list GET will fail (%s)', async failure => {
  const api = deckApi(), pending = deferred()
  api.next('/api/decks', () => {
    if (failure === 'network') throw new Error('Deck list offline')
    return response({}, failure)
  })
  showDeckApp('/decks/new')
  await screen.findByRole('textbox', { name: /Deckname/ })
  const listRequests = () => api.fetchMock.mock.calls.filter(([path, init]) => path === '/api/decks' && !init?.method)
  expect(listRequests()).toHaveLength(0)
  expect(api.fetchMock.mock.calls.map(([path]) => path)).toEqual(['/api/me'])
  expect(field()).toHaveValue('')
  await changeDeck('Created independently', 'Karn')
  api.next('/api/decks', () => pending.promise, 'POST')
  fireEvent.click(screen.getByRole('button', { name: 'Deck erstellen' }))
  await waitFor(() => expect(api.writes()).toHaveLength(1))
  expect(listRequests()).toHaveLength(0)
  expect(JSON.parse(api.writes()[0][1]!.body as string)).toEqual({ name: 'Created independently', format: 'COMMANDER', commanders: [{ selectionRef: deck.commanders[0].selectionRef }] })
  expect(window.location.pathname).toBe('/decks/new')
  expect(screen.queryByText('Created independently wurde erstellt.')).not.toBeInTheDocument()
  await act(async () => pending.resolve(response({ ...deck, name: 'Created independently' }, 201)))
  // Only the fresh return overview now attempts the failing GET; create itself succeeded.
  await waitFor(() => expect(listRequests()).toHaveLength(1))
  if (failure === 401) await screen.findByText('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.')
  else {
    expect(await screen.findByText('Created independently wurde erstellt.')).toBeInTheDocument()
    expect(await screen.findByText('Deine Decks konnten nicht geladen werden.')).toBeInTheDocument()
  }
  expect(window.location.pathname).toBe('/decks')
  expect(api.writes()).toHaveLength(1)
})
test.each(['network', 'malformed', 500, 403, 404, 401] as const)('edit still requires a valid fresh owned list and fails safely on %s', async failure => {
  const api = deckApi()
  api.next('/api/decks', () => {
    if (failure === 'network') throw new Error('offline')
    return failure === 'malformed' ? response([{ ...deck, everUsed: undefined }]) : response({}, failure)
  })
  showDeckApp(`/decks/${deck.id}/edit`)
  if (failure === 401) await screen.findByText('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.')
  else await screen.findByText(/Dieses Deck ist nicht verfügbar/)
  expect(screen.queryByRole('textbox', { name: /Deckname/ })).not.toBeInTheDocument()
  expect(screen.queryByDisplayValue(deck.commanders[0].name)).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Deckaktionen' })).not.toBeInTheDocument()
  expect(api.fetchMock.mock.calls.filter(([path]) => path === '/api/decks')).toHaveLength(1)
  expect(api.fetchMock.mock.calls.some(([path]) => path === '/api/csrf')).toBe(false)
  expect(api.writes()).toHaveLength(0)
})
test('reloading create resets draft and trusted collection return without loading a deck list', async () => {
  const api = deckApi(); const view = showDeckApp('/decks'); await newDeck()
  const listRequests = () => api.fetchMock.mock.calls.filter(([path, init]) => path === '/api/decks' && !init?.method)
  expect(listRequests()).toHaveLength(1) // Initial collection read only.
  await changeDeck('Unpersisted create', 'Karn')
  const state = window.history.state.usr
  view.unmount(); showDeckApp('/decks/new', state)
  await screen.findByRole('textbox', { name: /Deckname/ })
  expect(field()).toHaveValue('')
  expect(listRequests()).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  await screen.findByRole('heading', { name: 'Meine Decks' })
  expect(window.location.pathname).toBe('/decks')
  expect(listRequests()).toHaveLength(2)
})

test('an unchanged edit form offers no save from its first focus, and reverting a change disables it again', async () => {
  const api = deckApi()
  let disabledOnEntry: boolean | undefined
  const inspect = (event: FocusEvent) => {
    if (!(event.target instanceof HTMLElement) || event.target.id !== 'deck-editor-heading') return
    document.removeEventListener('focusin', inspect)
    disabledOnEntry = (screen.getByRole('button', { name: 'Änderungen speichern' }) as HTMLButtonElement).disabled
  }
  document.addEventListener('focusin', inspect)
  try {
    showDeckApp(`/decks/${deck.id}/edit`)
    await screen.findByRole('textbox', { name: /Deckname/ })
    expect(disabledOnEntry).toBe(true)
    await changeDeck('Changed')
    expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeEnabled()
    await changeDeck(deck.name)
    expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeDisabled()
    expect(api.writes()).toHaveLength(0)
  } finally {
    document.removeEventListener('focusin', inspect)
  }
})

test.each(['/decks'] as const)('LAN HTTP creates and edits from %s with functional saves and trusted return', async origin => {
  const api = deckApi(); showDeckApp(origin)
  await newDeck()
  expect(window.location.pathname).toBe('/decks/new')
  await changeDeck('LAN deck', 'Karn')
  fireEvent.click(screen.getByRole('button', { name: 'Deck erstellen' }))
  await screen.findByText('LAN deck wurde erstellt.')
  expect(window.location.pathname).toBe(origin)
  await screen.findByRole('heading', { name: 'Meine Decks' }, { timeout: 5000 })
  await editDeck()
  expect(await screen.findByRole('textbox', { name: /Deckname/ })).toHaveValue(deck.name)
  expect(window.location.pathname).toBe(`/decks/${deck.id}/edit`)
  await changeDeck('LAN edit')
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }))
  await screen.findByText('LAN edit wurde gespeichert.')
  expect(window.location.pathname).toBe(origin)
  expect(api.writes().map(([, init]) => init?.method)).toEqual(['POST', 'PUT'])
})

test('deck editor dialogs offer exactly the two approved actions without a logout button', async () => {
  deckApi([{ ...deck, everUsed: true }]); showDeckApp(); await editDeck(); await changeDeck('Unsaved')
  const buttons = (dialog: HTMLElement) => within(dialog).getAllByRole('button').map(button => button.textContent)
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  // #462: the main action is the seal, followed by the ink button below it.
  expect(buttons(await screen.findByRole('dialog', { name: 'Änderungen verwerfen?' }))).toEqual(['Änderungen verwerfen', 'Weiter bearbeiten'])
  await stay()
  expect(buttons(await menuAction('Archivieren'))).toEqual(['Deck archivieren', 'Abbrechen'])
})
