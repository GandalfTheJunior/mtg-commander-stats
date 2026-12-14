import { keyframes } from '@emotion/react'
import { barrelLayers } from './parchmentPaper'

// The 18px roll overhangs its resting edge by 7px. Mirror that position
// across the padding box. Clip coordinates include the sheet's 1px border.
const farEdge = 'calc(100% - 12px)'
const nearEdge = '-6px'
const travel = 'translateY(calc(100cqh - 4px))'

// Both layers pass the resting edge by just 2px, independent of sheet
// size, then settle once. Each segment starts and ends at rest.
export const UNROLL_EASING = 'cubic-bezier(.32, 0, .28, 1)'
const up = (edge: string) => `inset(${edge} -24px -24px -24px)`
const left = (edge: string) => `inset(-24px -24px -24px ${edge})`

export const unrollSheet = keyframes({
  from: { clipPath: left(farEdge) },
  '80%': { clipPath: left('-8px') },
  to: { clipPath: left(nearEdge) },
})
export const unrollBarrel = keyframes({
  from: { transform: 'translateX(calc(100cqw - 4px))' },
  '80%': { transform: 'translateX(-2px)' },
  to: { transform: 'translateX(0)' },
})

// Dialogs can change direction before reaching either edge (#507).
export const revealUp = keyframes({
  from: { clipPath: `var(--roll-clip, ${up(farEdge)})` },
  '80%': { clipPath: up('-8px') },
  to: { clipPath: up(nearEdge) },
})
// The SVG shaft has a translucent leading edge. Back it while moving
// so letters cannot show through ahead of the roll. Leave the caps clear.
const movingRoll = (transform: string) => ({
  transform, background: 'linear-gradient(#9B703D, #9B703D) center top / calc(100% - 18px) 3px no-repeat',
})
export const rollUp = keyframes({
  from: movingRoll(`var(--roll-offset, ${travel})`),
  '80%': movingRoll('translateY(-2px)'),
  to: movingRoll('translateY(0)'),
})
export const concealDown = keyframes({
  from: { clipPath: `var(--roll-clip, ${up(nearEdge)})` },
  to: { clipPath: up(farEdge) },
})
export const rollDown = keyframes({
  from: movingRoll('var(--roll-offset, translateY(0))'),
  to: movingRoll(travel),
})

// A separate size container lets the transform follow changes in sheet
// height without imposing size containment on the content itself.
export const rollTrackSx = {
  position: 'absolute', inset: 0, containerType: 'size', pointerEvents: 'none', zIndex: 2,
} as const

// Rotate the upright three-part artwork inside a size container. The caps keep their shape at any sheet width.
export const topRollSx = {
  position: 'absolute', top: -7, height: 18, zIndex: 2, pointerEvents: 'none', containerType: 'size',
  '&::after': {
    content: '""', position: 'absolute', top: 0, left: 0, width: '100cqh', height: '100cqw', background: barrelLayers,
    transformOrigin: 'top left', transform: 'translateX(100cqw) rotate(90deg)',
  },
} as const
