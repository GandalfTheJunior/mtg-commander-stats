import type { Meta, StoryObj } from '@storybook/react-vite'
import { Box, ButtonBase, CardActionArea, Divider, Stack, Typography } from '@mui/material'
import { fn } from 'storybook/test'
import { BronzePlate } from './BronzePlate'
import { bronzePress, engraved } from './bronzeSx'
import { DeckSeals, RateChannel, RateFigure, StatisticsSeal } from './RateChannel'
import { SkeletonLines } from './StatisticsParts'
import type { Liquid, ManaColor } from './statisticsColors'

/**
 * Matte bronze plates of the statistics landing teasers, the overview spotlight and the report
 * chooser (#446): engraved dark ink, seals and channels as enamel in bronze settings and grooves.
 * Hover brightens the bronze, press sinks the field, keyboard focus shows a dark outline.
 */
type Row = { name: string; seal: ManaColor[] | string; liquid: Liquid; rate: number }
const rows: Row[] = [
  { name: 'Alex', seal: 'A', liquid: 'neutral', rate: 41.67 },
  { name: 'Atraxa, Praetors’ Voice', seal: ['W', 'U', 'B', 'G'], liquid: ['W', 'U', 'B', 'G'], rate: 66.67 },
  { name: 'Sheoldred, the Apocalypse', seal: ['B'], liquid: ['B'], rate: 33.33 },
  { name: 'Krenko, Mob Boss', seal: ['R'], liquid: ['R'], rate: 25 },
  { name: 'Karn, Legacy Reforged', seal: ['C'], liquid: ['C'], rate: 50 },
]

function Teaser({ onOpen, loading = false }: { onOpen: () => void; loading?: boolean }) {
  const focus = { '&.Mui-focusVisible, &:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -3 } }
  return <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 2, maxWidth: 420 }}>
    <BronzePlate component="li" seed="story-teaser">
      <CardActionArea disableRipple onClick={onOpen} sx={{ ...bronzePress, ...focus, flex: 1, p: 2, display: 'block', textAlign: 'left' }}>
        <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1.5 }}>Spieler</Typography>
        <Typography component="h4" variant="h6">Gesamtsiegquote pro Spieler</Typography>
        <Divider sx={{ my: 1.5, ...engraved.rule }} />
        {loading ? <SkeletonLines /> : <Stack component="ul" sx={{ listStyle: 'none', p: 0, m: 0, gap: 2 }}>
          {rows.map(row => <Box component="li" key={row.name}>
            <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
              {typeof row.seal === 'string' ? <StatisticsSeal label={row.seal} size={32} /> : <DeckSeals identity={row.seal} size={26} />}
              <Stack direction="row" sx={{ flex: 1, minWidth: 0, gap: 1, justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Typography sx={{ fontWeight: 600, minWidth: 0, overflowWrap: 'break-word' }}>{row.name}</Typography>
                <RateFigure value={row.rate} />
              </Stack>
            </Stack>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>12 Spiele · 5 Siege</Typography>
            <Box sx={{ mt: 0.75 }}><RateChannel value={row.rate} liquid={row.liquid} seed={row.name} /></Box>
          </Box>)}
        </Stack>}
      </CardActionArea>
    </BronzePlate>
    <BronzePlate component="li" seed="story-chooser">
      <ButtonBase disableRipple onClick={onOpen} sx={{ ...bronzePress, ...focus, minHeight: 56, px: 2, justifyContent: 'space-between', font: 'inherit', fontWeight: 600 }}>
        Gruppe<Box component="span" aria-hidden="true">⌃</Box>
      </ButtonBase>
      {['Siegrate nach Startplatz', 'Siegrate nach Manafarbe'].map(report => <Box key={report} sx={engraved.top}>
        <ButtonBase disableRipple onClick={onOpen} sx={{ ...bronzePress, ...focus, width: '100%', minHeight: 52, px: 2, justifyContent: 'space-between' }}>
          {report}<Box component="span" aria-hidden="true">›</Box>
        </ButtonBase>
      </Box>)}
    </BronzePlate>
  </Box>
}

const meta = {
  title: 'Patterns/Bronze plate',
  component: Teaser,
  args: { onOpen: fn() },
} satisfies Meta<typeof Teaser>

export default meta
type Story = StoryObj<typeof meta>

/** A teaser with neutral, multicolour, black, red and colourless inlays, and a chooser category. */
export const Plates: Story = {}

/** Loading state inside a plate: the skeleton bars read as shallow patina recesses. */
export const Loading: Story = { args: { loading: true } }
