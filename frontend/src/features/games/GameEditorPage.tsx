import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { Alert, Box, Button, IconButton, Stack, Typography } from '@mui/material'
import { ApiError } from '../../shared/http/client'
import { getGame, saveGame, type Game, type GameInput } from './api'
import { getGroup, type GroupDetails } from '../groups/api'
import GameEditor from './GameEditor'
import { WoodBackdrop } from './WoodBackdrop'
import type { Notice } from '../../app/App'
import { groupUnavailable, groupUrl } from '../groups/groupNavigation'
import { gameUrl, mayManageGame } from './gamePresentation'
import type { CurrentUser } from '../auth/api'
import { playedOnProblem } from './playedOn'
import { forgetHandoff, handoffToken, offerHandoff, readHandoff } from './gameHandoff'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'

const visuallyHidden = { position: 'absolute', width: '1px', height: '1px', margin: '-1px', p: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 } as const
const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default function GameEditorPage({ currentUser, onUnauthorized, onNotice }: {
  currentUser: CurrentUser
  onUnauthorized: () => void
  onNotice: (notice: Notice) => void
}) {
  const { groupId = '', gameId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  // "Noch ein Spiel – gleiche Spieler" carries member IDs once; reload/Back start blank.
  const [repeatToken] = useState(() => gameId ? undefined : handoffToken(location.state, 'repeatGame'))
  const [repeatMembers] = useState(() => readHandoff(repeatToken, 'repeat', currentUser.id, groupId))
  useEffect(() => { forgetHandoff(repeatToken) }, [repeatToken])
  const heading = useRef<HTMLHeadingElement>(null)
  const [savedMembers, setSavedMembers] = useState<string[]>([])
  const [group, setGroup] = useState<GroupDetails | null>(null)
  const [game, setGame] = useState<Game | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'denied'>('loading')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [writeError, setWriteError] = useState('')
  const [dateError, setDateError] = useState('')
  const controller = useRef<AbortController | null>(null)
  const callbacks = useRef({ onUnauthorized, onNotice, navigate })
  useEffect(() => { callbacks.current = { onUnauthorized, onNotice, navigate } })
  const accessLost = useCallback(() => {
    setGroup(null)
    setGame(null)
    callbacks.current.onNotice({ kind: 'error', message: groupUnavailable })
    void callbacks.current.navigate('/playgroups', { replace: true, state: null })
  }, [])
  const failed = useCallback(async (error: unknown, signal: AbortSignal) => {
    if (signal.aborted) return
    if (error instanceof ApiError && error.status === 401) { callbacks.current.onUnauthorized(); return }
    if (error instanceof ApiError && error.status === 404 && !gameId) { accessLost(); return }
    if (error instanceof ApiError && error.status === 403) {
      try { await getGroup(groupId, signal) }
      catch (checkError) {
        if (signal.aborted) return
        if (checkError instanceof ApiError && [403, 404].includes(checkError.status)) { accessLost(); return }
        if (checkError instanceof ApiError && checkError.status === 401) { callbacks.current.onUnauthorized(); return }
      }
    }
    if (!signal.aborted) {
      setGroup(null)
      setGame(null)
      setStatus('error')
    }
  }, [groupId, gameId, accessLost])
  useEffect(() => {
    const request = new AbortController()
    controller.current = request
    async function load() {
      if (!validId.test(groupId) || (gameId && !validId.test(gameId))) { accessLost(); return }
      let freshGroup: GroupDetails
      try {
        freshGroup = await getGroup(groupId, request.signal)
      } catch (error) {
        if (!request.signal.aborted && error instanceof ApiError && [403, 404].includes(error.status)) accessLost()
        else await failed(error, request.signal)
        return
      }
      try {
        if (request.signal.aborted) return
        const freshGame = gameId ? await getGame(groupId, gameId, request.signal) : null
        if (request.signal.aborted) return
        if (freshGame && !mayManageGame(freshGroup, freshGame, currentUser.id)) {
          setStatus('denied')
          return
        }
        setGroup(freshGroup)
        setGame(freshGame)
        setStatus('ready')
      } catch (error) { await failed(error, request.signal) }
    }
    void load()
    return () => request.abort()
  }, [groupId, gameId, revision, accessLost, failed, currentUser.id])

  // The child's layout effect releases its guard only after an acknowledged save.
  // Navigate after that commit so ordinary links and POP never bypass dirty drafts.
  useEffect(() => {
    if (!completed) return
    const token = offerHandoff({ kind: 'saved', userId: currentUser.id, groupId, memberIds: savedMembers })
    void callbacks.current.navigate(groupUrl(groupId, 'games'), { replace: true, state: { gameSaved: token } })
  }, [completed, groupId, currentUser.id, savedMembers])
  // A new game focuses its player section itself (#469); editing an existing game keeps the heading focus.
  useEffect(() => { if (status === 'ready' && gameId) heading.current?.focus() }, [status, gameId])

  async function write(input: GameInput) {
    const signal = controller.current?.signal
    if (!group || !signal || signal.aborted || busy) return
    setBusy(true)
    setWriteError('')
    setDateError('')
    try {
      await saveGame(groupId, input, gameId, signal)
      if (signal.aborted) return
      setSavedMembers(input.participants.map(participant => participant.userId))
      setCompleted(true)
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ApiError && error.status === 401) callbacks.current.onUnauthorized()
      else if (error instanceof ApiError && error.status === 403) await failed(error, signal)
      else if (error instanceof ApiError && error.status === 400 && playedOnProblem(error.code)) setDateError(playedOnProblem(error.code))
      else setWriteError(error instanceof ApiError && error.status === 400
        ? 'Der Server hat die Angaben abgelehnt. Bitte Eingaben prüfen.'
        : 'Der Speichervorgang wurde nicht bestätigt und könnte bereits gespeichert worden sein. Prüfe die Spielehistorie vor einem erneuten Versuch.')
    } finally { if (!signal.aborted) setBusy(false) }
  }
  // Visible text stays short; screen readers still hear the page purpose before the group name.
  const header = <>
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1, display: 'grid', gridTemplateColumns: '48px minmax(0, 1fr) 48px' }}>
      <IconButton component={Link} to={gameId ? gameUrl(groupId, gameId) : groupUrl(groupId, 'games')} aria-label={gameId ? 'Zurück zum Spiel' : 'Zur Spielehistorie'}
        sx={{ width: 48, height: 48, flexShrink: 0, '&.Mui-focusVisible, &:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 } }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      </IconButton>
      <Typography component="h2" variant="h5" id="game-editor-heading" ref={heading} tabIndex={-1}
        sx={{ position: 'relative', minWidth: 0, overflowWrap: 'break-word', fontWeight: 700, justifySelf: 'center', maxWidth: '100%', fontSize: { xs: '1.25rem', sm: '1.5rem' }, textAlign: 'center', '&:focus': { outline: '2px solid', outlineColor: 'interaction.focus', outlineOffset: 3 } }}>
        {gameId ? 'Spiel bearbeiten' : group ? <><Box component="span" sx={visuallyHidden}>Spiel erfassen:</Box>{' '}{group.name}</> : 'Spiel erfassen'}
      </Typography>
    </Stack>
    {gameId && group && <Typography sx={{ mt: 1, color: 'text.secondary', overflowWrap: 'break-word', textAlign: 'center' }}>{group.name}</Typography>}
  </>
  return <Stack component="section" aria-labelledby="game-editor-heading" sx={{ gap: 2, maxWidth: 720, width: '100%', mx: 'auto', minWidth: 0 }}>
    <WoodBackdrop />
    {status !== 'ready' && <ParchmentSheet>{header}</ParchmentSheet>}
    {status === 'denied' && <Alert severity="warning">Dieses Spiel kann nicht bearbeitet werden.</Alert>}
    {status === 'loading' && <ParchmentSheet><Typography role="status">Gruppenberechtigung wird geprüft…</Typography></ParchmentSheet>}
    {status === 'error' && <><Alert severity="error">Die Berechtigung oder das Spiel konnte nicht geprüft werden.</Alert>
      <Button onClick={() => { setStatus('loading'); setRevision(value => value + 1) }}>Erneut versuchen</Button></>}
    {status === 'ready' && group && <GameEditor header={header} group={group} game={game} entry={!gameId} currentUserId={currentUser.id} initialMembers={repeatMembers}
      busy={busy} completed={completed} writeError={writeError} playedOnWriteError={dateError} onSubmit={input => { void write(input) }}
      onAccessError={error => { const signal = controller.current?.signal; if (signal) void failed(error, signal) }} />}
  </Stack>
}
