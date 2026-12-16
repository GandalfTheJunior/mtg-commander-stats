import { savedCommander } from '../test/commanderFixtures'
import { openNewDeck, openExistingDeck, openDeckAction } from '../test/editorEntry'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import App from './App'
import { renderApp as render, goTo } from '../test/renderApp'
import { listEntries } from '../test/groupListFixtures'

const user = { id: 'f058bf9c-c4ce-4b88-a252-aa176a5ef539', username: 'Gandalf' }
const password = 'correct horse battery'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// #277: registration replaces the default sign-in form after an explicit switch.
function registrationForm() {
  const toggle = screen.queryByRole('button', { name: 'Noch kein Konto? Registrieren' })
  if (toggle) fireEvent.click(toggle)
  return within(screen.getByRole('heading', { name: 'Konto erstellen' }).closest('section')!)
}

function loginForm() {
  return within(screen.getByRole('heading', { name: 'Willkommen zurück!' }).closest('section')!)
}

async function logOutBeforeLogin() {
  fireEvent.click(within(screen.getByRole('banner', { hidden: true })).getByRole('button', { hidden: true }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Abmelden' }))
  await screen.findByText('Du wurdest abgemeldet.')
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test('identifies the application and shows one auth form at a time', async () => {
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}, 401))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)

  expect(
    screen.getByRole('heading', { level: 1, name: 'MTG Commander Stats' }),
  ).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: 'Willkommen zurück!' })).toBeInTheDocument()
  expect(loginForm().queryByLabelText('Benutzername')).not.toBeInTheDocument()
  expect(registrationForm().getByLabelText('Benutzername')).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Willkommen zurück!' })).not.toBeInTheDocument()
  const playgroundLink = screen.getByRole('link', { name: 'Open Tech Playground' })
  expect(playgroundLink).toHaveAttribute('href', '/dev/lounge.html')
  expect(playgroundLink.closest('form')).toBeNull()
  expect(screen.getByRole('button', { name: 'Show phone QR code' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Meine Decks' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Deck erstellen' })).not.toBeInTheDocument()
})

test('hides the tech playground link outside development mode', async () => {
  vi.stubEnv('DEV', false)
  expect(import.meta.env.DEV).toBe(false)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, 401)))
  render(<App />)

  expect(await screen.findByRole('heading', { name: 'Willkommen zurück!' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Open Tech Playground' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Show phone QR code' })).toBeNull()
})

test('offers the phone QR code on the Playgroups list only in development mode (#433)', async () => {
  const respond = (input: RequestInfo | URL) => Promise.resolve(String(input) === '/api/me' ? jsonResponse(user) : jsonResponse([]))
  vi.stubGlobal('fetch', vi.fn(respond))
  const { unmount } = render(<App />, '/playgroups')
  expect(await screen.findByRole('heading', { level: 2, name: 'Meine Playgroups' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Show phone QR code' })).toBeInTheDocument()
  unmount()

  vi.stubEnv('DEV', false)
  render(<App />, '/playgroups')
  expect(await screen.findByRole('heading', { level: 2, name: 'Meine Playgroups' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Show phone QR code' })).toBeNull()
})

test('restores the authenticated session and loads its decks', async () => {
  const deck = {
    id: 'd7c6daac-d72f-49b2-9c10-cb7c653ededa',
    name: 'Atraxa Superfriends',
    commanders: [savedCommander("Atraxa, Praetors' Voice")],
    colorIdentity: ['W', 'U', 'B', 'G'],
    everUsed: false, archived: false,
  }
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(user))
    .mockResolvedValueOnce(jsonResponse([deck]))
    .mockResolvedValueOnce(jsonResponse([]))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)

  expect(await screen.findByRole('heading', { name: 'Meine Decks' })).toBeInTheDocument()
  expect(await screen.findByText('Atraxa Superfriends')).toBeInTheDocument()
  const savedDeck = within(screen.getByRole('button', { name: `${deck.name} bearbeiten` }).closest('li')!)
  expect(savedDeck.getByText("Atraxa, Praetors' Voice")).toBeInTheDocument()
  expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/decks', {
    signal: expect.any(AbortSignal),
    credentials: 'same-origin',
  })
})

test('a deck API 401 clears authenticated controls and reports an expired session', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(user))
    .mockResolvedValueOnce(jsonResponse({}, 401))
    .mockResolvedValueOnce(jsonResponse([]))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)

  expect(await screen.findByText('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Willkommen zurück!' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Meine Decks' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Deck erstellen' })).not.toBeInTheDocument()
})

