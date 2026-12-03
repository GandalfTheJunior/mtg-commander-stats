import type { Theme } from '@mui/material/styles'
import type { Felt } from '../theme/theme'

/**
 * Burgundy wool felt for the app header and its embroidered cream wordmark, approved for
 * the header on every page. The cloth has one even colour; only a fine fibre grain drawn
 * with inline SVG noise shows that it is felt. No images. Colours: `palette.felt`.
 */

const rgb = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3))

const SIZE = 240

/** Tileable noise in one colour; `alpha` maps the noise to opacity as `a·noise + b`. */
function grain(colour: string, frequency: string, octaves: number, seed: number, alpha: string) {
  const [r, g, b] = rgb(colour)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><filter id="f" x="0" y="0" width="100%" height="100%">`
    + `<feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="${octaves}" seed="${seed}" stitchTiles="stitch"/>`
    + `<feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  ${alpha}"/>`
    + '</filter><rect width="100%" height="100%" filter="url(#f)"/></svg>'
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 0 0 / ${SIZE}px ${SIZE}px repeat`
}

/** Fine fibre specks and a slightly coarser matted grain, light and dark, without larger patches. */
const cloth = (f: Felt) => [
  grain(f.fibre, '0.9', 2, 3, '0.5 0 0 0 -0.24'),
  grain(f.shadow, '0.8', 2, 8, '0 0 0 -0.9 0.5'),
  grain(f.fibre, '0.35', 3, 12, '0.35 0 0 0 -0.16'),
  grain(f.shadow, '0.3', 3, 19, '0 0 0 -0.6 0.32'),
  // Only a faint fall-off towards the lower edge; the colour stays even.
  `linear-gradient(180deg, transparent 55%, ${f.shadow}55)`,
].join(', ')

/** The header cloth; it lies over the page and casts a soft shadow onto it. */
export const feltSurface = (theme: Theme) => {
  const f = theme.palette.felt
  return {
    position: 'relative', zIndex: 1, color: f.thread,
    background: cloth(f), backgroundColor: f.base,
    boxShadow: `0 1px 0 ${f.shadow}, 0 4px 10px #000a`,
  } as const
}

/** Cream satin-stitch threads clipped to the letters; plain cream text where clipping is unsupported. */
export const embroidered = (theme: Theme) => {
  const f = theme.palette.felt
  return {
    color: f.thread,
    fontWeight: 700,
    letterSpacing: '0.02em',
    '@supports ((background-clip: text) or (-webkit-background-clip: text))': {
      color: 'transparent',
      // One thread per 2.6px: lit crest, body, shaded flank, then a thin gap between threads.
      // Every fill stop keeps at least 3:1 on the brightest cloth (large text, #406).
      background: `repeating-linear-gradient(125deg, ${f.threadLight} 0 0.7px, ${f.thread} 0.7px 1.5px, ${f.threadShade} 1.5px 2.1px, ${f.threadGap} 2.1px 2.6px)`,
      WebkitBackgroundClip: 'text',
      backgroundClip: 'text',
      WebkitTextStroke: `0.6px ${f.threadEdge}`,
    },
    // Raised threads: a faint highlight above, a dark contact shadow below.
    filter: `drop-shadow(0 -0.5px 0 ${f.threadLight}66) drop-shadow(0 1.5px 0 ${f.shadow}) drop-shadow(0 2px 3px #000a)`,
    // Forced colours ignore the clipped background; show the system text colour instead.
    '@media (forced-colors: active)': { color: 'CanvasText', background: 'none', WebkitTextStroke: 0, filter: 'none' },
  } as const
}
