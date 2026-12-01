import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import type { SxProps, Theme } from '@mui/material/styles'
import type { Marble } from '../../theme/theme'

/**
 * Polished cream marble plaque with gold veins and concave corners (#395), approved only for
 * the game editor's date and outcome sections, where it lies on the wood table (#392).
 * The stone has irregular main veins, finer secondary veins and soft clouding, a sheen from
 * the upper left, and a stepped frame cut into it. Drawn with CSS gradients and inline SVG
 * noise; no images. Colours: `palette.marble`. The plate is decorative; the content keeps
 * its own semantics.
 */

const rgb = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3))

/** Alpha table that is opaque only in a narrow band around `index` of `size` steps. */
const band = (index: number, peak: number, side: number, size = 50) =>
  Array.from({ length: size }, (_, k) => k === index ? peak : Math.abs(k - index) === 1 ? side : 0).join(' ')

const svg = (width: number, height: number, filter: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><filter id="f" x="0" y="0" width="100%" height="100%">${filter}</filter><rect width="100%" height="100%" filter="url(#f)"/></svg>`,
  )}")`

/**
 * Veins as isolines of fractal noise: the stone is coloured only where the noise crosses a
 * narrow band. The band sits away from 0.5, where Perlin noise passes through its lattice
 * points and would leave a dotted grid.
 */
function veins(colour: string, seed: number, frequency: string, octaves: number, table: string) {
  const [r, g, b] = rgb(colour)
  return svg(600, 360, `<feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="${octaves}" seed="${seed}"/>`
    + `<feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  1 0 0 0 0"/>`
    + `<feComponentTransfer><feFuncA type="table" tableValues="${table}"/></feComponentTransfer>`)
}

/** Soft clouding inside the stone. */
function clouds(colour: string) {
  const [r, g, b] = rgb(colour)
  return svg(500, 300, '<feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="4" seed="5"/>'
    + `<feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  0 0 0 1.6 -0.75"/>`)
}

const stone = (m: Marble) => [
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

/** One layer of the stepped frame: the full shape inset by `inset` pixels, painted from the marble tokens. */
function Layer({ inset, paint }: { inset: number; paint: (m: Marble) => string }) {
  return <Box sx={theme => ({
    position: 'absolute', inset: `${inset}px`, background: paint(theme.palette.marble), pointerEvents: 'none',
    mask: concave(CORNER, inset), WebkitMask: concave(CORNER, inset),
  })} />
}

export function MarblePlaque({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return <Box data-marble-plaque="" sx={[theme => ({
    position: 'relative', isolation: 'isolate', color: theme.palette.marble.engraving,
    // The drop shadow follows the masked outline, so the plate lies on the table.
    filter: 'drop-shadow(0 3px 3px #0008) drop-shadow(0 1px 1px #0006)',
    // The editor's default focus outline is gold, which disappears on the light stone.
    '&& :focus-visible, && .Mui-focusVisible': { outline: `3px solid ${theme.palette.marble.focus}`, outlineOffset: 2 },
  }), ...(Array.isArray(sx) ? sx : [sx])]}>
    <Box aria-hidden="true" sx={{ position: 'absolute', inset: 0, zIndex: -1, mask: concave(CORNER, 0), WebkitMask: concave(CORNER, 0) }}>
      {/* The same stone throughout; the frame is cut into it as a lit bevel and two grooves. */}
      <Layer inset={0} paint={m => `linear-gradient(110deg, ${m.base}, ${m.groove})`} />
      <Layer inset={1} paint={stone} />
      <Layer inset={6} paint={m => `linear-gradient(110deg, ${m.highlight}, ${m.groove})`} />
      <Layer inset={7} paint={m => `linear-gradient(110deg, ${m.groove}, ${m.shade})`} />
      <Layer inset={8} paint={stone} />
      <Layer inset={11} paint={m => `linear-gradient(110deg, ${m.groove}cc, ${m.highlight})`} />
      <Layer inset={12} paint={stone} />
    </Box>
    <Box sx={{ position: 'relative', px: 3.5, py: 2.5 }}>{children}</Box>
  </Box>
}