test('restores and displays the current user from an existing session', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(user))
    .mockResolvedValueOnce(jsonResponse([]))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)

  expect(await screen.findByText('Gandalf')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Gandalf' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Willkommen zurück!' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Konto erstellen' })).not.toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledWith('/api/me', {
    credentials: 'same-origin',
  })
})

// #370: the server creates no session on registration; the client signs in through the normal login flow.
function signInAfterRegistration(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock
    .mockResolvedValueOnce(jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'login-token' }))
    .mockResolvedValueOnce(jsonResponse(user))
    .mockResolvedValueOnce(jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'post-login-token' }))
    .mockResolvedValueOnce(jsonResponse(user))
    .mockResolvedValue(jsonResponse([]))
}

test('registers an account and then signs in with the same credentials through the normal login flow', async () => {
  const fetchMock = signInAfterRegistration(vi
    .fn()
    .mockResolvedValueOnce(jsonResponse({}, 401))
    .mockResolvedValueOnce(jsonResponse(user, 201)))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })

  const form = registrationForm()
  fireEvent.change(form.getByLabelText('E-Mail'), {
    target: { value: 'gandalf@example.com' },
  })
  fireEvent.change(form.getByLabelText('Benutzername'), {
    target: { value: 'Gandalf' },
  })
  fireEvent.change(form.getByLabelText('Passwort'), {
    target: { value: password },
  })
  fireEvent.click(form.getByRole('button', { name: 'Konto erstellen' }))

  expect(await screen.findByText('Anmeldung erfolgreich.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Gandalf' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Willkommen zurück!' })).not.toBeInTheDocument()
  expect(fetchMock.mock.calls.slice(1, 5).map(([path]) => path)).toEqual(['/api/users', '/api/csrf', '/api/session', '/api/csrf'])
  expect(fetchMock).toHaveBeenNthCalledWith(4, '/api/session', expect.objectContaining({
    method: 'POST',
    headers: expect.objectContaining({ 'X-CSRF-TOKEN': 'login-token' }),
    body: JSON.stringify({ email: 'gandalf@example.com', password }),
  }))
  expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/users', {
    credentials: 'same-origin',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'gandalf@example.com',
      username: 'Gandalf',
      password,
    }),
  })
})

test('shows an accessible password hint before registration', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, 401)))
  render(<App />)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })

  expect(loginForm().getByLabelText('Passwort')).not.toHaveAccessibleDescription()
  const input = registrationForm().getByLabelText('Passwort')
  expect(input).toHaveAccessibleDescription('Mindestens 12 Zeichen. Leerzeichen sind erlaubt und zählen mit.')
  expect(registrationForm().getByText(/Mindestens 12 Zeichen/)).toBeVisible()
  expect(input).not.toHaveAttribute('minlength')
})

