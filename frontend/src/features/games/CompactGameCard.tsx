import { Box, CardActionArea, Stack, Typography } from '@mui/material'
import { Link } from 'react-router'
import type { GamePreview } from './api'
import { CommanderSignet, CommanderText } from '../../shared/ui/CommanderSignet'
import { ParchmentCard } from '../../shared/ui/ParchmentCard'
import { parchmentPress } from '../../shared/ui/parchmentSx'
import { commanderLabel, gameUrl, publicName, sameId } from './gamePresentation'

export default function CompactGameCard({ game }: { game: GamePreview }) {
  const winner = game.result === 'WIN' ? game.participants.find(person => sameId(person.userId, game.winnerUserId!)) : undefined
  const name = winner ? publicName(winner, game.participants) : 'Unentschieden'
  const date = game.playedOn ? `Gespielt am: ${game.playedOn.split('-').reverse().join('.')}` : 'Spieldatum unbekannt'
  // Compact parchment sheet without the rolled edge (#415).
  return <ParchmentCard component="article">
    <CardActionArea component={Link} to={gameUrl(game.groupId, game.id)}
      aria-label={`Spieldetails: ${name}${winner ? ` · ${commanderLabel(winner.deck)}` : ''} · ${date}`}
      sx={{ ...parchmentPress, p: 2, display: 'flex', gap: 2, justifyContent: 'flex-start', color: 'text.primary', textDecoration: 'none',
        '&.Mui-focusVisible, &:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -3 } }}>
      <CommanderSignet deck={winner?.deck} draw={!winner} />
      <Stack sx={{ gap: 0.5, flex: 1, minWidth: 0, overflowWrap: 'break-word', textAlign: 'left' }}>
        {/* #354: the spaces between the lines are not rendered in this flex column, but keep the
            visible text a sequence of words, so it stays contained in the link's aria-label. */}
        <Typography component="h4" variant="h6" sx={{ fontSize: '1.125rem' }}>{name}</Typography>{' '}
        {winner && <><CommanderText deck={winner.deck} regular />{' '}</>}
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {game.playedOn ? <>Gespielt am: <time dateTime={game.playedOn}>{game.playedOn.split('-').reverse().join('.')}</time></> : date}
        </Typography>
      </Stack>
      <Box component="span" aria-hidden="true" sx={{ color: 'text.secondary', fontSize: 24 }}>›</Box>
    </CardActionArea>
  </ParchmentCard>
}
