import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

/**
 * Inlaid text for the game editor's wood table: a design candidate, not approved for
 * production. Light wood letters are set flush into the walnut (marquetry): a pale wood
 * with fine lengthwise grain, a thin dark joint around each letter and a faint varnish
 * sheen, no shadow, because the inlay is part of the table surface. Drawn with CSS
 * gradients and inline SVG noise clipped to the letters; no images. Colours are local
 * to this experiment until a palette entry is approved.
 */

export type InlayWood = 'maple' | 'holly'
export type InlayFont = 'sans' | 'serif'

const woods: Record<InlayWood, { light: string; base: string; grain: string }> = {
  // Warm, slightly honey-coloured pale wood.
  maple: { light: '#F4E4C6', base: '#E2C79B', grain: '#A57A47' },
  // Almost white, cool pale wood.
  holly: { light: '#FAF4E8', base: '#E9DDC6', grain: '#AD9877' },
}

const joint = '#120805b3'

const rgb = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3))

/** Lengthwise grain: noise stretched along the x axis, coloured `colour` where it is dark. */
function grain(colour: string, seed: number, alpha: string) {
  const [r, g, b] = rgb(colour)
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="120"><filter id="f" x="0" y="0" width="100%" height="100%">'
    + `<feTurbulence type="fractalNoise" baseFrequency="0.008 0.5" numOctaves="3" seed="${seed}" stitchTiles="stitch"/>`
    + `<feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  ${alpha}"/>`
    + '</filter><rect width="100%" height="100%" filter="url(#f)"/></svg>'
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 0 0 / 400px 120px repeat`
}

/** The pale wood itself: grain lines, a faint varnish sheen and the base colour. */
function inlayWood(wood: InlayWood) {
  const w = woods[wood]
  return [
    // Darker late-wood lines and lighter streaks between them.
    grain(w.grain, 7, '-3.2 0 0 0 1.75'),
    grain(w.light, 13, '3 0 0 0 -1.45'),
    `linear-gradient(170deg, ${w.light}cc, transparent 45%)`,
    `linear-gradient(${w.base}, ${w.base})`,
  ].join(', ')
}

/** A thin dark joint all around the letters, without blur: the inlay is cut into the table. */
const jointOutline = `drop-shadow(0.5px 0 0 ${joint}) drop-shadow(-0.5px 0 0 ${joint}) drop-shadow(0 0.5px 0 ${joint}) drop-shadow(0 -0.5px 0 ${joint})`

const fonts: Record<InlayFont, string> = {
  sans: 'inherit',
  serif: 'Georgia, "Times New Roman", serif',
}

const inlaid = (wood: InlayWood, font: InlayFont) => ({
  fontFamily: fonts[font],
  fontWeight: 700,
  color: woods[wood].base,
  '@supports ((background-clip: text) or (-webkit-background-clip: text))': {
    color: 'transparent',
    background: inlayWood(wood),
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
  },
  filter: jointOutline,
  '@media (forced-colors: active)': { color: 'CanvasText', background: 'none', filter: 'none' },
})

/** Heading text inlaid into the table. */
export function InlayText({ wood = 'maple', font = 'sans', component = 'span', size, children }: {
  wood?: InlayWood
  font?: InlayFont
  component?: 'h2' | 'h3' | 'p' | 'span'
  size: string
  children: ReactNode
}) {
  return <Typography component={component} sx={{ ...inlaid(wood, font), fontSize: size, lineHeight: 1.25, m: 0 }}>{children}</Typography>
}

/** A thin inlaid line, e.g. under the page title instead of the grey divider. */
export function InlayLine({ wood = 'maple' }: { wood?: InlayWood }) {
  return <Box aria-hidden="true" sx={{ height: '3px', background: inlayWood(wood), boxShadow: `0 0 0 0.75px ${joint}` }} />
}
