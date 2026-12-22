import { useContext, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { Box, Button, FormControlLabel, Stack, Switch, Typography } from '@mui/material'
import type { Notice } from '../../app/App'
import { EditorLeave } from '../../app/editorGuard'
import { randomUuid } from '../../app/navigationToken'
import { ApiError } from '../../shared/http/client'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'
import type { CurrentUser } from '../auth/api'
import type { GroupDetails } from '../groups/api'
import { groupUrl } from '../groups/groupNavigation'
import type { GameInput } from './api'
import { EditorHeader } from './EditorHeader'
import GameEditor from './GameEditor'
import { offerHandoff } from './gameHandoff'
import { publicName, sameId } from './gamePresentation'
import { playedOnProblem } from './playedOn'
import { CancelGameDialog, ClosedRunningGame, GameMessage, UnconfirmedRequest } from './RunningGameParts'
import { durationLabel, isMember, measurable, notMeasured, peopleOf, rangeLabel, runningGameUrl, unconfirmedSteps, useNow } from './runningGamePresentation'
import { DeckConflictError, isOpen, isRejected, saveRunningGameResult, type DeckConflict, type ResultInput, type RunningGame, type RunningGameStep } from './runningGames'
import { useRollUp } from './useRollUp'
import { useRunningGame } from './useRunningGame'
import { useRunningGameStep } from './useRunningGameStep'
import { WoodBackdrop } from './WoodBackdrop'

type ResultRequest = { key: string; input: ResultInput }

/** The result form of a stopped running game (#581), for its starter only. */
export default function RunningGameResultPage({ currentUser, onUnauthorized, onNotice }: {
  currentUser: CurrentUser
  onUnauthorized: () => void
  onNotice: (notice: Notice) => void
}) {
  const { groupId = '', runningGameId = '' } = useParams()
  const navigate = useNavigate()
  const leave = useContext(EditorLeave)
  const [saving, setSaving] = useState(false)
  // A sent result whose outcome is unknown. Its key returns the first result, so only this exact request may be repeated.
  const [openResult, setOpenResult] = useState<ResultRequest | null>(null)
  const running = useRunningGame({ groupId, id: runningGameId, paused: saving || openResult !== null, onUnauthorized, onNotice })
  const { step, busy, unconfirmed: openStep } = useRunningGameStep(running, onUnauthorized)
  const { view } = running
  const ready = view.status === 'ready' ? view : null
  const [discardDuration, setDiscardDuration] = useState(false)
  const [conflicts, setConflicts] = useState<{ request: ResultInput; decks: DeckConflict[] } | null>(null)
  const [writeError, setWriteError] = useState('')
  const [dateError, setDateError] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const rollUp = useRollUp()
  const pending = useRef(false)
  // The editor releases its guard with `completed`; only then may the page leave.
  const [destination, setDestination] = useState<{ to: string; state: object | null } | null>(null)
  const go = useRef(navigate)
  useEffect(() => { go.current = navigate })
  useEffect(() => { if (destination) void go.current(destination.to, { replace: true, state: destination.state }) }, [destination])
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (view.status !== 'loading') heading.current?.focus() }, [view.status])

  const mine = ready !== null && sameId(ready.game.starterId, currentUser.id)
  const lost = ready?.game.participants.filter(seat => seat.deck === null && !isMember(ready.group, seat.userId)) ?? []
  // Once open, the form stays through newer states, so nothing entered is lost without need.
  const [opened, setOpened] = useState(false)
  if (!opened && mine && ready.game.state === 'AWAITING_RESULT' && !lost.length) setOpened(true)

  async function send(request: ResultRequest) {
    const signal = running.signal()
    if (pending.current || !signal || signal.aborted) return
    pending.current = true
    setSaving(true)
    setWriteError('')
    setDateError('')
    try {
      await saveRunningGameResult(groupId, runningGameId, request.input, request.key, signal)
      if (signal.aborted) return
      const memberIds = request.input.game.participants.map(participant => participant.userId)
      setDestination({ to: groupUrl(groupId, 'games'), state: { gameSaved: offerHandoff({ kind: 'saved', userId: currentUser.id, groupId, memberIds, live: true }) } })
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ApiError && error.status === 401) { onUnauthorized(); return }
      if (!isRejected(error)) {
        setOpenResult(request)
        if (error instanceof ApiError && [403, 404].includes(error.status)) await running.read()
        return
      }
      setOpenResult(null)
      if (error instanceof DeckConflictError) {
        // The cards show the current decks behind the dialog.
        const read = await running.read()
        if (signal.aborted) return
        // A replacement whose player has left meanwhile is no decision: the form takes it back by itself.
        const left = read && error.conflicts.some(conflict => conflict.reason === 'DECK_NOT_ELIGIBLE' && !isMember(read.group, conflict.userId))
        if (left) setWriteError('Nicht gespeichert: Ein Spieler ist nicht mehr in der Gruppe. Prüfe die Decks und speichere erneut.')
        else setConflicts({ request: request.input, decks: error.conflicts })
      } else if (error.status === 400) {
        const problem = playedOnProblem(error.code)
        if (problem) setDateError(problem)
        else setWriteError('Der Server hat die Angaben abgelehnt. Bitte Eingaben prüfen.')
      } else {
        const read = await running.read()
        if (!signal.aborted) setWriteError(`Nicht gespeichert: Die Partie wurde auf einem anderen Gerät geändert. ${read
          ? 'Du siehst jetzt den aktuellen Stand. Prüfe deine Eingaben und speichere erneut.' : 'Der aktuelle Stand konnte nicht geladen werden. Speichere erneut.'}`)
      }
    } finally {
      pending.current = false
      if (!signal.aborted) setSaving(false)
    }
  }
  function save(game: GameInput, version?: number) {
    if (!ready) return
    void send({ key: randomUuid(), input: { version: version ?? ready.game.version, game,
      ...(discardDuration && ready.game.durationMillis !== null ? { discardDuration: true as const } : {}) } })
  }
  /** Confirms the refused request itself: with its version, so a state that arrived meanwhile is never saved unseen. */
  function confirmDecks() {
    if (!conflicts) return
    setConflicts(null)
    void send({ key: randomUuid(), input: { ...conflicts.request,
      confirmedDecks: conflicts.decks.map(({ deckId, deckRevision }) => ({ deckId, deckRevision: deckRevision! })) } })
  }

  async function perform(kind: RunningGameStep, exited?: Promise<void>) {
    const game = await step(kind)
    if (!game) return
    if (kind === 'resume') setDestination({ to: runningGameUrl(groupId, game.id), state: null })
    if (kind === 'cancel') {
      await exited
      if (running.signal()?.aborted) return
      onNotice({ kind: 'success', message: 'Partie abgebrochen. Sie wurde nicht gespeichert.' })
      setDestination({ to: groupUrl(groupId, 'games'), state: null })
    }
  }

  const openGame = ready !== null && isOpen(ready.game)
  if (ready && openGame && (!mine || (!opened && ready.game.state === 'RUNNING'))) return <Navigate to={runningGameUrl(groupId, runningGameId)} replace />
  const form = ready !== null && mine && openGame && !lost.length
  const header = <EditorHeader heading={heading} back={openGame || !ready ? runningGameUrl(groupId, runningGameId) : groupUrl(groupId, 'games')}
    backLabel={openGame || !ready ? 'Zurück zum laufenden Spiel' : 'Zu den Spielen'}>Ergebnis eintragen</EditorHeader>
  const stepRequest = openStep && <UnconfirmedRequest inline id="running-game-unconfirmed" title={unconfirmedSteps[openStep].title} busy={busy !== null}
    onRetry={() => { void perform(openStep) }}>{unconfirmedSteps[openStep].text}</UnconfirmedRequest>
  return <Stack component="section" aria-labelledby="game-editor-heading" sx={{ gap: 2, maxWidth: 720, width: '100%', mx: 'auto', minWidth: 0 }}>
    <WoodBackdrop />
    {!form && <ParchmentSheet>{header}
      {view.status === 'loading' && <Typography role="status" sx={{ mt: 1 }}>Gruppenberechtigung und Partie werden geprüft…</Typography>}
      {view.status === 'missing' && <Typography role="status" sx={{ mt: 1 }}>Diese Partie ist nicht verfügbar.</Typography>}
    </ParchmentSheet>}
    {view.status === 'error' && <GameMessage title="Partie nicht geladen" severity="error" alert
      actions={<Button variant="outlined" color="secondary" onClick={running.retry}>Erneut versuchen</Button>}>
      Die Berechtigung oder die Partie konnte nicht geprüft werden.
    </GameMessage>}
    {ready && !openGame && !destination && <ClosedRunningGame game={ready.game} entries={opened} />}
    {ready && openGame && lost.length > 0 && (stepRequest ? <ParchmentSheet>{stepRequest}</ParchmentSheet>
      : <GameMessage title="Diese Partie lässt sich nicht speichern" severity="warning" alert
        actions={<Button id="running-game-cancel" variant="contained" disabled={busy !== null} onClick={() => setConfirmCancel(true)}>
          {busy === 'cancel' ? 'Wird abgebrochen…' : 'Partie abbrechen'}</Button>}>
        {lostText(ready.game, ready.group, lost.map(seat => seat.userId))}
      </GameMessage>)}
    {form && <GameEditor header={header} group={ready.group} game={null} currentUserId={currentUser.id} busy={saving || busy !== null} completed={destination !== null}
      writeError={writeError} playedOnWriteError={dateError} onSubmit={save}
      onAccessError={error => { if (error instanceof ApiError && error.status === 401) onUnauthorized(); else void running.read() }}
      running={{
        game: ready.game, changed: discardDuration, paused: ready.game.state !== 'AWAITING_RESULT',
        time: stepRequest ?? <TimeSheet game={ready.game} discard={discardDuration} disabled={saving || openResult !== null || busy !== null} busy={busy}
          onDiscard={setDiscardDuration} onStop={() => { void perform('stop') }} onResume={() => leave(() => { void perform('resume') })} />,
        conflicts: conflicts?.decks ?? null, onDismissConflicts: () => setConflicts(null), onConfirmDecks: confirmDecks,
      }}
      unconfirmed={openResult && <UnconfirmedRequest id="game-unconfirmed" title="Speichern nicht bestätigt" busy={saving} onRetry={() => { void send(openResult) }}>
        Dabei entsteht kein zweites Spiel.</UnconfirmedRequest>} />}
    <CancelGameDialog open={confirmCancel && lost.length > 0} onClose={() => setConfirmCancel(false)}
      onConfirm={() => {
        setConfirmCancel(false)
        void perform('cancel', rollUp.wait())
      }}
      onExited={() => {
        if (!rollUp.exited()) document.getElementById('running-game-cancel')?.focus()
      }} />
  </Stack>
}

