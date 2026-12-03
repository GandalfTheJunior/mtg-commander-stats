import { magicColors, type MagicColor } from '../decks/api'
import type { DeckStatistics } from './api'

export type ManaColor = MagicColor | 'C'
/** Neutral brass for players and seats; one or more Mana colors otherwise. */
export type Liquid = 'neutral' | ManaColor[]

/** A deck's colour identity: the union of its commanders' effective identities in
 * WUBRG order, as the server computes it; an empty identity is colourless. */
export function deckIdentity(deck: Pick<DeckStatistics, 'commanders'>): ManaColor[] {
  const colors = new Set(deck.commanders.flatMap(commander => commander.effectiveColorIdentity ?? []))
  const identity = magicColors.filter(color => colors.has(color))
  return identity.length ? identity : ['C']
}

type Lab = [number, number, number]
const toLinear = (channel: number) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
const toGamma = (channel: number) => channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055
const clamp = (value: number) => Math.min(1, Math.max(0, value))

function hexToOklab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map(index => toLinear(parseInt(hex.slice(index, index + 2), 16) / 255))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

function oklabToHex([lightness, a, b]: Lab) {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
  return `#${rgb.map(channel => Math.round(clamp(toGamma(clamp(channel))) * 255).toString(16).padStart(2, '0').toUpperCase()).join('')}`
}

/**
 * One blended colour for a deck's identity (PO decision on #411): the average in the
 * perceptual OKLab space, with its chroma restored to the inputs' average (at most
 * 2.5×) so mixes stay as vivid as their parts instead of greying out.
 */
export function mixColors(colors: string[]) {
  const labs = colors.map(hexToOklab)
  const mean = (index: number) => labs.reduce((sum, lab) => sum + lab[index], 0) / labs.length
  let a = mean(1), b = mean(2)
  const chroma = Math.hypot(a, b)
  const target = labs.reduce((sum, lab) => sum + Math.hypot(lab[1], lab[2]), 0) / labs.length
  if (chroma > 1e-6) {
    const factor = Math.min(target / chroma, 2.5)
    a *= factor
    b *= factor
  }
  return oklabToHex([mean(0), a, b])
}
