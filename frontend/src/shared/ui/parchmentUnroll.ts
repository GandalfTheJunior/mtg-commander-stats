import { keyframes } from '@emotion/react'
import { barrelLayers } from './parchmentPaper'

// The roll is 18px wide and overhangs the left edge by 7px at rest, like the cards' barrel (#415). It starts
// mirrored at the right edge, so the sheet is revealed from right to left behind it. The clip's left edge
// follows the roll's left edge; the generous outer margins keep the shadow and the roll's caps visible.
const rollStart = 'calc(100% - 11px)'
/** The player cards keep their horizontal unroll (#469). */
export const unrollSheet = keyframes({
  from: { clipPath: `inset(-24px -24px -24px ${rollStart})` },
  to: { clipPath: 'inset(-24px -24px -24px -7px)' },
})
/** The roll's travel during the unroll; it belongs on the sheet's `::after` barrel. */
export const unrollBarrel = keyframes({ from: { left: rollStart }, to: { left: '-7px' } })

// #468, #480: the same geometry turned on its side. Keep the caps and shadow outside the moving clip edge.
const rolled = { clipPath: `inset(${rollStart} -24px -24px -24px)` }
const unrolled = { clipPath: 'inset(-7px -24px -24px -24px)' }
export const revealUp = keyframes({ from: rolled, to: unrolled })
export const concealDown = keyframes({ from: unrolled, to: rolled })
export const rollUp = keyframes({ from: { top: rollStart }, to: { top: '-7px' } })
export const rollDown = keyframes({ from: { top: '-7px' }, to: { top: rollStart } })

// Rotate the upright three-part artwork inside a size container. The caps keep their shape at any sheet width.
export const topRollSx = {
  position: 'absolute', top: -7, height: 18, zIndex: 2, pointerEvents: 'none', containerType: 'size',
  '&::after': {
    content: '""', position: 'absolute', top: 0, left: 0, width: '100cqh', height: '100cqw', background: barrelLayers,
    transformOrigin: 'top left', transform: 'translateX(100cqw) rotate(90deg)',
  },
} as const