function lostText(game: RunningGame, group: GroupDetails, userIds: string[]) {
  const people = peopleOf(group, game.participants)
  const names = game.participants.filter(seat => userIds.includes(seat.userId)).map(seat => publicName(seat, people))
  const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names.at(-1)} sind nicht mehr in der Gruppe, und ihre Decks wurden gelöscht.`
    : `${names[0]} ist nicht mehr in der Gruppe, und das Deck wurde gelöscht.`
  return `${who} Du kannst die Partie nur abbrechen.`
}

/** The stopped time with its options; also the way back if the game was resumed on another device meanwhile. */
function TimeSheet({ game, discard, disabled, busy, onDiscard, onStop, onResume }: {
  game: RunningGame; discard: boolean; disabled: boolean; busy: RunningGameStep | null
  onDiscard: (discard: boolean) => void; onStop: () => void; onResume: () => void
}) {
  const now = useNow()
  if (game.state === 'RUNNING') {
    return <GameMessage inline title="Die Partie läuft wieder" severity="warning" alert
      actions={<Button variant="contained" disabled={disabled} onClick={onStop}>{busy === 'stop' ? 'Wird beendet…' : 'Beenden & Ergebnis eintragen'}</Button>}>
      Sie wurde auf einem anderen Gerät fortgesetzt. Deine Eingaben bleiben hier erhalten.
    </GameMessage>
  }
  if (game.durationMillis === null) {
    return <Box role="group" aria-label="Spielzeit" sx={{ textAlign: 'center' }}>
      <Typography sx={{ fontWeight: 700, fontSize: '1.2rem' }}>{notMeasured}</Typography>
      <Typography sx={{ color: 'text.secondary' }}>Die Partie wird ohne Dauer gespeichert.</Typography>
    </Box>
  }
  return <Stack role="group" aria-label="Spielzeit" sx={{ gap: 1 }}>
    <Typography sx={{ fontWeight: 700, fontSize: '1.2rem', textAlign: 'center' }}>{rangeLabel(game.startedAt, game.endedAt!, now)} · {durationLabel(game.durationMillis)}</Typography>
    <FormControlLabel labelPlacement="start" label="Spielzeit speichern" disabled={disabled} sx={{ m: 0, justifyContent: 'space-between' }}
      control={<Switch checked={!discard} onChange={event => onDiscard(!event.target.checked)} />} />
    {measurable(game, now) && <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 1, pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
      <Typography sx={{ color: 'text.secondary' }}>Zu früh beendet?</Typography>
      <Button color="secondary" disabled={disabled} onClick={onResume} sx={{ textDecoration: 'underline', mr: -1, px: 1 }}>{busy === 'resume' ? 'Wird fortgesetzt…' : 'Weiterspielen'}</Button>
    </Box>}
  </Stack>
}
