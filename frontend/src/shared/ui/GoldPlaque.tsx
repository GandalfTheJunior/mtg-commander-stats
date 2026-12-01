import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import type { SxProps, Theme } from '@mui/material/styles'
import { bronze as gold, plaqueFocus } from './goldPlaqueStyle'

/**
 * Bronze plaque with concave corners lying on the game editor's wood table: trial of the
 * gold plaque experiment (src/playground/GoldPlaque.tsx), not yet approved for production.
 * Brushed, matte metal with patina towards the rim and in the grooves, a soft light falloff
 * from the upper left, and a stepped frame. Drawn with CSS and inline SVG noise; no images.
 */

// Fine horizontal brushing: stretched turbulence, kept faint so the metal stays matte.
const brushing = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><filter id="b"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 0.92  0 0 0 0 0.7  0 0 0 0.16 0"/></filter><rect width="100%" height="100%" filter="url(#b)"/></svg>',
)}")`

// Aged patina: low-frequency blotches, darkened only where the noise is strong.
const patina = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240"><filter id="p"><feTurbulence type="fractalNoise" baseFrequency="0.018 0.03" numOctaves="4" seed="3"/><feColorMatrix values="0 0 0 0 0.2  0 0 0 0 0.13  0 0 0 0 0.03  0 0 0 2.4 -1.2"/></filter><rect width="100%" height="100%" filter="url(#p)"/></svg>',
)}")`

const metal = [
  brushing,
  `radial-gradient(120% 140% at 8% 0%, ${gold.highlight}55, transparent 55%)`,
  `linear-gradient(110deg, ${gold.light} 0%, ${gold.mid} 45%, ${gold.dark} 100%)`,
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

/** Patina towards the rim; `clear` is the share of the centre that stays free of it. */
const edgePatina = (clear: number): SxProps<Theme> => {
  const mask = `radial-gradient(farthest-side at 50% 50%, #0000 ${clear}%, #000 100%)`
  return { position: 'absolute', inset: 0, background: patina, mask, WebkitMask: mask }
}

export function GoldPlaque({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return <Box sx={[{
    position: 'relative', isolation: 'isolate', color: gold.engraving,
    // The drop shadow follows the masked outline, so the plate lies on the table.
    filter: 'drop-shadow(0 3px 3px #0008) drop-shadow(0 1px 1px #0006)',
    // Focus stays visible on the metal (the editor's default outline is gold).
    '&& :focus-visible, && .Mui-focusVisible': plaqueFocus,
  }, ...(Array.isArray(sx) ? sx : [sx])]}>
    <Box aria-hidden="true" sx={{ position: 'absolute', inset: 0, zIndex: -1, mask: concave(CORNER, 0), WebkitMask: concave(CORNER, 0) }}>
      {/* Outer rim: dark edge, then a lit bevel, two grooves and the inner field. */}
      <Box sx={layer(0, `linear-gradient(110deg, ${gold.mid}, ${gold.rim})`)} />
      <Box sx={layer(1, metal)}><Box sx={edgePatina(55)} /></Box>
      <Box sx={layer(6, `linear-gradient(110deg, ${gold.highlight}aa, ${gold.deep}cc)`)} />
      <Box sx={layer(7, `linear-gradient(110deg, ${gold.deep}, ${gold.dark})`)} />
      <Box sx={layer(8, metal)}><Box sx={edgePatina(70)} /></Box>
      <Box sx={layer(11, `linear-gradient(110deg, ${gold.deep}cc, ${gold.highlight}88)`)} />
      <Box sx={layer(12, metal)}><Box sx={edgePatina(88)} /></Box>
    </Box>
    <Box sx={{ position: 'relative', px: 3.5, py: 2.5 }}>{children}</Box>
  </Box>
}
