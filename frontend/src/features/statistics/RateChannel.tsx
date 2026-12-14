import type { Ref } from 'react'
import { Box, Typography } from '@mui/material'
import { keyframes, type Theme } from '@mui/material/styles'
import { mixColors, type Liquid, type ManaColor } from './statisticsColors'
import { formatRate, fullCounts, shortCounts } from './statisticsData'

// Mana black equals the page background, so channels and seals use a lighter stand-in.
const liquidColor = (theme: Theme, color: ManaColor) => color === 'B' ? theme.palette.statistics.blackLiquid : theme.palette.mana[color]

/**
 * One liquid colour: the Mana colour, its blend for multicolour decks, or brass; the gloss and shade overlay reads as liquid.
 * `angle` turns the shading across an upright channel.
 */
function liquidBackground(theme: Theme, liquid: Liquid, angle = 180) {
  const { gloss, shade, liquid: brass, liquidDeep, blackLiquid, blackFillDeep } = theme.palette.statistics
  const overlay = `linear-gradient(${angle}deg, ${gloss}, transparent 30%, ${shade} 85%, ${gloss})`
  if (liquid === 'neutral') return `${overlay}, linear-gradient(${angle}deg, ${brass}, ${liquidDeep})`
  if (liquid.length === 1 && liquid[0] === 'B') return `${overlay}, linear-gradient(${angle}deg, ${blackLiquid}, ${blackFillDeep})`
  return `${overlay}, ${mixColors(liquid.map(color => liquidColor(theme, color)))}`
}

const visuallyHidden = { position: 'absolute', width: '1px', height: '1px', margin: '-1px', p: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 } as const

const rise = keyframes`
  0% { transform: translate(0, 0); opacity: 0; }
  20% { opacity: .65; }
  80% { opacity: .45; }
  100% { transform: translate(3px, -18px); opacity: 0; }
`
// In an upright channel (the starting seats, #496) the bubbles rise straight up through the taller fill.
const riseUpright = keyframes`
  0% { transform: translate(0, 0); opacity: 0; }
  20% { opacity: .65; }
  80% { opacity: .45; }
  100% { transform: translate(0, -24px); opacity: 0; }
`
const bubbleSeed = (seed: string) => Array.from(seed).reduce((sum, char) => sum + char.charCodeAt(0), 0)

/**
 * Decorative liquid fill channel (#411); the exact rate is always present as text.
 * `fill` receives the animated width. With `bubbles` (the report rows only), three
 * small independently phased bubbles rise inside the fill; reduced motion, hidden
 * tabs and forced colours drop them. Teasers keep the channel static. `upright`
 * stands the channel up (the starting seats, #496): it fills the height its parent
 * gives it from the bottom, and `fill` receives the animated height.
 */
export function RateChannel({ value, liquid, seed, fill, bubbles = false, upright = false }: {
  value: number; liquid: Liquid; seed: string; fill?: Ref<HTMLElement>; bubbles?: boolean; upright?: boolean
}) {
  const offset = bubbleSeed(seed)
  const level = `${Math.min(100, Math.max(0, value))}%`
  // The groove's shading runs across the channel: top to bottom when lying, left to right when upright.
  const across = upright ? 90 : 180
  return <Box aria-hidden="true" data-rate-channel={upright ? 'upright' : ''} sx={theme => ({
    position: 'relative', minWidth: 0, overflow: 'hidden', borderRadius: '7px', border: '1px solid', borderColor: 'statistics.channelEdge',
    ...(upright ? { width: 14, height: '100%' } : { height: 14 }),
    background: `linear-gradient(${across}deg, ${theme.palette.statistics.channelDeep}, ${theme.palette.statistics.channel})`,
    boxShadow: `inset ${upright ? '2px 0' : '0 2px'} 4px ${theme.palette.statistics.shade}, 0 1px 0 ${theme.palette.statistics.edgeLight}`,
    '@media (forced-colors: active)': { borderColor: 'CanvasText', background: 'Canvas' },
  })}>
    <Box ref={fill} data-rate-fill="" style={upright ? { height: level } : { width: level }} sx={theme => ({
      position: 'absolute', inset: upright ? 'auto 0 0 0' : '0 auto 0 0', overflow: 'hidden', borderRadius: '6px', background: liquidBackground(theme, liquid, across),
      '@media (forced-colors: active)': { forcedColorAdjust: 'none', background: 'Highlight' },
    })}>
      {bubbles && [0, 1, 2].map(bubble => <Box component="i" key={bubble} sx={{
        position: 'absolute', width: bubble === 1 ? 3 : 4, height: bubble === 1 ? 3 : 4,
        ...(upright ? { bottom: `${6 + bubble * 29}%`, left: [2, 6, 4][bubble] } : { bottom: -5, left: `${17 + bubble * 31}%` }),
        border: '1px solid', borderColor: 'statistics.bubble', borderRadius: '50%',
        animation: `${upright ? riseUpright : rise} ${3.9 + bubble * 1.3 + (offset % 3) * 0.4}s linear ${-(bubble * 1.7 + offset % 7)}s infinite`,
        '[data-motion-paused=true] &': { display: 'none' },
        '@media (prefers-reduced-motion: reduce)': { display: 'none' },
        '@media (forced-colors: active)': { display: 'none' },
      }} />)}
    </Box>
  </Box>
}

