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

// #509: a dialog's blank sheet waits as a closed roll at the bottom, travels
// up with gentle acceleration and weight, then settles once past its edge.
// 550 ms of travel and 100 ms of settling; the menu keeps `revealUp`/`rollUp`.
const settled = '84.6%'
const travelling = { animationTimingFunction: 'cubic-bezier(.5, 0, .2, 1)' }
const settling = { animationTimingFunction: 'cubic-bezier(.45, 0, .55, 1)' }
export const closedSheetClip = up(farEdge)
export const closedRoll = movingRoll(travel)
// #509: an invisible wait while the content is still being prepared, bounded by its duration.
export const waitPrepared = keyframes({ from: { opacity: 0 }, to: { opacity: 0 } })
// Holds the closed roll in place; its end tells that the closed state has been on screen for the hold.
export const holdClosed = keyframes({ from: { clipPath: up(farEdge) }, to: { clipPath: up(farEdge) } })
export const sheetUp = keyframes({
  from: { clipPath: `var(--roll-clip, ${up(farEdge)})`, ...travelling },
  [settled]: { clipPath: up('-8px'), ...settling },
  to: { clipPath: up(nearEdge) },
})
export const sheetRollUp = keyframes({
  from: { ...movingRoll(`var(--roll-offset, ${travel})`), ...travelling },
  [settled]: { ...movingRoll('translateY(-2px)'), ...settling },
  to: movingRoll('translateY(0)'),
})
// Ink fades in on the settled sheet and out again before it rolls down;
// seals lift off the paper while the ink fades. Both leave from the state
// the closing sheet captured (`--fade-from`, `--seal-from`), so ink or a seal
// interrupted while still appearing never jumps back to fully visible.
export const inkIn = keyframes({ from: { opacity: 0 } })
export const inkOut = keyframes({ from: { opacity: 'var(--fade-from, 1)' }, to: { opacity: 0 } })
export const sealOff = keyframes({
  from: { opacity: 'var(--fade-from, 1)', transform: 'var(--seal-from, none)' },
  to: { opacity: 0, transform: 'translateY(-8px) scale(1.12)' },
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
