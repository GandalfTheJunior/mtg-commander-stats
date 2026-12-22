import { useCallback, useEffect, useRef, useState } from 'react'
import { Box, Button, CardActionArea, Stack, Typography } from '@mui/material'
import { Link } from 'react-router'
import { ApiError } from '../../shared/http/client'
import { ParchmentCard } from '../../shared/ui/ParchmentCard'
import { ParchmentHeading } from '../../shared/ui/ParchmentHeading'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'
import { parchmentPress } from '../../shared/ui/parchmentSx'
import { getGroup, type GroupDetails } from '../groups/api'
import { publicName } from './gamePresentation'
import { RunningGameStatus } from './RunningGameParts'
import { listRunningGames, type RunningGame } from './runningGames'
import { deadlineLabel, durationLabel, momentLabel, notMeasured, peopleOf, playedMillis, runningGameUrl, sortRunningGames, starterName, unmeasured, useNow } from './runningGamePresentation'
import { useForeground } from './useForeground'

/** The card's own line: "seit 19:00 · 1 Std. 25 Min." while it runs, "gestern, 19:00 · 2 Std. 10 Min." afterwards. */
function timeLabel(game: RunningGame, now: number) {
  const start = momentLabel(game.startedAt, now)
  const since = game.state === 'RUNNING' ? `seit ${start}` : start
  return unmeasured(game, now) ? since : `${since} · ${durationLabel(playedMillis(game, now))}`
}

export function RunningGameCard({ game, group, now }: { game: RunningGame; group: GroupDetails; now: number }) {
  const people = peopleOf(group, game.participants)
  return <ParchmentCard component="article">
    <CardActionArea component={Link} to={runningGameUrl(group.id, game.id)}
      sx={{ ...parchmentPress, p: 2, display: 'flex', gap: 1, justifyContent: 'flex-start', color: 'text.primary', textDecoration: 'none',
        '&.Mui-focusVisible, &:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -3 } }}>
      <Stack component="span" sx={{ gap: 0.5, flex: 1, minWidth: 0, overflowWrap: 'break-word', textAlign: 'left' }}>
        {/* The spaces between the lines separate the words of the link's accessible name (#354). */}
        <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, rowGap: 0.5 }}>
          <RunningGameStatus game={game} />{' '}
          <Typography component="span" sx={{ fontWeight: 700 }}>{timeLabel(game, now)}</Typography>
        </Box>{' '}
        <Typography component="span">{game.participants.map(seat => publicName(seat, people)).join(', ')}</Typography>{' '}
        <Typography component="span" variant="body2" sx={{ color: 'text.secondary' }}>Gestartet von {starterName(game, people)}</Typography>{' '}
        {unmeasured(game, now) && <Box component="span" sx={{ display: 'block', mt: 1, pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
          <Typography component="span" sx={{ display: 'block', fontWeight: 700 }}>{notMeasured}</Typography>{' '}
          <Typography component="span" variant="body2" sx={{ display: 'block', color: 'text.secondary', fontWeight: 600 }}>{deadlineLabel(game)}</Typography>
        </Box>}
      </Stack>
      <Box component="span" aria-hidden="true" sx={{ color: 'text.secondary', fontSize: 24 }}>›</Box>
    </CardActionArea>
  </ParchmentCard>
}

/**
 * "Laufende Spiele" on Overview and Games (#581): nothing while loading or without open games. Its failure stays within
 * the section, and a failed later read keeps the known games.
 */
export function RunningGames({ group, currentUserId, onAccessError }: {
  group: GroupDetails; currentUserId: string; onAccessError: (error: unknown) => void
}) {
  const groupId = group.id
  const [games, setGames] = useState<RunningGame[]>([])
  const [failed, setFailed] = useState(false)
  const accessError = useRef(onAccessError)
  useEffect(() => { accessError.current = onAccessError })
  const request = useRef<AbortController | null>(null)
  const load = useCallback(async () => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    try {
      const loaded = await listRunningGames(groupId, controller.signal)
      if (controller.signal.aborted) return
      setGames(loaded)
      setFailed(false)
    } catch (error) {
      if (controller.signal.aborted) return
      let reason = error
      if (error instanceof ApiError && [403, 404].includes(error.status)) {
        // Only a fresh membership read proves a lost group; otherwise the failure stays within this section.
        try { await getGroup(groupId, controller.signal); reason = null }
        catch (accessFailure) { reason = accessFailure }
        if (controller.signal.aborted) return
      }
      if (reason instanceof ApiError && [401, 403, 404].includes(reason.status)) accessError.current(reason)
      else setFailed(true)
    }
  }, [groupId])
  useEffect(() => {
    void Promise.resolve().then(load)
    return () => request.current?.abort()
  }, [load])
  useForeground(() => { void load() })
  const now = useNow(games.length > 0)
  if (!games.length && !failed) return null
  return <Stack component="section" aria-labelledby="running-games-heading" sx={{ minWidth: 0, gap: 2 }}>
    <ParchmentSheet><Stack sx={{ gap: 1 }}>
      <ParchmentHeading id="running-games-heading" title="Laufende Spiele" />
      {failed && <>
        <Typography role="alert">{games.length ? 'Die laufenden Spiele konnten nicht aktualisiert werden.' : 'Die laufenden Spiele konnten nicht geladen werden.'}</Typography>
        <Button color="secondary" sx={{ alignSelf: 'flex-start', color: 'text.primary' }} onClick={() => { void load() }}>Laufende Spiele erneut laden</Button>
      </>}
    </Stack></ParchmentSheet>
    {games.length > 0 && <Stack component="ul" aria-label="Laufende Spiele" sx={{ listStyle: 'none', p: 0, m: 0, gap: 1, minWidth: 0 }}>
      {sortRunningGames(games, currentUserId).map(game => <Box component="li" key={game.id} sx={{ minWidth: 0 }}>
        <RunningGameCard game={game} group={group} now={now} />
      </Box>)}
    </Stack>}
  </Stack>
}
