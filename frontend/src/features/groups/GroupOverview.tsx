import { ParchmentHeading } from '../../shared/ui/ParchmentHeading'
import { useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Card, CardActionArea, Stack, Typography } from '@mui/material'
import { Link } from 'react-router'
import { ApiError } from '../../shared/http/client'
import { getGroupStatistics, type GroupStatistics } from '../statistics/api'
import { recentGames, type GamePreview } from '../games/api'
import { publicName } from '../games/gamePresentation'
import CompactGameCard from '../games/CompactGameCard'
import { RunningGames } from '../games/RunningGames'
import type { GroupDetails } from './api'
import { groupUrl } from './groupNavigation'
import { playerLabel, sealInitial, spotlightPlayers } from '../statistics/statisticsOrder'
import { RateChannel, RateFigure, StatisticsSeal } from '../statistics/RateChannel'
import { BronzePlate } from '../statistics/BronzePlate'
import { bronzePress, engraved } from '../statistics/bronzeSx'
import { originState, statisticsUrl, useStatisticsMemory } from '../statistics/statisticsState'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'

export const archiveEmpty = 'Die Archive erscheinen unvollständig… Absolviert mehr Spiele, um eure Statistiken zu sehen.'
export const gamesEmpty = 'Tamiyo hat noch keine Aufzeichnungen angefertigt. Sobald ihr ein paar Runden gespielt habt, seht ihr hier eure Historie.'
type State<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T }

// GroupPage is keyed by route and session. Both reads retire together on access
// denial, and neither obsolete success nor error may affect the next lifetime.
export default function GroupOverview({ group, currentUserId, onAccessError }: { group: GroupDetails; currentUserId: string; onAccessError: (error: unknown) => void }) {
  const groupId = group.id
  const [games, setGames] = useState<State<GamePreview[]>>({ status: 'loading' })
  const [statistics, setStatistics] = useState<State<GroupStatistics>>({ status: 'loading' })
  const [revision, setRevision] = useState(0)
  const accessError = useRef(onAccessError)
  useEffect(() => { accessError.current = onAccessError })
  useEffect(() => {
    const controller = new AbortController()
    async function load<T>(read: (id: string, signal?: AbortSignal) => Promise<T>, update: (state: State<T>) => void) {
      try {
        const data = await read(groupId, controller.signal)
        if (!controller.signal.aborted) update({ status: 'ready', data })
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
          controller.abort()
          accessError.current(error)
        } else update({ status: 'error' })
      }
    }
    void load(recentGames, setGames)
    void load(getGroupStatistics, setStatistics)
    return () => controller.abort()
  }, [groupId, revision])
  function retry() {
    setGames({ status: 'loading' })
    setStatistics({ status: 'loading' })
    setRevision(value => value + 1)
  }
  const players = statistics.status === 'ready' ? spotlightPlayers(statistics.data.players).map(player => ({ ...player, username: playerLabel(player) })) : []
  const memory = useStatisticsMemory(groupId)
  return <Stack sx={{ gap: 3, minWidth: 0 }}>
    <RunningGames group={group} currentUserId={currentUserId} onAccessError={onAccessError} />
    <Stack component="section" aria-labelledby="spotlight-heading" sx={{ minWidth: 0, gap: 2 }}>
      <ParchmentSheet><ParchmentHeading id="spotlight-heading" title="Statistik im Fokus" /></ParchmentSheet>
      <BronzePlate seed="spotlight">
        <CardActionArea component={Link} to={statisticsUrl(groupId, 'players')} state={originState({ kind: 'overview' })} onClick={memory.resetFilter} disableRipple
          sx={{ ...bronzePress, flex: 1, p: 2, display: 'block', textAlign: 'left', color: 'text.primary', textDecoration: 'none',
          '&.Mui-focusVisible, &:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -3 } }}>
          <Typography component="h4" variant="h6" sx={{ mb: 2, overflowWrap: 'break-word' }}>Gesamtsiegquote pro Spieler</Typography>
          {statistics.status === 'loading' && <Typography role="status">Statistiken werden geladen…</Typography>}
          {statistics.status === 'error' && <Typography role="alert">Die Spielerstatistik konnte nicht geladen werden.</Typography>}
          {statistics.status === 'ready' && (players.length ? <Stack component="ul" aria-label="Gesamtsiegquoten" sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {players.map(player => <Box component="li" key={player.userId} sx={{ py: 1.25, ...engraved.top, minWidth: 0 }}>
              <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', minWidth: 0 }}>
                <StatisticsSeal label={sealInitial(player.username)} size={32} />
                <Stack direction="row" sx={{ flex: 1, minWidth: 0, gap: 2, justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Typography sx={{ flex: 1, minWidth: 0, overflowWrap: 'break-word' }}>{publicName(player, players)}</Typography>
                  <RateFigure value={player.winRatePercent} />
                </Stack>
              </Stack>
              <Box sx={{ mt: 0.75 }}><RateChannel value={player.winRatePercent} liquid="neutral" seed={player.userId} /></Box>
            </Box>)}
          </Stack> : <Typography>{archiveEmpty}</Typography>)}
          <Typography sx={{ mt: 2, pt: 2, ...engraved.top, color: 'secondary.main' }}>Alle Spielerstatistiken ansehen ›</Typography>
        </CardActionArea>
      </BronzePlate>
    </Stack>
    <Stack component="section" aria-labelledby="recent-games-heading" sx={{ minWidth: 0, gap: 2 }}>
      <ParchmentSheet><Stack sx={{ gap: 1 }}>
        <ParchmentHeading id="recent-games-heading" title="Letzte Spiele" action={
          <Button component={Link} to={groupUrl(groupId, 'games')} variant="outlined" color="secondary"
            sx={{ minHeight: 44, color: 'text.primary' }}>Alle Spiele anzeigen</Button>
        } />
        {games.status === 'loading' && <Typography role="status">Letzte Spiele werden geladen…</Typography>}
      </Stack></ParchmentSheet>
      {games.status === 'error' && <Alert severity="error">Die letzten Spiele konnten nicht geladen werden.</Alert>}
      {games.status === 'ready' && (games.data.length ? <Stack component="ol" aria-label="Letzte Spiele" sx={{ listStyle: 'none', p: 0, m: 0, gap: 1, minWidth: 0 }}>
        {games.data.map(game => <Box component="li" key={game.id} sx={{ minWidth: 0 }}><CompactGameCard game={game} /></Box>)}
      </Stack> : <Card sx={{ p: 3 }}><Typography>{gamesEmpty}</Typography></Card>)}
    </Stack>
    {(games.status === 'error' || statistics.status === 'error') && <ParchmentSheet>
      <Button color="secondary" sx={{ color: 'text.primary' }} onClick={retry}>Übersicht erneut laden</Button>
    </ParchmentSheet>}
  </Stack>
}
