import type { Meta, StoryObj } from '@storybook/react-vite'
import { Stack, Typography } from '@mui/material'
import { fn } from 'storybook/test'
import type { MagicColor } from '../../features/decks/api'
import type { DeckSelection } from '../../features/games/api'
import { PlayerSeatCard } from '../../features/games/PlayerSeatCard'
import { savedCommander } from '../../test/commanderFixtures'
import { WoodTableStudy, type WoodTableVariant } from './WoodTableStudy'

const uid = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, '0')}`
const deck = (n: number, name: string, commanders: string[], colors: MagicColor[]): DeckSelection =>
  ({ id: uid(100 + n), name, commanders: commanders.map(commander => savedCommander(commander, colors)), colorIdentity: colors, companion: null })

const seats = [
  { name: 'Ada', deck: deck(1, 'Praetors’ Council', ['Atraxa, Praetors’ Voice'], ['W', 'U', 'B', 'G']) },
  { name: 'Linus', deck: deck(2, 'Goblin Hour', ['Krenko, Mob Boss'], ['R']) },
  { name: 'Margaret', deck: deck(3, 'Blue Farm', ['Tymna the Weaver', 'Thrasios, Triton Hero'], ['W', 'U', 'B', 'G']) },
  { name: 'Grace', deck: deck(4, 'Elf Ball', ['Marwyn, the Nurturer'], ['G']) },
]

/** The game editor's heading and seat cards, laid out like the page, on one backdrop variant. */
function EditorOnTable({ variant }: { variant: WoodTableVariant }) {
  return <Stack sx={{ gap: 2, maxWidth: 720, mx: 'auto', px: 2, py: 3, color: 'text.primary', minHeight: '220vh' }}>
    <WoodTableStudy variant={variant} />
    <span id="game-reorder-hint" hidden>Reihenfolge: Griff links ziehen oder antippen (Pfeiltasten hoch/runter)</span>
    <Stack sx={{ gap: 0.5, pb: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
      <Typography variant="overline" sx={{ color: 'text.secondary' }}>Freitagsrunde</Typography>
      <Typography component="h2" variant="h5">Spiel erfassen</Typography>
    </Stack>
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>Spieler · 4 von 6</Typography>
    {seats.map((seat, index) => <PlayerSeatCard key={seat.name} seatKey={index + 1} position={index + 1} count={seats.length}
      startSeat={index + 1} name={seat.name} deck={seat.deck} done expanded={index === 1} busy={false}
      result={{ mode: 'WIN', draft: { win: 1 }, count: seats.length, hasWinner: true }}
      onSelect={fn()} onToggle={fn()} onChangeMember={fn()} onChangeDeck={fn()} onMoveUp={fn()} onMoveDown={fn()}
      onRemove={fn()} onResult={fn()} onDraw={fn()} />)}
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      Scrolle nach unten: das Holz wandert mit der Seite, das Licht der Variante „mit Licht“ bleibt stehen.
    </Typography>
  </Stack>
}

/**
 * Table-top study for the game editor backdrop (not approved for production).
 * Compares the current walnut with a lightly worn walnut with a few knots, once
 * without and once with lamp light. The page is taller than the window, so the
 * table can be scrolled as on the real page. Use the Phone 390 px and Desktop
 * 1280 px viewports to compare the grain scale.
 */
const meta = {
  title: 'Experiments/Wood table',
  tags: ['experiment'],
  parameters: { surface: false },
  args: { variant: 'worn' },
  argTypes: { variant: { control: 'inline-radio', options: ['current', 'worn', 'worn-lit'] } },
  render: ({ variant }) => <EditorOnTable variant={variant} />,
} satisfies Meta<{ variant: WoodTableVariant }>

export default meta
type Story = StoryObj<typeof meta>

export const Current: Story = { name: 'Current walnut', args: { variant: 'current' } }

export const Worn: Story = { name: 'Worn walnut, no light' }

export const WornLit: Story = { name: 'Worn walnut, with light', args: { variant: 'worn-lit' } }
