import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Box, Button, Stack, Typography } from '@mui/material'
import { CommanderSignet, CommanderText } from '../../shared/ui/CommanderSignet'
import { ParchmentCard } from '../../shared/ui/ParchmentCard'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'
import { StoneBackdrop } from '../../shared/ui/StoneBackdrop'
import { SEAL_PROMINENT, WaxSealButton } from '../../shared/ui/WaxSealButton'
import type { Notice } from '../../app/App'
import type { CurrentUser } from '../auth/api'
import type { GroupDetails } from '../groups/api'
import { groupUrl } from '../groups/groupNavigation'
import { publicName, sameId } from './gamePresentation'
import { CancelGameDialog, ClosedRunningGame, GameMessage, PlayedTime, RunningGameStatus, StaleHint, UnconfirmedRequest } from './RunningGameParts'
import { deadlineLabel, durationLabel, isMember, measurable, momentLabel, notMeasured, peopleOf, playedMillis, rangeLabel, runningGameResultUrl, starterName, unmeasured, unconfirmedSteps, useNow } from './runningGamePresentation'
import { isOpen, type RunningGame, type RunningGameStep } from './runningGames'
import { useRunningGame } from './useRunningGame'
import { useRunningGameStep } from './useRunningGameStep'

export default function RunningGamePage({ currentUser, onUnauthorized, onNotice }: {
  currentUser: CurrentUser
  onUnauthorized: () => void
  onNotice: (notice: Notice) => void
}) {
  const { groupId = '', runningGameId = '' } = useParams()
  const navigate = useNavigate()
  const running = useRunningGame({ groupId, id: runningGameId, paused: false, onUnauthorized, onNotice })
  const { view } = running
  const heading = useRef<HTMLHeadingElement>(null)
  const [confirm, setConfirm] = useState(false)
  // The sheet rolls up before the page leaves (#462).
  const rolledUp = useRef<(() => void) | null>(null)
  const { step, busy, unconfirmed, moved } = useRunningGameStep(running, onUnauthorized)
  const ready = view.status === 'ready' ? view : null
  const now = useNow(ready !== null)
  useEffect(() => { if (view.status !== 'loading') heading.current?.focus() }, [view.status])

  async function perform(kind: RunningGameStep, exited?: Promise<void>) {
    const game = await step(kind)
    if (!game) return
    if (kind === 'stop' && game.state === 'AWAITING_RESULT') void navigate(runningGameResultUrl(groupId, game.id))
    if (kind === 'cancel' && game.state === 'CANCELLED') {
      await exited
      onNotice({ kind: 'success', message: 'Partie abgebrochen. Sie wurde nicht gespeichert.' })
      void navigate(groupUrl(groupId, 'games'), { replace: true, state: null })
    }
  }
  function cancel() {
    const exited = new Promise<void>(resolve => { rolledUp.current = resolve })
    setConfirm(false)
    void perform('cancel', exited)
  }

  const mine = ready !== null && sameId(ready.game.starterId, currentUser.id)
  return <Stack component="section" aria-labelledby="running-game-heading" sx={{ gap: 2, minWidth: 0, maxWidth: 720, width: '100%', mx: 'auto', overflowWrap: 'break-word' }}>
    <StoneBackdrop />
    <ParchmentSheet><Stack sx={{ gap: 1.5, minWidth: 0 }}>
      <Button component={Link} to={groupUrl(groupId, 'games')} color="secondary" sx={{ alignSelf: 'flex-start', minHeight: 44, px: 1, ml: -1 }}>Zu den Spielen</Button>
      <Box sx={{ minWidth: 0 }}>
        <Typography component="h2" variant="h4" id="running-game-heading" ref={heading} tabIndex={-1} sx={{ fontSize: { xs: '1.75rem', sm: undefined } }}>Laufendes Spiel</Typography>
        {ready && <Typography sx={{ color: 'text.secondary' }}>{ready.group.name}</Typography>}
      </Box>
      {view.status === 'loading' && <Typography role="status">Gruppenberechtigung und Partie werden geprüft…</Typography>}
      {view.status === 'missing' && <Typography role="status">Diese Partie ist nicht verfügbar.</Typography>}
    </Stack></ParchmentSheet>
    {view.status === 'error' && <GameMessage title="Partie nicht geladen" severity="error" alert
      actions={<Button variant="outlined" color="secondary" onClick={running.retry}>Erneut versuchen</Button>}>
      Die Berechtigung oder die Partie konnte nicht geprüft werden.
    </GameMessage>}
    {ready && running.stale && !unconfirmed && <StaleHint onRetry={running.retry} />}
    {ready && moved && isOpen(ready.game) && <GameMessage id="running-game-moved" title="Stand geändert" alert>
      Die Partie wurde auf einem anderen Gerät geändert. Du siehst jetzt den aktuellen Stand.
    </GameMessage>}
    {ready && !isOpen(ready.game) && <ClosedRunningGame game={ready.game} />}
    {ready && isOpen(ready.game) && <>
      <Status game={ready.game} group={ready.group} now={now} />
      <Lineup game={ready.game} group={ready.group} />
      {mine && unconfirmed ? <UnconfirmedRequest id="running-game-unconfirmed" title={unconfirmedSteps[unconfirmed].title} busy={busy !== null}
        onRetry={() => { void perform(unconfirmed) }}>{unconfirmedSteps[unconfirmed].text}</UnconfirmedRequest>
        : <ParchmentSheet>{mine
          ? <Stack sx={{ gap: 1.5, alignItems: 'stretch', '& .MuiButton-root': { minHeight: 48 }, '& > button:first-of-type': { alignSelf: 'center' } }}>
            {ready.game.state === 'RUNNING'
              ? <WaxSealButton symbol="recordGame" label="Beenden & Ergebnis eintragen" caption="Beenden & Ergebnis eintragen" size={SEAL_PROMINENT}
                busy={busy === 'stop'} disabled={busy !== null} onClick={() => { void perform('stop') }} />
              : <WaxSealButton symbol="recordGame" label="Ergebnis eintragen" caption="Ergebnis eintragen" size={SEAL_PROMINENT} disabled={busy !== null}
                onClick={() => { void navigate(runningGameResultUrl(groupId, ready.game.id)) }} />}
            {ready.game.state === 'AWAITING_RESULT' && measurable(ready.game, now) && <Button variant="outlined" color="secondary" disabled={busy !== null}
              onClick={() => { void perform('resume') }}>{busy === 'resume' ? 'Wird fortgesetzt…' : 'Weiterspielen'}</Button>}
            <Button id="running-game-cancel" variant="outlined" color="secondary" disabled={busy !== null} onClick={() => setConfirm(true)}>
              {busy === 'cancel' ? 'Wird abgebrochen…' : 'Partie abbrechen'}</Button>
          </Stack>
          : <Typography sx={{ textAlign: 'center' }}>Nur {starterName(ready.game, peopleOf(ready.group, ready.game.participants))} kann diese Partie beenden.</Typography>}
        </ParchmentSheet>}
    </>}
    <CancelGameDialog open={confirm && mine && ready !== null && isOpen(ready.game)} onClose={() => setConfirm(false)} onConfirm={cancel}
      onExited={() => {
        if (rolledUp.current) { rolledUp.current(); rolledUp.current = null }
        else document.getElementById('running-game-cancel')?.focus()
      }} />
  </Stack>
}

