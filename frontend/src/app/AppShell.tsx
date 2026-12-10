import { useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigationType } from 'react-router'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import SvgIcon from '@mui/material/SvgIcon'
import Typography from '@mui/material/Typography'
import type { CurrentUser } from '../features/auth/api'
import type { Notice } from './App'
import { AppNotice } from './AppNotice'
import { NoticeSlot } from '../shared/ui/noticeSlot'
import { embroidered, feltDestination, feltHeader, feltNavigation } from './feltSx'
import { isInPageNavigation } from './inPageNavigation'

const destinations = [
  { path: '/playgroups', label: 'Playgroups', icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm9 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM1 21v-3c0-4 16-4 16 0v3zm18 0v-3c0-2-1-3-3-4 4 0 7 1 7 4v3z' },
  { path: '/decks', label: 'Decks', icon: 'M7 2h14v17h-2V4H7zM3 6h14v16H3zm2 2v12h10V8z' },
]

export function AppShell({ user, notice, onDismissNotice, onLogout, children }: {
  user: CurrentUser
  notice: Notice
  onDismissNotice: (notice: NonNullable<Notice>) => void
  onLogout: () => void
  children: ReactNode
}) {
  const location = useLocation()
  const navigationType = useNavigationType()
  const focusedEditor = location.pathname === '/decks/new' || /^\/decks\/[^/]+\/edit$/.test(location.pathname) ||
    /^\/playgroups\/[^/]+\/games\/(?:new|[^/]+\/edit)$/.test(location.pathname) ||
    /^\/playgroups\/[^/]+\/members\/[^/]+\/decks\/new$/.test(location.pathname)
  const content = useRef<HTMLElement>(null)
  const [accountMenu, setAccountMenu] = useState<HTMLElement | null>(null)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const [noticeSlot, setNoticeSlot] = useState<HTMLDivElement | null>(null)
  // A switch between views of one page (the playgroup tabs) keeps its scroll position and focus.
  const inPage = isInPageNavigation(location.state)
  useEffect(() => {
    // The create form now mounts immediately and owns its initial heading focus.
    if (location.pathname !== '/decks/new' && !inPage) content.current?.focus()
  }, [location.pathname, inPage])
  useEffect(() => {
    if (navigationType === 'PUSH' && !inPage && window.scrollY > 0) window.scrollTo(0, 0)
  }, [location.key, navigationType, inPage])
  // #441: a notice commits together with the navigation that raises it (App raises notices in the router's
  // transition). Any later route change (link, Back/Forward or a replacing navigation) retires it.
  const committed = useRef({ key: location.key, notice })
  useEffect(() => {
    const previous = committed.current
    committed.current = { key: location.key, notice }
    if (location.key !== previous.key && notice && notice === previous.notice) onDismissNotice(notice)
  }, [location.key, notice, onDismissNotice])
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => {
      const editing = document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')
      setKeyboardOpen(Boolean(editing && window.innerHeight - viewport.height > 150))
    }
    viewport.addEventListener('resize', update)
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', update)
    return () => {
      viewport.removeEventListener('resize', update)
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', update)
    }
  }, [])

  return (
    <Box sx={{ bgcolor: 'background.default', color: 'text.primary', minHeight: '100dvh', fontFamily: (theme) => theme.typography.fontFamily,
      // A page-level backdrop (the game editor's wood table #392, the stone wall #421) shows through instead of the plain background.
      '&:has([data-page-backdrop])': { bgcolor: 'transparent' } }}>
      <Button component="a" href="#app-content" color="inherit" sx={{ position: 'absolute', top: -100, left: 16, zIndex: 3,
        '&:focus': { top: 8, bgcolor: 'background.raised' } }}>Skip to content</Button>
      {/* Burgundy wool felt for the header and the navigation, on every page (#406). */}
      <Box component="header" data-felt-header="" sx={theme => ({ ...feltHeader(theme), m: 0, p: 2 })}>
        <Stack direction="row" useFlexGap sx={{ maxWidth: 1024, mx: 'auto', gap: 2, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography component="h1" variant="wordmark" sx={theme => ({ ...embroidered(theme), fontSize: { xs: '1.25rem', sm: '2rem' }, letterSpacing: { xs: '0.01em', sm: '0.02em' }, overflowWrap: 'break-word' })}>MTG Commander Stats</Typography>
          <Button color="inherit" aria-haspopup="menu" aria-expanded={Boolean(accountMenu)}
            aria-controls={accountMenu ? 'account-menu' : undefined} onClick={event => setAccountMenu(event.currentTarget)}
            sx={{ ml: 'auto', maxWidth: '60%', overflowWrap: 'break-word', textAlign: 'right', minHeight: 48, textShadow: theme => `0 1px 2px ${theme.palette.felt.shadow}`, '&:hover': { bgcolor: 'felt.hover' } }}>
            {/* #449: a flex item of its own may shrink, so an unbroken long username wraps inside the button. */}
            <Box component="span" sx={{ minWidth: 0 }}>{user.username}</Box>
          </Button>
          <Menu id="account-menu" anchorEl={accountMenu} open={Boolean(accountMenu)} onClose={() => setAccountMenu(null)}>
            <MenuItem onClick={() => { setAccountMenu(null); onLogout() }}>Abmelden</MenuItem>
          </Menu>
        </Stack>
      </Box>
      <Box component="nav" aria-label="Main navigation" data-felt-navigation="" sx={theme => ({
        ...feltNavigation(theme),
        display: { xs: keyboardOpen || focusedEditor ? 'none' : 'flex', sm: 'flex' },
        // Relative on wider screens so its shadow lies over the page below.
        position: { xs: 'fixed', sm: 'relative' }, bottom: 0, left: 0, right: 0, zIndex: 2,
        justifyContent: 'center', px: 1,
        pb: { xs: 'env(safe-area-inset-bottom, 0px)', sm: 0 },
      })}>
        {destinations.map(({ path, label, icon }) => (
          <Button key={path} component={NavLink} to={path} color="inherit" sx={theme => ({
            display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 0.5,
            flex: { xs: 1, sm: '0 1 200px' }, minWidth: 48, minHeight: { xs: 72, sm: 56 },
            px: 0.5, borderRadius: 0, fontSize: '0.875rem', transition: 'none',
            ...feltDestination(theme),
            '&:focus-visible': { outlineOffset: -4 },
          })}>
            <SvgIcon aria-hidden="true" focusable="false"><path d={icon} /></SvgIcon>{label}
          </Button>
        ))}
      </Box>
      <Box component="main" id="app-content" ref={content} tabIndex={-1} sx={{
        boxSizing: 'border-box', width: '100%', maxWidth: 1056, mx: 'auto', my: 0, px: 2, pt: 3,
        pb: { xs: focusedEditor ? 'calc(32px + env(safe-area-inset-bottom, 0px))' : 'calc(104px + env(safe-area-inset-bottom, 0px))', sm: 4 },
        overflowWrap: 'break-word', '&:focus': { outline: 'none' },
      }}>
        <AppNotice notice={notice} onDismiss={onDismissNotice} slotRef={setNoticeSlot} />
        <NoticeSlot.Provider value={noticeSlot}>{children}</NoticeSlot.Provider>
      </Box>
    </Box>
  )
}