test.each(['short', '12345678901', '😀'.repeat(11)])('blocks a short registration password by code-point length: %s', async (shortPassword) => {
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}, 401))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })

  const form = registrationForm()
  fireEvent.change(form.getByLabelText('E-Mail'), { target: { value: 'gandalf@example.com' } })
  fireEvent.change(form.getByLabelText('Benutzername'), { target: { value: 'Gandalf' } })
  const input = form.getByLabelText('Passwort')
  fireEvent.change(input, { target: { value: shortPassword } })
  fireEvent.click(form.getByRole('button', { name: 'Konto erstellen' }))

  // The field-associated error is read with the focused field; no general alert is raised.
  expect(input).toHaveAccessibleDescription('Das Passwort muss mindestens 12 Zeichen lang sein.')
  expect(input).toHaveAttribute('aria-invalid', 'true')
  expect(input).toHaveFocus()
  expect(form.queryByRole('alert')).not.toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(form.queryByText(/gültige E-Mail|Benutzernamen ein/)).not.toBeInTheDocument()
  expect(document.body.textContent).not.toContain(shortPassword)

  fireEvent.change(input, { target: { value: password } })
  expect(input).toHaveAccessibleDescription('Mindestens 12 Zeichen. Leerzeichen sind erlaubt und zählen mit.')
  expect(input).toHaveAttribute('aria-invalid', 'false')
})

test.each(['😀'.repeat(12), '  abcdefghij', 'abcdefghij  ', 'e\u0301'.repeat(6)])('submits a valid passphrase unchanged: %s', async (passphrase) => {
  const fetchMock = signInAfterRegistration(vi.fn()
    .mockResolvedValueOnce(jsonResponse({}, 401))
    .mockResolvedValueOnce(jsonResponse(user, 201)))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })

  const form = registrationForm()
  fireEvent.change(form.getByLabelText('E-Mail'), { target: { value: 'gandalf@example.com' } })
  fireEvent.change(form.getByLabelText('Benutzername'), { target: { value: 'Gandalf' } })
  fireEvent.change(form.getByLabelText('Passwort'), { target: { value: passphrase } })
  fireEvent.click(form.getByRole('button', { name: 'Konto erstellen' }))

  expect(await screen.findByText('Anmeldung erfolgreich.')).toBeInTheDocument()
  // Both the registration and the chained sign-in submit the password exactly as entered.
  expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/users', expect.objectContaining({
    body: JSON.stringify({ email: 'gandalf@example.com', username: 'Gandalf', password: passphrase }),
  }))
  expect(fetchMock).toHaveBeenNthCalledWith(4, '/api/session', expect.objectContaining({
    body: JSON.stringify({ email: 'gandalf@example.com', password: passphrase }),
  }))
})

test.each([
  [409, { detail: 'Email is already registered.' }, 'E-Mail', 'Diese E-Mail-Adresse ist bereits registriert.'],
  [409, { detail: 'Username is already taken.', errors: [{ field: 'username', code: 'USERNAME_TAKEN' }] }, 'Benutzername', 'Dieser Benutzername ist bereits vergeben.'],
  [400, { detail: 'Provide a valid email address.', errors: [{ field: 'email', code: 'INVALID_EMAIL' }] }, 'E-Mail', 'Bitte gib eine gültige E-Mail-Adresse ein.'],
  [400, { detail: 'Username is reserved.', errors: [{ field: 'username', code: 'USERNAME_RESERVED' }] }, 'Benutzername', 'Dieser Benutzername ist reserviert.'],
  [400, { detail: 'Username must be at most 40 characters long.', errors: [{ field: 'username', code: 'NAME_TOO_LONG', maxLength: 40 }] }, 'Benutzername', 'Der Benutzername darf höchstens 40 Zeichen lang sein.'],
  [400, { detail: 'Password must not be blank or consist only of whitespace.', errors: [{ field: 'password', code: 'PASSWORD_BLANK' }] }, 'Passwort', 'Das Passwort darf nicht nur aus Leerzeichen bestehen.'],
] as const)('shows an attributable registration failure (%i) inline at its field', async (status, problem, label, message) => {
  const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({}, 401)).mockResolvedValueOnce(jsonResponse(problem, status))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })

  const form = registrationForm()
  fireEvent.change(form.getByLabelText('E-Mail'), { target: { value: 'gandalf@example.com' } })
  fireEvent.change(form.getByLabelText('Benutzername'), { target: { value: 'Gandalf' } })
  fireEvent.change(form.getByLabelText('Passwort'), { target: { value: password } })
  fireEvent.click(form.getByRole('button', { name: 'Konto erstellen' }))

  const field = form.getByLabelText(label)
  await waitFor(() => expect(field).toHaveAccessibleDescription(message))
  expect(field).toHaveAttribute('aria-invalid', 'true')
  expect(field).toHaveFocus()
  expect(form.queryByRole('alert')).not.toBeInTheDocument()
  // Entered data stays available for correction; the password is never echoed as text.
  expect(form.getByLabelText('E-Mail')).toHaveValue('gandalf@example.com')
  expect(form.getByLabelText('Benutzername')).toHaveValue('Gandalf')
  expect(form.getByLabelText('Passwort')).toHaveValue(password)
  expect(document.body.textContent).not.toContain(password)
})

