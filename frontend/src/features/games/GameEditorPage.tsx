import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { ApiError } from '../../shared/http/client'
import { getGame, saveGame, type Game, type GameInput } from './api'
import { getGroup, type GroupDetails } from '../groups/api'
import GameEditor from './GameEditor'
import { EditorHeader } from './EditorHeader'
import { WoodBackdrop } from './WoodBackdrop'
import type { Notice } from '../../app/App'
import { groupUnavailable, groupUrl } from '../groups/groupNavigation'
import { gameUrl, mayManageGame } from './gamePresentation'
import type { CurrentUser } from '../auth/api'
import { playedOnProblem } from './playedOn'
import { forgetHandoff, handoffLive, handoffToken, offerHandoff, readHandoff } from './gameHandoff'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'
import { randomUuid } from '../../app/navigationToken'
import { isRejected, startGame, type StartInput } from './runningGames'
import { runningGameUrl } from './runningGamePresentation'
import { UnconfirmedRequest } from './RunningGameParts'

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
  const [repeatLive] = useState(() => handoffLive(repeatToken))
  useEffect(() => { forgetHandoff(repeatToken) }, [repeatToken])
  const heading = useRef<HTMLHeadingElement>(null)
  const [savedMembers, setSavedMembers] = useState<string[]>([])
  const [group, setGroup] = useState<GroupDetails | null>(null)
  const [game, setGame] = useState<Game | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'denied'>('loading')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [startedId, setStartedId] = useState<string | null>(null)
  // #581: a sent start whose outcome is unknown. Its key always returns the first lineup, so only this exact request may be repeated.
  const [openStart, setOpenStart] = useState<{ key: string; input: StartInput } | null>(null)
  const sending = useRef(false)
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
  useEffect(() => { if (startedId) void callbacks.current.navigate(runningGameUrl(groupId, startedId), { replace: true, state: null }) }, [startedId, groupId])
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
  async function begin(request: { key: string; input: StartInput }) {
    const signal = controller.current?.signal
    if (!group || !signal || signal.aborted || sending.current) return
    sending.current = true
    setBusy(true)
    setWriteError('')
    try {
      const running = await startGame(groupId, request.input, request.key, signal)
      if (!signal.aborted) setStartedId(running.id)
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ApiError && error.status === 401) { callbacks.current.onUnauthorized(); return }
      if (isRejected(error)) {
        setOpenStart(null)
        setWriteError('Der Server hat die Angaben abgelehnt. Bitte Spieler und Decks prüfen.')
        return
      }
      setOpenStart(request)
      if (error instanceof ApiError && [403, 404].includes(error.status)) {
        try { await getGroup(groupId, signal) }
        catch (accessError) {
          if (signal.aborted || !(accessError instanceof ApiError)) return
          if (accessError.status === 401) callbacks.current.onUnauthorized()
          else if ([403, 404].includes(accessError.status)) accessLost()
        }
      }
    } finally {
      sending.current = false
      if (!signal.aborted) setBusy(false)
    }
  }
  // Visible text stays short; screen readers still hear the page purpose before the group name.
  const header = <>
    <EditorHeader heading={heading} back={gameId ? gameUrl(groupId, gameId) : groupUrl(groupId, 'games')} backLabel={gameId ? 'Zurück zum Spiel' : 'Zur Spielehistorie'}>
      {gameId ? 'Spiel bearbeiten' : group ? <><Box component="span" sx={visuallyHidden}>Spiel erfassen:</Box>{' '}{group.name}</> : 'Spiel erfassen'}
    </EditorHeader>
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
      busy={busy} completed={completed || startedId !== null} writeError={writeError} playedOnWriteError={dateError} onSubmit={input => { void write(input) }}
      start={gameId ? undefined : { initial: repeatLive, onStart: input => { void begin({ key: randomUuid(), input }) } }}
      unconfirmed={openStart && <UnconfirmedRequest id="game-unconfirmed" title="Start nicht bestätigt" busy={busy} onRetry={() => { void begin(openStart) }}>
        Dabei entsteht keine zweite Partie.</UnconfirmedRequest>}
      onAccessError={error => { const signal = controller.current?.signal; if (signal) void failed(error, signal) }} />}
  </Stack>
}