function Status({ game, group, now }: { game: RunningGame; group: GroupDetails; now: number }) {
  const moment = game.state === 'RUNNING' ? `seit ${momentLabel(game.startedAt, now)}` : rangeLabel(game.startedAt, game.endedAt!, now)
  const open = unmeasured(game, now)
  return <ParchmentSheet><Stack component="section" aria-label="Spielzeit" sx={{ alignItems: 'center', gap: 0.75, textAlign: 'center' }}>
    <RunningGameStatus game={game} />
    <PlayedTime caption={<>{moment} · Gestartet von {starterName(game, peopleOf(group, game.participants))}</>}>
      {open ? notMeasured : durationLabel(playedMillis(game, now))}
    </PlayedTime>
    {open && <Typography sx={{ fontWeight: 600 }}>{deadlineLabel(game)}</Typography>}
  </Stack></ParchmentSheet>
}

function Lineup({ game, group }: { game: RunningGame; group: GroupDetails }) {
  const people = peopleOf(group, game.participants)
  return <ParchmentCard sx={{ px: 2, py: 0.5 }}>
    <Stack component="ol" aria-label="Spieler und Decks" sx={{ listStyle: 'none', m: 0, p: 0, minWidth: 0 }}>
      {game.participants.map(seat => <Box component="li" key={seat.userId} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.5, minWidth: 0,
        '& + li': { borderTop: '1px solid', borderColor: 'divider' } }}>
        <Typography component="span" sx={{ fontWeight: 700, minWidth: 16 }}>
          <Box component="span" sx={hidden}>Startplatz </Box>{seat.startPosition}
        </Typography>
        <CommanderSignet deck={seat.deck ?? undefined} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="h3" sx={{ fontWeight: 700, fontSize: '1.0625rem' }}>{publicName(seat, people)}</Typography>
          {seat.deck ? <CommanderText deck={seat.deck} regular /> : <>
            <Typography>Beim Start: {seat.startedCommanders.join(' / ')}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>Deck gelöscht</Typography>
          </>}
          {!isMember(group, seat.userId) && <Typography variant="body2" sx={{ color: 'text.secondary' }}>Ehemaliges Mitglied</Typography>}
        </Box>
      </Box>)}
    </Stack>
  </ParchmentCard>
}

const hidden = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const