/**
 * An upright channel without observations (#496): no milled groove and no fill, only a dashed
 * outline with hatching in the engraved line colour on the plate, so it never reads as a measured 0 %.
 */
export function UnobservedChannel() {
  return <Box aria-hidden="true" data-unobserved-channel="" sx={theme => ({
    width: 14, height: '100%', borderRadius: '7px', border: '1px dashed', borderColor: 'divider',
    background: `repeating-linear-gradient(0deg, transparent 0 3px, ${theme.palette.divider} 3px 4px)`,
    '@media (forced-colors: active)': { borderColor: 'CanvasText', background: 'Canvas' },
  })} />
}

/** The rate as text: an aria-hidden counter that may show interpolated values, and the exact value for assistive technology. */
export function RateFigure({ value, counter, size = '1rem' }: { value: number; counter?: Ref<HTMLElement>; size?: string }) {
  return <Typography variant="numeric" component="span" sx={{ fontWeight: 700, fontSize: size, flexShrink: 0, whiteSpace: 'nowrap' }}>
    <span ref={counter} aria-hidden="true" data-rate-counter="">{formatRate(value)}</span>
    <Box component="span" sx={visuallyHidden}>{formatRate(value)}</Box>
  </Typography>
}


/**
 * Counts as the compact "wins/games" (#496), aria-hidden, with the full wording for assistive technology.
 * `breakable` lets narrow columns (the upright seats) break the figure after the slash.
 */
export function CountsFigure({ wins, games, size = '0.875rem', tone = 'secondary', breakable = false }: {
  wins: number; games: number; size?: string; tone?: 'primary' | 'secondary'; breakable?: boolean
}) {
  return <Typography component="span" sx={{ color: `text.${tone}`, fontSize: size, lineHeight: 'inherit', flexShrink: 0, whiteSpace: breakable ? 'normal' : 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
    <span aria-hidden="true" data-counts="">{breakable ? <>{wins}/<wbr />{games}</> : shortCounts(wins, games)}</span>
    <Box component="span" sx={visuallyHidden}>{fullCounts(wins, games)}</Box>
  </Typography>
}

/** A decorative round seal with a letter or number, coloured by Mana or neutral brass. */
export function StatisticsSeal({ label, tone = 'neutral', size = 36 }: { label: string; tone?: ManaColor | 'neutral'; size?: number }) {
  return <Box component="span" aria-hidden="true" data-seal={tone} sx={theme => {
    const { seal, sealEdge, sealInk, sealInkOnDark, sealNeutralInk, edgeLight, gloss } = theme.palette.statistics
    const color = tone === 'neutral' ? seal : tone === 'B' ? theme.palette.statistics.blackLiquidDeep : theme.palette.mana[tone]
    return {
      display: 'inline-grid', placeItems: 'center', flex: `0 0 ${size}px`, width: size, height: size, borderRadius: '50%',
      border: '2px solid', borderColor: sealEdge, background: `radial-gradient(circle at 35% 25%, ${gloss}, ${color} 65%)`,
      boxShadow: `inset 0 0 0 2px ${theme.palette.statistics.shade}, 0 1px 0 ${edgeLight}`,
      color: tone === 'neutral' ? sealNeutralInk : tone === 'B' ? sealInkOnDark : sealInk, textShadow: 'none', fontWeight: 700, fontSize: Math.round(size * (label.length > 1 ? 0.4 : 0.5)), lineHeight: 1,
      fontVariantNumeric: 'tabular-nums', userSelect: 'none',
      '@media (forced-colors: active)': { borderColor: 'CanvasText', background: 'Canvas', color: 'CanvasText' },
    }
  }}>{label}</Box>
}

/** One small seal per identity colour, slightly overlapping like stacked wax. */
export function DeckSeals({ identity, size = 26 }: { identity: ManaColor[]; size?: number }) {
  return <Box component="span" aria-hidden="true" data-deck-seals={identity.join('')} sx={{ display: 'inline-flex', flexShrink: 0, '& > * + *': { ml: `-${Math.round(size / 5)}px` } }}>
    {identity.map(color => <StatisticsSeal key={color} label={color} tone={color} size={size} />)}
  </Box>
}
