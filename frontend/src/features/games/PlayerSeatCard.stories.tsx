import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { Box, Stack, Typography, useMediaQuery } from '@mui/material'
import { fn } from 'storybook/test'
import type { MagicColor } from '../decks/api'
import type { DeckSelection } from './api'
import { PlayerSeatCard, type PlayerSeatCardProps } from './PlayerSeatCard'
import { seatSlotSx, useSeatDrag } from './useSeatDrag'
import { savedCommander } from '../../test/commanderFixtures'

const uid = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, '0')}`

// Saved artwork stays null: stories make no external requests, so the card shows its no-artwork fallback.
const deck = (n: number, name: string, commanders: string[], colors: MagicColor[]): DeckSelection =>
  ({ id: uid(100 + n), name, commanders: commanders.map(commander => savedCommander(commander, colors)), colorIdentity: colors, companion: null })

// A Companion keeps only the saved-card fields the artwork needs, like a real saved deck.
function withCompanion(selection: DeckSelection): DeckSelection {
  const { oracleId, name, selectionRef, scryfallCardId, colorIdentity, artworkFaceIndex, artCropUrl, illustrationId, artist, scryfallUri, cardFaces } =
    savedCommander('Lutri, the Spellchaser', ['U', 'R'])
  return { ...selection, companion: { oracleId, name, selectionRef, scryfallCardId, colorIdentity, artworkFaceIndex, artCropUrl, illustrationId, artist, scryfallUri, cardFaces } }
}

const atraxa = deck(1, 'Praetors’ Council', ['Atraxa, Praetors’ Voice'], ['W', 'U', 'B', 'G'])
const krenko = deck(2, 'Goblin Hour', ['Krenko, Mob Boss'], ['R'])

const meta = {
  title: 'Components/PlayerSeatCard',
  component: PlayerSeatCard,
  args: {
    seatKey: 1, position: 1, count: 4, name: 'Ada', deck: atraxa, done: true, expanded: false, startSeat: 1, busy: false,
    result: { mode: 'WIN', draft: {}, count: 4, hasWinner: false },
    onSelect: fn(), onToggle: fn(), onChangeMember: fn(), onChangeDeck: fn(), onMoveUp: fn(), onMoveDown: fn(),
    onRemove: fn(), onResult: fn(), onDraw: fn(),
  },
  // The editor's reorder hint is referenced by every grip; a column frame matches the editor's width.
  decorators: [Story => <Stack sx={{ gap: 2, maxWidth: 560 }}>
    <span id="game-reorder-hint" hidden>Reihenfolge: Griff links ziehen oder antippen (Pfeiltasten hoch/runter)</span>
    <Story />
  </Stack>],
} satisfies Meta<typeof PlayerSeatCard>

export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = { name: 'Empty slot', args: { name: undefined, deck: undefined, done: false } }

export const WithoutDeck: Story = { name: 'Member without deck', args: { deck: undefined, done: false, expanded: true } }

export const Collapsed: Story = {}

export const Expanded: Story = { args: { expanded: true } }

export const Winner: Story = { args: { result: { mode: 'WIN', draft: { win: 1 }, count: 4, hasWinner: true } } }

export const Placement: Story = { args: { position: 2, startSeat: 2, deck: krenko, name: 'Linus', result: { mode: 'WIN', draft: { win: 3 }, count: 4, hasWinner: true } } }

export const Draw: Story = { args: { result: { mode: 'DRAW', draft: { draw: true }, count: 4, hasWinner: false } } }

export const ValidationError: Story = {
  name: 'Validation error',
  args: { deck: undefined, done: false, expanded: true, error: 'Bitte ein Deck auswählen oder den Spieler entfernen.' },
}

export const FormerMember: Story = { name: 'Former member', args: { name: 'Grace', former: true, archived: true, expanded: true } }

export const ArchivedDeck: Story = { name: 'Archived deck', args: { archived: true } }

export const LongNames: Story = {
  name: 'Long names',
  args: {
    name: 'Maximiliane-Alexandra von Hohenzollern-Sigmaringen', expanded: true,
    deck: deck(3, 'The Extraordinarily Long Commander Deck Name for Testing Wrapping', ['Asmoranomardicadaistinaculdacar'], ['B', 'R']),
  },
}

export const TwoCommanders: Story = {
  name: 'Two commanders',
  args: { name: 'Margaret', deck: deck(4, 'Blue Farm', ['Tymna the Weaver', 'Thrasios, Triton Hero'], ['W', 'U', 'B', 'G']) },
}

export const TwoCommandersCompanion: Story = {
  name: 'Two commanders + companion',
  args: { name: 'Margaret', expanded: true, deck: withCompanion(deck(5, 'Blue Farm Lutri', ['Tymna the Weaver', 'Thrasios, Triton Hero'], ['W', 'U', 'B', 'G'])) },
}

export const Busy: Story = { args: { busy: true, expanded: true } }

/**
 * Several seats stacked like the editor, wired to the editor's drag hook (#384): drag a grip for the lifted
 * overlay, transform preview, 5 % thresholds, commit on drop and landing; near the frame edge the page scrolls.
 * Tapping a grip opens the move menu, arrow keys move by one seat, and each toggle animates its card.
 */
export const SeatList: Story = {
  name: 'Seat list (drag, menu, toggle)',
  render: args => <SeatListDemo {...args} />,
}

const seatList: Partial<PlayerSeatCardProps>[] = [
  { seatKey: 1, name: 'Ada', deck: atraxa },
  { seatKey: 2, name: 'Linus', deck: krenko },
  { seatKey: 3, name: 'Margaret', deck: deck(4, 'Blue Farm', ['Tymna the Weaver', 'Thrasios, Triton Hero'], ['W', 'U', 'B', 'G']) },
  { seatKey: 4, name: 'Grace', deck: withCompanion(deck(5, 'Spell Slinger', ['Kraum, Ludevic’s Opus', 'Tymna the Weaver'], ['W', 'U', 'B', 'R'])) },
  { seatKey: 5, name: 'Alan', deck: deck(6, 'Elf Ball', ['Marwyn, the Nurturer'], ['G']) },
]

function SeatListDemo(args: PlayerSeatCardProps) {
  const [order, setOrder] = useState(seatList.map(seat => seat.seatKey!))
  const [open, setOpen] = useState<Record<number, boolean>>({ 2: true })
  const [message, setMessage] = useState('')
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const nameOf = (key: number) => seatList.find(seat => seat.seatKey === key)!.name
  const reorder = (next: number[], key: number) => { setOrder(next); setMessage(`${nameOf(key)} an Position ${next.indexOf(key) + 1} verschoben.`) }
  const move = (key: number, target: number) => {
    if (target < 0 || target >= order.length) return
    const next = order.filter(candidate => candidate !== key)
    next.splice(target, 0, key)
    reorder(next, key)
  }
  const { attachList, attachSlot, slotStyle, placeholder, grip, overlay } = useSeatDrag({ order, busy: args.busy, reduced, announce: setMessage, onCommit: reorder })
  return <>
    <Box ref={attachList} sx={{ position: 'relative', display: 'grid', gap: 2, minWidth: 0, overflowAnchor: 'none' }}>
      {order.map((key, index) => {
        const seat = seatList.find(candidate => candidate.seatKey === key)!
        return <Box key={key} ref={attachSlot(key)} data-seat-placeholder={placeholder(key) || undefined} style={slotStyle(key)} sx={seatSlotSx}>
          <PlayerSeatCard {...args} {...seat} seatKey={key} position={index + 1} count={order.length} startSeat={index + 1}
            result={{ mode: 'WIN', draft: key === 1 ? { win: 1 } : {}, count: order.length, hasWinner: true }}
            expanded={Boolean(open[key])} onToggle={() => setOpen(current => ({ ...current, [key]: !current[key] }))}
            onMoveUp={() => move(key, index - 1)} onMoveDown={() => move(key, index + 1)}
            grip={{ ...grip(key), onKeyDown: event => {
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
              event.preventDefault()
              move(key, index + (event.key === 'ArrowUp' ? -1 : 1))
            } }} />
        </Box>
      })}
    </Box>
    {overlay}
    <Typography role="status" variant="body2" sx={{ color: 'text.secondary', minHeight: 20 }}>{message}</Typography>
  </>
}
