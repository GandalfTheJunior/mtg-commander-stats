import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import type { SxProps, Theme } from '@mui/material/styles'
import { golds, type GoldPalette, type GoldTone } from './goldPlaqueStyle'

/**
 * Gold plaque experiment for the game editor's date and outcome tiles; not approved
 * for production. Brushed, matte gold with patina towards the rim and a soft light falloff
 * from the upper left, a raised rim with grooves, and an engraved serif heading.
 * Two shapes: `riveted` (straight plate with four rivets) and `ornate` (concave corners
 * with a stepped frame). Everything is drawn with CSS and inline SVG noise; no images.
 */
export type PlaqueShape = 'riveted' | 'ornate'


// Fine horizontal brushing: stretched turbulence, kept faint so the metal stays matte.
const brushing = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><filter id="b"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 0.92  0 0 0 0 0.7  0 0 0 0.16 0"/></filter><rect width="100%" height="100%" filter="url(#b)"/></svg>',
)}")`

// Aged patina: low-frequency blotches, darkened only where the noise is strong.
const patina = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240"><filter id="p"><feTurbulence type="fractalNoise" baseFrequency="0.018 0.03" numOctaves="4" seed="3"/><feColorMatrix values="0 0 0 0 0.2  0 0 0 0 0.13  0 0 0 0 0.03  0 0 0 2.4 -1.2"/></filter><rect width="100%" height="100%" filter="url(#p)"/></svg>',
)}")`

/** Brushed gold with a light falloff from the upper left to the lower right. */
const metal = (gold: GoldPalette) => [
  brushing,
  `radial-gradient(120% 140% at 8% 0%, ${gold.highlight}55, transparent 55%)`,
  `linear-gradient(110deg, ${gold.light} 0%, ${gold.mid} 45%, ${gold.dark} 100%)`,
].join(', ')

/**
 * Patina collects towards the rim and in the frame's grooves, as on real aged metal;
 * the centre, where the engraving sits, stays calm and readable.
 */
const edgePatina = (clear: number): SxProps<Theme> => {
  const mask = `radial-gradient(farthest-side at 50% 50%, #0000 ${clear}%, #000 100%)`
  return { position: 'absolute', inset: 0, background: patina, mask, WebkitMask: mask }
}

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
function layer(shape: PlaqueShape, d: number, background: string): SxProps<Theme> {
  return {
    position: 'absolute', inset: `${d}px`, background, pointerEvents: 'none',
    ...(shape === 'ornate'
      ? { mask: concave(CORNER, d), WebkitMask: concave(CORNER, d) }
      : { borderRadius: `${Math.max(1, 5 - d / 3)}px` }),
  }
}

const rivet = (gold: GoldPalette, x: string, y: string) =>
  `radial-gradient(circle 4.5px at ${x} ${y}, ${gold.highlight} 0, ${gold.light} 1.5px, ${gold.dark} 3.5px, ${gold.deep}cc 4.5px, #0000 5px)`

export function GoldPlaque({ shape, tone = 'brass', children, sx }: { shape: PlaqueShape; tone?: GoldTone; children: ReactNode; sx?: SxProps<Theme> }) {
  const gold = golds[tone]
  const plate = shape === 'ornate'
    ? { mask: concave(CORNER, 0), WebkitMask: concave(CORNER, 0) }
    : { borderRadius: '5px' }
  return <Box sx={[{
    position: 'relative', isolation: 'isolate', color: gold.engraving,
    // The drop shadow follows the masked outline, so the plate lies on the table.
    filter: 'drop-shadow(0 3px 3px #0008) drop-shadow(0 1px 1px #0006)',
  }, ...(Array.isArray(sx) ? sx : [sx])]}>
    <Box aria-hidden="true" sx={{ position: 'absolute', inset: 0, zIndex: -1, ...plate }}>
      {/* Outer rim: dark edge, then a lit bevel, a groove and the inner field. */}
      <Box sx={layer(shape, 0, `linear-gradient(110deg, ${gold.mid}, ${gold.rim})`)} />
      <Box sx={layer(shape, 1, metal(gold))}><Box sx={edgePatina(55)} /></Box>
      <Box sx={layer(shape, shape === 'ornate' ? 6 : 7, `linear-gradient(110deg, ${gold.highlight}aa, ${gold.deep}cc)`)} />
      <Box sx={layer(shape, shape === 'ornate' ? 7 : 8, `linear-gradient(110deg, ${gold.deep}, ${gold.dark})`)} />
      <Box sx={layer(shape, shape === 'ornate' ? 8 : 9, metal(gold))}><Box sx={edgePatina(shape === 'ornate' ? 70 : 85)} /></Box>
      {shape === 'ornate' && <>
        <Box sx={layer(shape, 11, `linear-gradient(110deg, ${gold.deep}cc, ${gold.highlight}88)`)} />
        <Box sx={layer(shape, 12, metal(gold))}><Box sx={edgePatina(88)} /></Box>
      </>}
      {shape === 'riveted' && <Box sx={{ position: 'absolute', inset: 0, pointerEvents: 'none',
        background: [rivet(gold, '16px', '16px'), rivet(gold, 'calc(100% - 16px)', '16px'), rivet(gold, '16px', 'calc(100% - 16px)'), rivet(gold, 'calc(100% - 16px)', 'calc(100% - 16px)')].join(', ') }} />}
    </Box>
    <Box sx={{ position: 'relative', px: shape === 'ornate' ? 3.5 : 4, py: 2.5 }}>{children}</Box>
  </Box>
}
