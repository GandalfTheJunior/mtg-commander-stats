import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import type { SxProps, Theme } from '@mui/material/styles'
import { marbles, plaqueFocus, type MarblePalette, type MarbleTone } from './marblePlaqueStyle'

/**
 * Polished marble plaque with concave corners lying on the game editor's wood table:
 * trial after the gold plaque experiment, not yet approved for production. The stone has
 * irregular main veins, finer secondary veins and soft clouding, a sheen from the upper
 * left and a stepped frame. Drawn with CSS and inline SVG noise; no images.
 */

const rgb = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ')

/** Alpha table that is opaque only in a narrow band around `index` of `size` steps. */
const band = (index: number, peak: number, side: number, size = 50) =>
  Array.from({ length: size }, (_, k) => k === index ? peak : Math.abs(k - index) === 1 ? side : 0).join(' ')

/**
 * Veins as isolines of fractal noise: the stone is coloured only where the noise crosses a
 * narrow band. The band sits away from 0.5, where Perlin noise passes through its lattice
 * points and would leave a dotted grid.
 */
function veins(colour: string, seed: number, frequency: string, octaves: number, table: string) {
  const [r, g, b] = rgb(colour).split(' ')
  return `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360"><filter id="v" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="${octaves}" seed="${seed}"/><feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  1 0 0 0 0"/><feComponentTransfer><feFuncA type="table" tableValues="${table}"/></feComponentTransfer></filter><rect width="100%" height="100%" filter="url(#v)"/></svg>`,
  )}")`
}

/** Soft clouding inside the stone. */
function clouds(colour: string) {
  const [r, g, b] = rgb(colour).split(' ')
  return `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="300"><filter id="c"><feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="4" seed="5"/><feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  0 0 0 1.6 -0.75"/></filter><rect width="100%" height="100%" filter="url(#c)"/></svg>`,
  )}")`
}

const stone = (m: MarblePalette) => [
  veins(m.vein, 11, '0.004 0.007', 4, band(31, 1, 0.35)),
  veins(m.fineVein, 29, '0.006 0.018', 3, band(18, 0.5, 0.15)),
  clouds(m.cloud),
  'radial-gradient(120% 140% at 8% 0%, #ffffff66, transparent 55%)',
  `linear-gradient(110deg, ${m.light}, ${m.base} 50%, ${m.shade})`,
].join(', ')

const CORNER = 16

/** Mask for a plate with concave corners of radius `r`, inset by `d` from the outer plate. */
function concave(r: number, d: number) {
  const at = (x: string, y: string) => `radial-gradient(circle ${r + d}px at ${x} ${y}, #0000 98%, #000) `
  const near = `${-d}px`, far = `calc(100% + ${d}px)`
  return [
    `${at(near, near)}top left / 51% 51% no-repeat`,
    `${at(far, near)}top right / 51% 51% no-repeat`,
    `${at(near, far)}bottom left / 51% 51% no-repeat`,
    `${at(far, far)}bottom right / 51% 51% no-repeat`,
  ].join(', ')
}

/** One layer of the stepped frame: a full-size shape inset by `d` pixels. */
const layer = (d: number, background: string): SxProps<Theme> => ({
  position: 'absolute', inset: `${d}px`, background, pointerEvents: 'none', mask: concave(CORNER, d), WebkitMask: concave(CORNER, d),
})

export function MarblePlaque({ tone = 'cream', children, sx }: { tone?: MarbleTone; children: ReactNode; sx?: SxProps<Theme> }) {
  const m = marbles[tone], surface = stone(m)
  return <Box sx={[{
    position: 'relative', isolation: 'isolate', color: m.engraving,
    // The drop shadow follows the masked outline, so the plate lies on the table.
    filter: 'drop-shadow(0 3px 3px #0008) drop-shadow(0 1px 1px #0006)',
    // Focus stays visible on the light stone (the editor's default outline is gold).
    '&& :focus-visible, && .Mui-focusVisible': plaqueFocus,
  }, ...(Array.isArray(sx) ? sx : [sx])]}>
    <Box aria-hidden="true" sx={{ position: 'absolute', inset: 0, zIndex: -1, mask: concave(CORNER, 0), WebkitMask: concave(CORNER, 0) }}>
      {/* The same stone throughout; the frame is cut into it as a lit bevel and two grooves. */}
      <Box sx={layer(0, `linear-gradient(110deg, ${m.base}, ${m.groove})`)} />
      <Box sx={layer(1, surface)} />
      <Box sx={layer(6, `linear-gradient(110deg, ${m.highlight}, ${m.groove})`)} />
      <Box sx={layer(7, `linear-gradient(110deg, ${m.groove}, ${m.shade})`)} />
      <Box sx={layer(8, surface)} />
      <Box sx={layer(11, `linear-gradient(110deg, ${m.groove}cc, ${m.highlight})`)} />
      <Box sx={layer(12, surface)} />
    </Box>
    <Box sx={{ position: 'relative', px: 3.5, py: 2.5 }}>{children}</Box>
  </Box>
}
