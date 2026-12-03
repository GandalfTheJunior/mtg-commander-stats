import type { Theme } from '@mui/material/styles'
import type { Felt } from '../theme/theme'

/**
 * Burgundy wool felt for the app header and the main navigation, and the embroidered cream
 * wordmark (#406). The cloth has one even colour; only a fine fibre grain drawn with inline
 * SVG noise shows that it is felt. No images. Colours: `palette.felt`.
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
const grainLayers = (f: Felt) => [
  grain(f.fibre, '0.9', 2, 3, '0.5 0 0 0 -0.24'),
  grain(f.shadow, '0.8', 2, 8, '0 0 0 -0.9 0.5'),
  grain(f.fibre, '0.35', 3, 12, '0.35 0 0 0 -0.16'),
  grain(f.shadow, '0.3', 3, 19, '0 0 0 -0.6 0.32'),
]

/** The cloth, with a faint fall-off towards its outer edge (`bottom` or `top`) or none where two pieces meet. */
const cloth = (f: Felt, edge: 'top' | 'bottom' | 'none') => [
  ...grainLayers(f),
  ...(edge === 'none' ? [] : [`linear-gradient(${edge === 'bottom' ? 180 : 0}deg, transparent 55%, ${f.shadow}55)`]),
  // The cloth colour is the last layer of the shorthand, so a breakpoint's `background` keeps it.
  f.base,
].join(', ')

const drop = (f: Felt, direction: 1 | -1) => `0 ${direction}px 0 ${f.shadow}, 0 ${4 * direction}px 10px #000a`

/**
 * The header cloth. On phones it lies over the page and casts a soft shadow onto it; on wider
 * screens the navigation continues the cloth below it, so only a fine seam separates them.
 */
export const feltHeader = (theme: Theme) => {
  const f = theme.palette.felt
  return {
    position: 'relative', zIndex: 1, color: f.thread,
    background: { xs: cloth(f, 'bottom'), sm: cloth(f, 'none') },
    boxShadow: { xs: drop(f, 1), sm: `0 1px 0 ${f.shadow}99` },
  } as const
}

/**
 * The navigation cloth: a bar fixed to the bottom on phones (shadow upwards), and the lower
 * part of the header cloth on wider screens (shadow downwards onto the page).
 */
export const feltNavigation = (theme: Theme) => {
  const f = theme.palette.felt
  return {
    color: f.thread,
    background: { xs: cloth(f, 'top'), sm: cloth(f, 'bottom') },
    boxShadow: { xs: drop(f, -1), sm: drop(f, 1) },
    // On wider screens a woven gold band separates the navigation from the header above.
    pt: { sm: `${BRAID}px` },
    '&::before': { display: { xs: 'none', sm: 'block' }, ...goldBand(f) },
  } as const
}

const BRAID = 6

/**
 * A narrow, muted gold ribbon across the top edge of the navigation: fine woven threads,
 * a faint metallic glitter and an irregular sheen along its length, with darker selvedges.
 * Decorative only; it carries no information.
 */
const goldBand = (f: Felt) => ({
  content: '""', position: 'absolute', top: 0, left: 0, right: 0, height: `${BRAID}px`, pointerEvents: 'none',
  background: [
    // Glitter: sparse light specks in the metal threads.
    grain(f.braidLight, '1.1', 1, 31, '2.2 0 0 0 -1.6'),
    // Weave: fine warp threads across, weft lines along the ribbon.
    `repeating-linear-gradient(90deg, ${f.braidLight}33 0 1px, transparent 1px 2px)`,
    `repeating-linear-gradient(0deg, ${f.braidShade}40 0 1px, transparent 1px 2px)`,
    // Metallic sheen that comes and goes along the length.
    `linear-gradient(90deg, transparent 5%, ${f.braidLight}55 18%, transparent 32%, ${f.braidLight}40 58%, transparent 70%, ${f.braidLight}50 88%, transparent)`,
    // Rounded across: lit upper half, shaded selvedge at the bottom.
    `linear-gradient(180deg, ${f.braidShade}, ${f.braidLight} 25%, ${f.braid} 60%, ${f.braidShade})`,
  ].join(', '),
  boxShadow: `0 -1px 0 ${f.shadow}aa, 0 1px 2px ${f.shadow}`,
})

/**
 * A navigation destination on the felt: cream text and icon; the current page is pressed into
 * the cloth (darker) and underlined in gold; hover lightens the cloth slightly.
 */
export const feltDestination = (theme: Theme) => {
  const f = theme.palette.felt
  return {
    color: f.thread,
    textShadow: `0 1px 2px ${f.shadow}`,
    '&:hover': { bgcolor: f.hover },
    '&[aria-current="page"]': {
      bgcolor: f.pressed, boxShadow: `inset 0 2px 4px ${f.shadow}aa`,
      textDecoration: 'underline', textDecorationColor: theme.palette.secondary.main,
      textDecorationThickness: '2px', textUnderlineOffset: '0.3em',
    },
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