test.each([
  [400, { detail: 'Provide a valid email, a nonblank username, and a nonblank password of at least 12 characters.' }, 'Bitte überprüfe deine Eingaben.'],
  [500, { detail: 'Registration could not be completed.' }, 'Die Registrierung ist gerade nicht möglich. Bitte prüfe deine Verbindung und versuche es erneut.'],
  [503, 'not json', 'Die Registrierung ist gerade nicht möglich. Bitte prüfe deine Verbindung und versuche es erneut.'],
] as const)('shows an unattributable registration failure (%i) above the form', async (status, problem, message) => {
  const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({}, 401))
    .mockResolvedValueOnce(typeof problem === 'string' ? new Response(problem, { status }) : jsonResponse(problem, status))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })

  const form = registrationForm()
  fireEvent.change(form.getByLabelText('E-Mail'), { target: { value: 'gandalf@example.com' } })
  fireEvent.change(form.getByLabelText('Benutzername'), { target: { value: 'Gandalf' } })
  fireEvent.change(form.getByLabelText('Passwort'), { target: { value: password } })
  fireEvent.click(form.getByRole('button', { name: 'Konto erstellen' }))

  const alert = await form.findByRole('alert')
  expect(alert).toHaveTextContent(message)
  // General errors sit at the top of the affected form, before its inputs.
  expect(alert.compareDocumentPosition(form.getByLabelText('E-Mail')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(form.getByLabelText('Passwort')).toHaveValue(password)
  expect(document.body.textContent).not.toContain(password)
})

test('logs in with the bootstrapped CSRF token, refreshes it, and confirms identity', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse({}, 401))
    .mockResolvedValueOnce(
      jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'pre-login-token' }),
    )
    .mockResolvedValueOnce(jsonResponse(user))
    .mockResolvedValueOnce(
      jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'post-login-token' }),
    )
    .mockResolvedValueOnce(jsonResponse(user))
    .mockResolvedValueOnce(jsonResponse([]))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })

  const form = loginForm()
  fireEvent.change(form.getByLabelText('E-Mail'), {
    target: { value: 'gandalf@example.com' },
  })
  fireEvent.change(form.getByLabelText('Passwort'), {
    target: { value: password },
  })
  fireEvent.click(form.getByRole('button', { name: 'Anmelden' }))

  expect(await screen.findByText('Gandalf')).toBeInTheDocument()
  expect(screen.getByText('Anmeldung erfolgreich.')).toBeInTheDocument()
  expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/csrf', {
    credentials: 'same-origin',
  })
  expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/session', {
    credentials: 'same-origin',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-TOKEN': 'pre-login-token',
    },
    body: JSON.stringify({ email: 'gandalf@example.com', password }),
  })
  expect(fetchMock).toHaveBeenNthCalledWith(4, '/api/csrf', {
    credentials: 'same-origin',
  })
  expect(fetchMock).toHaveBeenNthCalledWith(5, '/api/me', {
    credentials: 'same-origin',
  })
})

