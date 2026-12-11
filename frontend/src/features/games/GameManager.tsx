import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError } from '../../shared/http/client'
import { getGroup, type GroupDetails } from '../groups/api'
import { gamesHistoryPage, type GamePreview } from './api'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { SEAL_PROMINENT, WaxSealLink } from '../../shared/ui/WaxSealButton'
import { groupUrl } from '../groups/groupNavigation'
import CompactGameCard from './CompactGameCard'
import { EditorLeave } from '../../app/editorGuard'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'
import { AppThemeProvider } from '../../theme/AppThemeProvider'

type Props = {
  group: GroupDetails
  onUnauthorized: () => void
  onAccessLost: () => void
  onCheckingAccess: (checking: boolean) => void
  onGroupConfirmed: (group: GroupDetails) => void
  /** Nonblocking post-save panel shown directly above the history (#196). */
  savedPanel?: ReactNode
}

function message(error: unknown) {
  return error instanceof Error ? error.message : 'The game request failed.'
}

// Keep the panel's tab stop while drawing its focus indicator inside the first sheet.
const panelFocus = {
  p: 1,
  '#group-panel-games:focus-visible &': { outline: '3px solid', outlineColor: 'text.primary', outlineOffset: -4 },
} as const

// Route-keyed GroupPage mounts this manager only for Games. Retiring its route,
// group or session aborts pending history pages; generation checks fence stale
// responses (including 401s) from a former lifetime.
export default function GameManager({ group, savedPanel, ...handlers }: Props) {
  const leave = useContext(EditorLeave)
  const id = group.id
  const callbacks = useRef(handlers)
  useEffect(() => { callbacks.current = handlers })
  const alive = useRef(false)
  const generation = useRef(0)
  const request = useRef<AbortController | null>(null)
  const [revision, setRevision] = useState(0)
  const [access, setAccess] = useState<'confirmed' | 'checking' | 'error'>('confirmed')
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'checking' | 'error'; games?: GamePreview[]; nextCursor?: string | null; error?: string }>({ status: 'loading' })
  const [recoveryMessage, setRecoveryMessage] = useState('')
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false; request.current?.abort() }
  }, [])

  const accessFailed = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) callbacks.current.onUnauthorized()
    else if (error instanceof ApiError && [403, 404].includes(error.status)) callbacks.current.onAccessLost()
    else {
      setAccess('error')
      setState({ status: 'error' })
    }
  }, [])

  const recover = useCallback(async (error: unknown) => {
    if (!alive.current) return
    const version = ++generation.current
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const ambiguous = !(error instanceof ApiError) || ![400, 401, 403, 404, 409].includes(error.status)
    const explanation = ambiguous
      ? 'Der Speichervorgang wurde nicht bestätigt und könnte bereits gespeichert worden sein. Nicht erneut speichern, bevor du den Serverstand geprüft hast.'
      : error instanceof ApiError && error.status === 409
        ? 'Konflikt: Bitte den aktuellen Spielverlauf prüfen und eine neue Bearbeitung bewusst starten.'
        : 'Die Anfrage wurde abgelehnt. Bitte den aktuellen Spielverlauf und deine Berechtigung prüfen.'
    setRecoveryMessage(explanation)
    setState({ status: 'checking' })
    setAccess('checking')
    // Failed writes and access denials require explicit review/retry after the safe check.
    callbacks.current.onCheckingAccess(true)
    if (error instanceof ApiError && error.status === 401) {
      callbacks.current.onUnauthorized()
      return
    }
    try {
      const confirmed = await getGroup(id, controller.signal)
      if (!alive.current || version !== generation.current || controller.signal.aborted) return
      callbacks.current.onGroupConfirmed(confirmed)
      callbacks.current.onCheckingAccess(false)
      setAccess('confirmed')
      setState({ status: 'error', error: `${explanation} ${message(error)} Group access is confirmed. Refresh games to review server state before trying again.` })
    } catch (accessError) {
      if (!alive.current || version !== generation.current || controller.signal.aborted) return
      accessFailed(accessError)
    }
  }, [id, accessFailed])

  useEffect(() => {
    const version = ++generation.current
    const controller = new AbortController()
    request.current = controller
    async function load() {
      let checkingAccess = revision > 0
      try {
        if (revision > 0) {
          const confirmed = await getGroup(id, controller.signal)
          if (!alive.current || version !== generation.current || controller.signal.aborted) return
          callbacks.current.onGroupConfirmed(confirmed)
          callbacks.current.onCheckingAccess(false)
          setAccess('confirmed')
          checkingAccess = false
        }
        const page = await gamesHistoryPage(id, undefined, controller.signal)
        if (alive.current && version === generation.current && !controller.signal.aborted) {
          setState({ status: 'ready', ...page })
        }
      } catch (error) {
        if (!alive.current || version !== generation.current || controller.signal.aborted) return
        if (checkingAccess) accessFailed(error)
        else if (error instanceof ApiError && [401, 403, 404].includes(error.status)) await recover(error)
        else setState({ status: 'error', error: `${message(error)} Refresh games to try again.` })
      }
    }
    void load()
    return () => { controller.abort() }
  }, [id, revision, recover, accessFailed])

  const pagePending = useRef(false)
  const [pageStatus, setPageStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const sentinel = useRef<HTMLDivElement>(null)
  const append = useCallback(async () => {
    if (pagePending.current || state.status !== 'ready' || !state.nextCursor) return
    pagePending.current = true
    setPageStatus('loading')
    const version = generation.current
    const controller = new AbortController()
    request.current = controller
    try {
      const page = await gamesHistoryPage(id, state.nextCursor, controller.signal)
      if (!alive.current || version !== generation.current || controller.signal.aborted) return
      setState(previous => {
        const seen = new Set(previous.games?.map(game => game.id.toLowerCase()))
        return { status: 'ready', games: [...(previous.games ?? []), ...page.games.filter(game => !seen.has(game.id.toLowerCase()))], nextCursor: page.nextCursor }
      })
      setPageStatus('idle')
    } catch (error) {
      if (!alive.current || version !== generation.current || controller.signal.aborted) return
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) await recover(error)
      else setPageStatus('error')
    } finally {
      if (version === generation.current) pagePending.current = false
    }
  }, [id, state, recover])
  useEffect(() => {
    if (state.status !== 'ready' || !state.nextCursor || pageStatus !== 'idle' || !sentinel.current) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void append()
    })
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [append, state, pageStatus])

  function refresh() {
    pagePending.current = false
    setPageStatus('idle')
    setRecoveryMessage('')
    request.current?.abort()
    generation.current++
    setState({ status: 'loading' })
    setAccess('checking')
    callbacks.current.onCheckingAccess(true)
    setRevision((value) => value + 1)
  }

  const games = state.games ?? []
  const historyStatus = pageStatus === 'loading' ? 'Weitere Spiele werden geladen…'
    : !state.nextCursor && games.length > 0 ? 'Du hast das Ende der Bibliothek erreicht.' : null
  const recordGame = <WaxSealLink to={`${groupUrl(group.id, 'games')}/new`} symbol="recordGame" size={SEAL_PROMINENT}
    label="Spiel erfassen" caption="Spiel erfassen" style={{ alignSelf: 'flex-start' }} />

  return <>
    {recoveryMessage && access !== 'confirmed' && <Alert severity="error">{recoveryMessage}</Alert>}
    <Box role="tabpanel" id="group-panel-games" aria-labelledby="group-tab-games" tabIndex={0}
      sx={{ '&:focus-visible': { outline: 'none' } }}>
      <Stack component="section" aria-labelledby={`games-${id}`} sx={{ gap: 2 }}>
        {savedPanel && <>
          <ParchmentSheet><Box data-games-panel-focus="" sx={panelFocus}>{recordGame}</Box></ParchmentSheet>
          {savedPanel}
        </>}
        <ParchmentSheet><Stack data-games-panel-focus={savedPanel ? undefined : ''}
          sx={{ gap: 1.5, ...(!savedPanel && panelFocus) }}>
          {!savedPanel && recordGame}
          <Typography component="h3" variant="h5" id={`games-${id}`}>Spielehistorie</Typography>
          {state.status === 'loading' && <Typography role="status">Spielehistorie wird geladen…</Typography>}
          {state.status === 'ready' && games.length === 0 &&
            <Typography>Tamiyo hat noch keine Aufzeichnungen angefertigt. Sobald ihr ein paar Runden gespielt habt, seht ihr hier eure Historie.</Typography>}
          {state.error && <AppThemeProvider><Alert severity="error">{state.error}</Alert></AppThemeProvider>}
          {state.status === 'error' && <Button color="secondary" sx={{ alignSelf: 'flex-start', color: 'text.primary' }}
            onClick={() => leave(refresh)}>Refresh games</Button>}
        </Stack></ParchmentSheet>
        {state.status === 'ready' && <>
          {games.length > 0 && <Stack component="ol" aria-label="Game history" sx={{ listStyle: 'none', p: 0, m: 0, gap: 2, minWidth: 0 }}>
            {games.map(game => <Box component="li" key={game.id} sx={{ minWidth: 0 }}><CompactGameCard game={game} /></Box>)}
          </Stack>}
          {historyStatus && <ParchmentSheet><Typography role="status">{historyStatus}</Typography></ParchmentSheet>}
          {pageStatus === 'error' && <Alert severity="error">Weitere Spiele konnten nicht geladen werden.
            <Button onClick={() => { void append() }}>Erneut versuchen</Button>
          </Alert>}
          {state.nextCursor && <div data-history-sentinel ref={sentinel} aria-hidden="true" style={{ height: 1 }} />}
        </>}
      </Stack>
    </Box>
    {access === 'checking' && <ParchmentSheet><Typography role="status">Checking group access…</Typography></ParchmentSheet>}
    {access === 'error' && <ParchmentSheet><Stack sx={{ gap: 1 }}>
      <AppThemeProvider><Alert severity="error">Group access could not be verified. Refresh games or members to try again.</Alert></AppThemeProvider>
      <Button color="secondary" sx={{ alignSelf: 'flex-start', color: 'text.primary' }}
        onClick={() => leave(refresh)}>Refresh group access</Button>
    </Stack></ParchmentSheet>}
  </>
}
