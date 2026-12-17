import { appTheme } from '../../theme/theme'
import type { ManaStatistics } from '../../features/statistics/api'
import { manaColors } from '../manaData'

export const defaultDuration = 2400
export const brewDurations = { min: 1200, max: 4200 }

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const span = (t: number, from: number, to: number) => clamp((t - from) / (to - from))
const easeIn = (t: number) => t * t
const easeOut = (t: number) => 1 - (1 - t) ** 3

// Overlapping phases as fractions of the whole brew. The parchment dissolves,
// the old liquids flow back into the cauldron, the colours mix, then distil.
export const phases = {
  dissolve: [0, 0.17],
  drain: [0.07, 0.33],
  mix: [0.24, 0.62],
  fill: [0.52, 1],
} as const

/** Per-colour fill delay as a fraction of the fill phase, left to right. */
const stagger = 0.045
const lead = 1 + stagger * (manaColors.length - 1)

export interface BrewFrame {
  dissolve: number
  drain: number
  /** 0 → 1 → 0 over the mixing phase: drives glow and swirl. */
  heat: number
  /** Liquid level per colour in WUBRGC order, in percent of the vial. */
  levels: number[]
  /** Visible stream progress per colour: negative drains, positive fills. */
  streams: number[]
  done: boolean
}

/**
 * The visual state `elapsed` ms into a brew from the painted `from` levels to
 * the `to` levels. Target data applies immediately; this is presentation only.
 */
export function brewFrame(elapsed: number, duration: number, from: number[], to: number[]): BrewFrame {
  const t = clamp(elapsed / duration)
  const drain = span(t, ...phases.drain)
  const mix = span(t, ...phases.mix)
  const fill = span(t, ...phases.fill)
  const levels = to.map((target, i) => {
    const own = clamp(fill * lead - i * stagger)
    // Liquid arrives once the stream has reached the bottom of the vial.
    const rising = easeOut(span(own, 0.3, 1))
    return own > 0 ? target * rising : from[i] * (1 - easeIn(drain))
  })
  const streams = to.map((target, i) => {
    const own = clamp(fill * lead - i * stagger)
    if (own > 0) return target > 0 && own < 1 ? own : 0
    return from[i] > 0 && drain > 0 && drain < 1 ? -drain : 0
  })
  return {
    dissolve: span(t, ...phases.dissolve),
    drain,
    heat: Math.sin(Math.PI * mix) * (mix < 1 ? 1 : 0),
    levels,
    streams,
    done: t === 1,
  }
}

/** Vial levels in WUBRGC order; missing observations hold no liquid at all. */
export function levelsOf(rows: ManaStatistics[]) {
  return manaColors.map((color) => rows.find((row) => row.color === color)?.winRatePercent ?? 0)
}

/** Colours sharing the exact best win ratio; none without any measured game. */
export function leaders(rows: ManaStatistics[]) {
  const measured = rows.filter((row) => row.games > 0)
  const best = measured.reduce<ManaStatistics | undefined>(
    (top, row) => (!top || row.wins * top.games > top.wins * row.games ? row : top),
    undefined,
  )
  return best ? measured.filter((row) => row.wins * best.games === best.wins * row.games).map((row) => row.color) : []
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
const hex = (channels: number[]) =>
  '#' + channels.map((value) => Math.round(value * 255).toString(16).padStart(2, '0')).join('')

/** The resting potion: Mana colours blended by win rate, then made to glow. */
export function potionColor(rows: ManaStatistics[]) {
  const weights = rows.map((row) => row.winRatePercent ?? 0)
  const total = weights.reduce((a, b) => a + b, 0)
  if (!total) return '#6d5a63'
  const [r, g, b] = [0, 1, 2].map(
    (channel) => rows.reduce((sum, row, i) => sum + rgb(appTheme.palette.mana[row.color])[channel] * weights[i], 0) / total,
  )
  // A plain average turns muddy; keep its hue but lift saturation and light.
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const mean = (r + g + b) / 3
  const boost = max - min < 0.01 ? 1 : Math.min(3.2, 0.42 / (max - min))
  const light = 0.62 - mean
  return hex([r, g, b].map((value) => Math.min(1, Math.max(0, mean + light + (value - mean) * boost))))
}