test('invalid credentials leave an unauthenticated UI signed out', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse({}, 401))
    .mockResolvedValueOnce(
      jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'login-token' }),
    )
    .mockResolvedValueOnce(jsonResponse({ detail: 'Invalid credentials.' }, 401))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })

  const form = loginForm()
  fireEvent.change(form.getByLabelText('E-Mail'), {
    target: { value: 'gandalf@example.com' },
  })
  fireEvent.change(form.getByLabelText('Passwort'), {
    target: { value: 'wrong password' },
  })
  fireEvent.click(form.getByRole('button', { name: 'Anmelden' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Anmeldung fehlgeschlagen. Bitte überprüfe deine Zugangsdaten.')
  expect(screen.queryByText('Invalid credentials.')).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Willkommen zurück!' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Gandalf' })).not.toBeInTheDocument()
})

test('confirmed authentication hides credentials forms and prevents browser re-login until logout', async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(jsonResponse(user))
    .mockResolvedValueOnce(jsonResponse([]))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByText(/Noch keine Decks vorhanden/)
  expect(screen.getByText(user.username)).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Willkommen zurück!' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Konto erstellen' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Gandalf' })).toBeEnabled()
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('does not preserve a previous identity when post-login CSRF refresh fails', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(user))
    .mockResolvedValueOnce(jsonResponse([]))
    .mockResolvedValueOnce(jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'logout-token' }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(
      jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'login-token' }),
    )
    .mockResolvedValueOnce(
      jsonResponse({
        id: 'e55c4c26-2d30-4ae0-8f9b-6100171ee99a',
        username: 'Saruman',
      }),
    )
    .mockResolvedValueOnce(jsonResponse({}, 503))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByText('Gandalf')
  await screen.findByText(/Noch keine Decks vorhanden/)

  await logOutBeforeLogin()
  const form = loginForm()
  fireEvent.change(form.getByLabelText('E-Mail'), {
    target: { value: 'saruman@example.com' },
  })
  fireEvent.change(form.getByLabelText('Passwort'), {
    target: { value: password },
  })
  fireEvent.click(form.getByRole('button', { name: 'Anmelden' }))

  expect(await screen.findByText('Deine Anmeldung konnte nicht bestätigt werden. Bitte prüfe deine Sitzung erneut.')).toBeInTheDocument()
  expect(
    screen.getByText('Sitzung konnte nicht überprüft werden.'),
  ).toBeInTheDocument()
  expect(screen.queryByText('Gandalf')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Gandalf' })).not.toBeInTheDocument()
})

test('shows an unverified session when identity confirmation fails after login', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse({}, 401))
    .mockResolvedValueOnce(
      jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'login-token' }),
    )
    .mockResolvedValueOnce(jsonResponse(user))
    .mockResolvedValueOnce(
      jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'post-login-token' }),
    )
    .mockResolvedValueOnce(jsonResponse({}, 503))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByRole('heading', { name: 'Willkommen zurück!' })

  const form = loginForm()
  fireEvent.change(form.getByLabelText('E-Mail'), {
    target: { value: 'gandalf@example.com' },
  })
  fireEvent.change(form.getByLabelText('Passwort'), {
    target: { value: password },
  })
  fireEvent.click(form.getByRole('button', { name: 'Anmelden' }))

  expect(await screen.findByText('Deine Anmeldung konnte nicht bestätigt werden. Bitte prüfe deine Sitzung erneut.')).toBeInTheDocument()
  expect(
    screen.getByText('Sitzung konnte nicht überprüft werden.'),
  ).toBeInTheDocument()
  // #370: sign-in stays available below the retry action, with the entered email kept for a retry.
  expect(loginForm().getByLabelText('E-Mail')).toHaveValue('gandalf@example.com')
  expect(loginForm().queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Erneut prüfen' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Gandalf' })).not.toBeInTheDocument()
})

