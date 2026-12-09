import type { Theme } from '@mui/material/styles'
import type { Bronze } from '../../theme/theme'

/** Edge length of the repeating texture tile in CSS pixels; large enough that the repeat does not show on a card. */
export const BRONZE_TILE = 480

const channels = (hex: string) => [1, 3, 5].map(index => (parseInt(hex.slice(index, index + 2), 16) / 255).toFixed(3))
// Maps the noise's red channel to the alpha of a solid colour: alpha = gain × noise + offset (clamped by the filter).
const tint = (hex: string, gain: number, offset: number) => { const [r, g, b] = channels(hex); return `0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${gain} 0 0 0 ${offset}` }

const textures = new Map<string, string>()
/**
 * Brushed, matte bronze drawn in code (#446): stretched fractal noise gives fine horizontal brushing
 * (light and dark streaks), a slower noise the cloudy patina. Seeds are fixed, so the tile is the same
 * on every render; `stitchTiles` keeps the repeat seamless. The strengths are tuned so the darkest
 * point keeps the engraved ink at WCAG AA (measurements in docs/development/frontend-theme.md).
 */
export function bronzeTexture({ brush, patina }: Pick<Bronze, 'brush' | 'patina'>) {
  const key = `${brush}${patina}`
  const cached = textures.get(key)
  if (cached) return cached
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${BRONZE_TILE}' height='${BRONZE_TILE}'>`
    + `<filter id='b' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'>`
    + `<feTurbulence type='fractalNoise' baseFrequency='0.002 1.1' numOctaves='2' seed='7' stitchTiles='stitch' result='n'/>`
    + `<feColorMatrix in='n' type='matrix' values='${tint(brush, 0.7, -0.32)}' result='l'/>`
    + `<feColorMatrix in='n' type='matrix' values='${tint(patina, -0.45, 0.18)}' result='d'/>`
    + `<feTurbulence type='fractalNoise' baseFrequency='0.008 0.012' numOctaves='3' seed='3' stitchTiles='stitch' result='c'/>`
    + `<feColorMatrix in='c' type='matrix' values='${tint(patina, 0.45, -0.22)}' result='p'/>`
    + `<feMerge><feMergeNode in='p'/><feMergeNode in='d'/><feMergeNode in='l'/></feMerge>`
    + `</filter><rect width='100%' height='100%' filter='url(#b)'/></svg>`
  const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  textures.set(key, url)
  return url
}

/** A stable texture offset per card, so neighbouring plates do not look stamped from one mould. */
export function plateOffset(seed: string) {
  const hash = Array.from(seed).reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7)
  return { x: hash % BRONZE_TILE, y: Math.floor(hash / BRONZE_TILE) % BRONZE_TILE }
}

/**
 * Hover/press feedback for a link or button on a bronze plate: hover brightens the bronze with a
 * matte sheen, press sinks the field with a deeper inner shadow instead of darkening it, so the
 * engraved text keeps its contrast. Hover fades briefly (immediate under reduced motion); press is immediate.
 */
export const bronzePress = {
  transition: 'background-color 150ms ease-out, box-shadow 150ms ease-out',
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
  '&:hover': { bgcolor: 'bronze.wash' },
  '&:active': { bgcolor: 'transparent', boxShadow: (theme: Theme) => `inset 0 2px 5px ${theme.palette.bronze.recess}`, transition: 'none' },
  // MUI's own highlight would add a second overlay.
  '& .MuiCardActionArea-focusHighlight': { display: 'none' },
} as const

/** Engraved lines: a dark cut with a light lower edge, as a `Divider` rule or as a top or bottom border. */
export const engraved = {
  rule: { borderColor: 'divider', boxShadow: (theme: Theme) => `0 1px 0 ${theme.palette.bronze.engraveLight}` },
  top: { borderTop: '1px solid', borderColor: 'divider', boxShadow: (theme: Theme) => `inset 0 1px 0 ${theme.palette.bronze.engraveLight}` },
  bottom: { borderBottom: '1px solid', borderColor: 'divider', boxShadow: (theme: Theme) => `0 1px 0 ${theme.palette.bronze.engraveLight}` },
} as const
