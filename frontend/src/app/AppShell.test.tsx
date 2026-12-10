import { startTransition, useCallback, useState } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Notice } from './App'
import { AppShell } from './AppShell'
import { inPageNavigation } from './inPageNavigation'
import { NOTICE_DURATION, PageNotice } from '../shared/ui/ParchmentNotice'
import { AppThemeProvider } from '../theme/AppThemeProvider'

test('the felt header and navigation keep the wordmark, account menu and current page accessible (#406)', () => {
  render(<AppThemeProvider><MemoryRouter initialEntries={['/playgroups']}>
    <AppShell user={{ id: 'u1', username: 'gandalf' }} notice={null} onDismissNotice={() => {}} onLogout={() => {}}>Inhalt</AppShell>
  </MemoryRouter></AppThemeProvider>)
  const header = screen.getByRole('banner')
  expect(header).toHaveAttribute('data-felt-header')
  expect(within(header).getByRole('heading', { level: 1, name: 'MTG Commander Stats' })).toBeInTheDocument()
  expect(within(header).getByRole('button', { name: 'gandalf' })).toHaveAttribute('aria-haspopup', 'menu')
  // The navigation is its own felt landmark next to the header, with the current page marked.
  expect(within(header).queryByRole('navigation')).toBeNull()
  const navigation = screen.getByRole('navigation', { name: 'Main navigation' })
  expect(navigation).toHaveAttribute('data-felt-navigation')
  // #433: Playgroups and Decks are the only destinations.
  expect(within(navigation).getAllByRole('link').map(link => link.textContent)).toEqual(['Playgroups', 'Decks'])
  expect(within(navigation).getByRole('link', { name: 'Playgroups' })).toHaveAttribute('aria-current', 'page')
  expect(within(navigation).getByRole('link', { name: 'Decks' })).not.toHaveAttribute('aria-current')
})

function TabHarness() {
  const navigate = useNavigate()
  return <AppShell user={{ id: 'u1', username: 'gandalf' }} notice={null} onDismissNotice={() => {}} onLogout={() => {}}>
    <button onClick={() => { void navigate('/playgroups/g1/games', { state: inPageNavigation }) }}>Reiter</button>
    <button onClick={() => { void navigate('/playgroups/g1/members') }}>Seite</button>
  </AppShell>
}

test('a switch between views of one page keeps the scroll position and focus; other navigation resets both', () => {
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 600 })
  try {
    render(<AppThemeProvider><MemoryRouter initialEntries={['/playgroups/g1']}><TabHarness /></MemoryRouter></AppThemeProvider>)
    const tab = screen.getByRole('button', { name: 'Reiter' })
    tab.focus()
    scrollTo.mockClear()
    fireEvent.click(tab)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(tab).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Seite' }))
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    expect(screen.getByRole('main')).toHaveFocus()
  } finally {
    scrollTo.mockRestore()
    Reflect.deleteProperty(window, 'scrollY')
  }
})

function NoticeHarness({ initial }: { initial: Notice }) {
  const [notice, setNotice] = useState<Notice>(initial)
  const navigate = useNavigate()
  // Like App: a notice joins the router's transition.
  const raise = (raised: NonNullable<Notice>) => startTransition(() => setNotice(raised))
  const dismiss = useCallback((dismissed: NonNullable<Notice>) => setNotice(current => current === dismissed ? null : current), [])
  return <AppShell user={{ id: 'u1', username: 'gandalf' }} notice={notice} onDismissNotice={dismiss} onLogout={() => {}}>
    <button onClick={() => raise({ kind: 'success', message: 'Beta wurde archiviert.' })}>Neue Meldung</button>
    <button onClick={() => raise({ kind: 'error', message: 'Austritt nicht bestätigt.' })}>Fehler</button>
    <button onClick={() => { void navigate('/playgroups/g1') }}>Öffnen</button>
    <button onClick={() => { void navigate('/playgroups/g1/members', { replace: true }) }}>Zurück zu Mitglieder</button>
    <button onClick={() => { raise({ kind: 'error', message: 'Kein Zugriff.' }); void navigate('/playgroups', { replace: true }) }}>Ersetzen</button>
    <button onClick={() => { void navigate('/playgroups', { replace: true }); raise({ kind: 'error', message: 'Abmeldung nicht bestätigt.' }) }}>Erst navigieren</button>
  </AppShell>
}

function renderNotice(initial: Notice) {
  return render(<AppThemeProvider><MemoryRouter initialEntries={['/decks']}><NoticeHarness initial={initial} /></MemoryRouter></AppThemeProvider>)
}

const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })

describe('app notice on a parchment sheet (#441)', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  test('a success notice is announced politely and disappears by itself after 5 seconds', () => {
    renderNotice({ kind: 'success', message: 'Alpha wurde archiviert.' })
    const notice = screen.getByRole('status')
    expect(notice).toHaveTextContent('Alpha wurde archiviert.')
    expect(notice.closest('[data-app-notice]')).not.toBeNull()
    advance(NOTICE_DURATION - 1)
    expect(screen.getByText('Alpha wurde archiviert.')).toBeInTheDocument()
    advance(1)
    advance(1000)
    expect(screen.queryByText('Alpha wurde archiviert.')).not.toBeInTheDocument()
  })

  test('an error notice is an alert that stays until it is closed', () => {
    renderNotice({ kind: 'error', message: 'Kein Zugriff.' })
    expect(screen.getByRole('alert')).toHaveTextContent('Kein Zugriff.')
    advance(NOTICE_DURATION * 3)
    expect(screen.getByRole('alert')).toHaveTextContent('Kein Zugriff.')
    fireEvent.click(screen.getByRole('button', { name: 'Meldung schließen' }))
    advance(1000)
    expect(screen.queryByText('Kein Zugriff.')).not.toBeInTheDocument()
  })

  test('the close button dismisses a success notice before its timer', () => {
    renderNotice({ kind: 'success', message: 'Alpha wurde gespeichert.' })
    const close = screen.getByRole('button', { name: 'Meldung schließen' })
    expect(close).toHaveStyle({ width: '48px', height: '48px' })
    fireEvent.click(close)
    advance(1000)
    expect(screen.queryByText('Alpha wurde gespeichert.')).not.toBeInTheDocument()
  })

  test('a replacing notice gets its own 5 seconds and is not dismissed by the earlier timer', () => {
    renderNotice({ kind: 'success', message: 'Alpha wurde archiviert.' })
    advance(3000)
    fireEvent.click(screen.getByRole('button', { name: 'Neue Meldung' }))
    expect(screen.getByRole('status')).toHaveTextContent('Beta wurde archiviert.')
    advance(3000)
    expect(screen.getByText('Beta wurde archiviert.')).toBeInTheDocument()
    advance(2000)
    advance(1000)
    expect(screen.queryByText('Beta wurde archiviert.')).not.toBeInTheDocument()
  })

  test("the user's own navigation retires an error notice, the replacing navigation that raises it does not", () => {
    renderNotice(null)
    fireEvent.click(screen.getByRole('button', { name: 'Ersetzen' }))
    advance(1000)
    expect(screen.getByRole('alert')).toHaveTextContent('Kein Zugriff.')
    fireEvent.click(screen.getByRole('button', { name: 'Öffnen' }))
    advance(1000)
    expect(screen.queryByText('Kein Zugriff.')).not.toBeInTheDocument()
  })

  test('a notice raised before or after its navigation in the same step survives that navigation', () => {
    renderNotice(null)
    fireEvent.click(screen.getByRole('button', { name: 'Erst navigieren' }))
    advance(1000)
    expect(screen.getByRole('alert')).toHaveTextContent('Abmeldung nicht bestätigt.')
  })

  test("the user's own replacing navigation also retires an existing error notice (#443 review)", () => {
    renderNotice(null)
    fireEvent.click(screen.getByRole('button', { name: 'Fehler' }))
    advance(1000)
    expect(screen.getByRole('alert')).toHaveTextContent('Austritt nicht bestätigt.')
    fireEvent.click(screen.getByRole('button', { name: 'Zurück zu Mitglieder' }))
    advance(1000)
    expect(screen.queryByText('Austritt nicht bestätigt.')).not.toBeInTheDocument()
  })

  test('a page notice joins the notice area below the header and leaves after 5 seconds', () => {
    function Page() {
      const [open, setOpen] = useState(true)
      return <PageNotice open={open} kind="info" message="Feld gesperrt." onClose={() => setOpen(false)} />
    }
    render(<AppThemeProvider><MemoryRouter initialEntries={['/decks']}>
      <AppShell user={{ id: 'u1', username: 'gandalf' }} notice={null} onDismissNotice={() => {}} onLogout={() => {}}><Page /></AppShell>
    </MemoryRouter></AppThemeProvider>)
    const sheet = screen.getByRole('status')
    expect(sheet).toHaveTextContent('Feld gesperrt.')
    expect(sheet.closest('[data-notice-slot]')?.closest('[data-app-notice]')).not.toBeNull()
    advance(NOTICE_DURATION)
    advance(1000)
    expect(screen.queryByText('Feld gesperrt.')).not.toBeInTheDocument()
  })
})