test('a group 401 expires the session and clears protected content', async () => {
  const group = { id: '11111111-1111-4111-8111-111111111111', name: 'Private group', role: 'OWNER' }
  const fetchMock = vi.fn((path: string) => {
    if (path === '/api/me') return Promise.resolve(jsonResponse(user))
    if (path === '/api/groups') return Promise.resolve(jsonResponse(listEntries(group)))
    return Promise.resolve(jsonResponse({}, 401))
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<App />, '/playgroups')
  fireEvent.click(await screen.findByRole('button', { name: 'Private group' }))
  await screen.findByText('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.')
  expect(screen.queryByRole('heading', { name: 'Meine Playgroups', level: 2 })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: user.username })).not.toBeInTheDocument()
})

test.each(['/claim/token-value'])('public %s stays outside the protected redirect gate', async path => {
  // #247 replaced the former placeholder with the public claim preview; a malformed code is unavailable without a request.
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}, 401))
  vi.stubGlobal('fetch', fetchMock)
  render(<App />, path)
  expect(await screen.findByRole('heading', { name: 'Einladung nicht verfügbar' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 1, name: 'Profilübernahme' })).toBeInTheDocument()
  expect(fetchMock.mock.calls.some(([request]) => String(request).startsWith('/api/profile-invitations'))).toBe(false)
  expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
})

