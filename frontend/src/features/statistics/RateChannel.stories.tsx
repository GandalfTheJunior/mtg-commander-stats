import type { Meta, StoryObj } from '@storybook/react-vite'
import { Card, Stack, Typography } from '@mui/material'
import { CountsFigure, DeckSeals, RateChannel, RateFigure, StatisticsSeal, UnobservedChannel } from './RateChannel'

/** Mana liquid channels and seals of the statistics reports (#411). */
const meta = {
  title: 'Patterns/Rate channel',
  component: RateChannel,
  args: { value: 58.33, liquid: ['W'], seed: 'W' },
} satisfies Meta<typeof RateChannel>

export default meta
type Story = StoryObj<typeof meta>

const colors = [['W', 58.33], ['U', 52.38], ['B', 33.33], ['R', 30], ['G', 43.75], ['C', 25]] as const

/** One row per Mana colour, as in the Mana report. */
export const ManaColors: Story = {
  render: () => <Stack sx={{ gap: 1, maxWidth: 480 }}>
    {colors.map(([color, rate]) => <Card key={color} sx={{ px: 1.5, py: 1, display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', columnGap: 1.5, alignItems: 'center' }}>
      <StatisticsSeal label={color} tone={color} size={40} />
      <Stack sx={{ gap: 0.5 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between' }}><Typography sx={{ fontWeight: 600 }}>{color}</Typography><RateFigure value={rate} /></Stack>
        <RateChannel value={rate} liquid={[color]} seed={color} bubbles />
      </Stack>
    </Card>)}
  </Stack>,
}

/** Deck identities as equal colour bands, and the neutral brass liquid of players and seats. */
export const DecksAndNeutral: Story = {
  render: () => <Stack sx={{ gap: 2, maxWidth: 480 }}>
    {([['W', 'U', 'B', 'G'], ['U', 'R'], ['C']] as const).map(identity => <Stack key={identity.join('')} sx={{ gap: 0.75 }}>
      <DeckSeals identity={[...identity]} />
      <RateChannel value={66.67} liquid={[...identity]} seed={identity.join('')} />
    </Stack>)}
    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
      <StatisticsSeal label="M" />
      <Stack sx={{ flex: 1 }}><RateChannel value={41.67} liquid="neutral" seed="player" /></Stack>
    </Stack>
  </Stack>,
}

/** Upright seat channels (#496): measured rates, a measured 0 % and a seat without observations. */
export const UprightSeats: Story = {
  render: () => <Stack direction="row" sx={{ gap: 3 }}>
    {([[1, 50, 1, 2], [2, 0, 0, 2], [3, null, 0, 0]] as const).map(([seat, rate, wins, games]) => <Stack key={seat} sx={{ alignItems: 'center', gap: 0.25 }}>
      <Stack sx={{ height: 88, mb: 1 }}>{rate === null ? <UnobservedChannel /> : <RateChannel upright value={rate} liquid="neutral" seed={`seat-${seat}`} bubbles />}</Stack>
      <Typography variant="body2" sx={{ fontWeight: 700 }}>Platz {seat}</Typography>
      {rate === null ? <Typography variant="body2">–</Typography> : <RateFigure value={rate} size="0.875rem" />}
      <CountsFigure wins={wins} games={games} />
    </Stack>)}
  </Stack>,
}