test.each(['same user', 'different user'])('a confirmed login for %s discards old groups and ignores a late create response', async (identity) => {
  const nextUser = identity === 'same user' ? user : { id: 'e55c4c26-2d30-4ae0-8f9b-6100171ee99a', username: 'Saruman' }
  const group = { id: '11111111-1111-4111-8111-111111111111', name: 'Old private group', role: 'OWNER' }
  let currentUser = user
  let reloggedIn = false
  let resolveCreate!: (response: Response) => void
  const pendingCreate = new Promise<Response>((resolve) => { resolveCreate = resolve })
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    if (path.startsWith('/api/scryfall/commanders?')) return Promise.resolve(jsonResponse([{ ...savedCommander('Atraxa'), thumbnailUrl: null }]))
    if (path === '/api/me') return Promise.resolve(jsonResponse(currentUser))
    if (path === '/api/decks') return Promise.resolve(jsonResponse([]))
    if (path === '/api/groups' && init?.method === 'POST') return pendingCreate
    if (path === '/api/groups') return Promise.resolve(jsonResponse(reloggedIn ? [] : listEntries(group)))
    if (path === '/api/csrf') return Promise.resolve(jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'login-token' }))
    if (path === '/api/session' && init?.method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }))
    if (path === '/api/session') {
      reloggedIn = true
      currentUser = nextUser
      return Promise.resolve(jsonResponse(nextUser))
    }
    throw new Error(`Unexpected request: ${path}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<App />, '/playgroups')
  await screen.findByRole('button', { name: 'Old private group' })
  fireEvent.click(screen.getByRole('button', { name: 'Playgroup erstellen' }))
  fireEvent.change(screen.getByLabelText(/Name der Playgroup/), { target: { value: 'Unconfirmed old group' } })
  fireEvent.click(screen.getByRole('button', { name: 'Erstellen' }))
  await act(async () => {})
  await logOutBeforeLogin()
  const form = loginForm()
  fireEvent.change(form.getByLabelText('E-Mail'), { target: { value: 'saruman@example.com' } })
  fireEvent.change(form.getByLabelText('Passwort'), { target: { value: password } })
  fireEvent.click(form.getByRole('button', { name: 'Anmelden' }))
  await screen.findByText('Anmeldung erfolgreich.')
  await goTo('Playgroups')
  await screen.findByText('Du bist noch keiner Playgroup beigetreten. Erstelle eine eigene Playgroup oder öffne einen Einladungslink.')
  await act(async () => { resolveCreate(jsonResponse({ ...group, name: 'Unconfirmed old group' }, 201)) })
  expect(screen.queryByText(/Old private group/)).not.toBeInTheDocument()
  expect(screen.queryByText(/Unconfirmed old group/)).not.toBeInTheDocument()
  expect(screen.getByText(nextUser.username)).toBeInTheDocument()
})


for (const identity of ['same user', 'different user']) {
  for (const operation of ['list', 'create', 'edit', 'delete']) {
    test.each(['401', '500', 'success', 'network'])(`late ${operation} %s cannot affect a confirmed login for ${identity}`, async (outcome) => {
      const nextUser = identity === 'same user' ? user : {
        id: 'e55c4c26-2d30-4ae0-8f9b-6100171ee99a', username: 'Saruman',
      }
      const oldDeck = { everUsed: false, archived: false, id: '11111111-1111-4111-8111-111111111111', name: 'Old private deck', commanders: [savedCommander('Atraxa')], colorIdentity: [] }
      const newDeck = { ...oldDeck, id: 'new-deck', name: 'Current session deck' }
      let resolveOld!: (response: Response) => void
      let rejectOld!: (error: Error) => void
      const pendingOld = new Promise<Response>((resolve, reject) => { resolveOld = resolve; rejectOld = reject })
      let confirmedLogin = false
      let oldRequestStarted = false
      const fetchMock = vi.fn((path: string, init?: RequestInit) => {
        if (path.startsWith('/api/scryfall/commanders?')) return Promise.resolve(jsonResponse([{ ...savedCommander('Atraxa'), thumbnailUrl: null }]))
    if (path === '/api/me') return Promise.resolve(jsonResponse(confirmedLogin ? nextUser : user))
        if (path === '/api/csrf') return Promise.resolve(jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'token' }))
        if (path === '/api/session' && init?.method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }))
        if (path === '/api/session') {
          confirmedLogin = true
          return Promise.resolve(jsonResponse(nextUser))
        }
        if (path === '/api/groups') return Promise.resolve(jsonResponse([]))
        if (path.startsWith('/api/decks')) {
          if (confirmedLogin) return Promise.resolve(jsonResponse([newDeck]))
          if (operation === 'list' || init?.method) {
            oldRequestStarted = true
            return pendingOld
          }
          return Promise.resolve(jsonResponse([oldDeck]))
        }
        throw new Error(`Unexpected request: ${path}`)
      })
      vi.stubGlobal('fetch', fetchMock)
      render(<App />)
      await screen.findByText('Gandalf')
      if (operation !== 'list') {
        await screen.findByText(oldDeck.name)
        if (operation === 'create') {
          fireEvent.change(await openNewDeck(), { target: { value: 'Stale created deck' } })
          fireEvent.change(screen.getByRole('combobox', { name: /Commander/ }), { target: { value: 'Atraxa' } })
        fireEvent.focus(screen.getByRole('combobox', { name: /Commander/ }))
        fireEvent.click(await screen.findByRole('option', { name: 'Atraxa' }))
          fireEvent.click(screen.getByRole('button', { name: 'Deck erstellen' }))
        } else if (operation === 'edit') {
          await openExistingDeck()
          fireEvent.change(screen.getByRole('textbox', { name: /Deckname/ }), { target: { value: 'Stale edit' } })
          fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }))
        } else {
          await openExistingDeck(); await openDeckAction('Löschen')
          fireEvent.click(screen.getByRole('button', { name: 'Deck löschen' }))
        }
      }
      // Flush CSRF and start the business request before replacing its session.
      await act(async () => {})
      expect(oldRequestStarted).toBe(true)
      await logOutBeforeLogin()
      const form = loginForm()
      fireEvent.change(form.getByLabelText('E-Mail'), { target: { value: 'wizard@example.com' } })
      fireEvent.change(form.getByLabelText('Passwort'), { target: { value: password } })
      fireEvent.click(form.getByRole('button', { name: 'Anmelden' }))
      await screen.findByText('Anmeldung erfolgreich.')
      await goTo('Decks')
      await screen.findByText(newDeck.name)
      await act(async () => {
        if (outcome === 'network') rejectOld(new Error('Stale network failure'))
        else if (outcome === '401' || outcome === '500') resolveOld(jsonResponse({ detail: 'Stale request failure' }, Number(outcome)))
        else if (operation === 'delete') resolveOld(new Response(null, { status: 204 }))
        else resolveOld(jsonResponse(operation === 'list' ? [oldDeck] : oldDeck, operation === 'create' ? 201 : 200))
      })
      expect(screen.getByText(nextUser.username)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: nextUser.username })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Meine Decks' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Deck erstellen' })).toBeEnabled()
      expect(screen.getByText(newDeck.name)).toBeInTheDocument()
      expect(screen.queryByText(oldDeck.name)).not.toBeInTheDocument()
      expect(screen.queryByText('Stale request failure')).not.toBeInTheDocument()
      expect(screen.queryByText('Stale network failure')).not.toBeInTheDocument()
      expect(screen.queryByText('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.')).not.toBeInTheDocument()
      expect(screen.queryByText(`${oldDeck.name} wurde erstellt.`)).not.toBeInTheDocument()
      expect(screen.queryByText(`${oldDeck.name} wurde gespeichert.`)).not.toBeInTheDocument()
      expect(screen.queryByText(`${oldDeck.name} wurde gelöscht.`)).not.toBeInTheDocument()
    })
  }
}


test.each(['request', 'csrf'])('a current deck %s 401 after re-login still expires the active session', async (source) => {
  let rejectDeck = false
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    if (path === '/api/session' && init?.method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }))
    if (path.startsWith('/api/scryfall/commanders?')) return Promise.resolve(jsonResponse([{ ...savedCommander('Atraxa'), thumbnailUrl: null }]))
    if (path === '/api/me' || path === '/api/session') return Promise.resolve(jsonResponse(user))
    if (path === '/api/groups') return Promise.resolve(jsonResponse([]))
    if (path === '/api/decks') return Promise.resolve(jsonResponse(init?.method ? {} : [], init?.method ? 401 : 200))
    if (path === '/api/csrf') return Promise.resolve(rejectDeck && source === 'csrf'
      ? jsonResponse({}, 401) : jsonResponse({ headerName: 'X-CSRF-TOKEN', token: 'token' }))
    throw new Error(`Unexpected request: ${path}`)
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<App />)
  await screen.findByText(/Noch keine Decks vorhanden/)
  await logOutBeforeLogin()
  const form = loginForm()
  fireEvent.change(form.getByLabelText('E-Mail'), { target: { value: 'gandalf@example.com' } })
  fireEvent.change(form.getByLabelText('Passwort'), { target: { value: password } })
  fireEvent.click(form.getByRole('button', { name: 'Anmelden' }))
  await screen.findByText('Anmeldung erfolgreich.')
  await goTo('Decks')
  await screen.findByText(/Noch keine Decks vorhanden/)
  rejectDeck = true
  fireEvent.change(await openNewDeck(), { target: { value: 'Deck' } })
  fireEvent.change(screen.getByRole('combobox', { name: /Commander/ }), { target: { value: 'Atraxa' } })
  fireEvent.focus(screen.getByRole('combobox', { name: /Commander/ }))
  fireEvent.click(await screen.findByRole('option', { name: 'Atraxa' }))
  fireEvent.click(screen.getByRole('button', { name: 'Deck erstellen' }))
  await screen.findByText('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.')
  expect(screen.getByRole('heading', { name: 'Willkommen zurück!' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Meine Decks' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Meine Playgroups', level: 2 })).not.toBeInTheDocument()
  if (source === 'csrf') expect(fetchMock.mock.calls.some(([path, init]) => path === '/api/decks' && init?.method)).toBe(false)
})
