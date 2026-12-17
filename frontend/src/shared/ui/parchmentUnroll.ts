import { keyframes } from '@emotion/react'
import { barrelLayers } from './parchmentPaper'

/*
 * #543: the roll and the reveal edge move as one unit. While a sheet rolls, the sheet element itself is the roll's
 * carriage: the roll rides on it and a window (a static clip) that moves with it shows only what lies behind the roll.
 * The carriage moves by `transform` alone; its paint (`::before`, `::after`) and any content that shows while it moves
 * travel the opposite way, so on screen the paper stays still. Only transforms animate, so the browser can run the
 * motion off the main thread: however busy the page is, the roll cannot leave the paper edge.
 *
 * The carriage stands in its own place while the roll is closed at the far edge and moves only backwards (up or left)
 * from there, so nothing ever extends the page's scrollable area or moves a focused control out of view. At rest the
 * sheet drops the carriage again: its roll lies on the near edge and nothing is transformed; the last frame of an
 * unroll matches that rest exactly.
 *
 * Offsets count in the sheet's own border box. The 18px roll overhangs its resting edge by 7px, so the carriage rests
 * 6px short of the sheet's full size (`atRest`), and its window starts 12px before its far edge.
 */
const atRest = 'calc(6px - 100%)'
const overshoot = 'calc(4px - 100%)'
const paintAtRest = 'calc(100% - 6px)'
const paintOvershoot = 'calc(100% - 4px)'
// Content is sized by its own box, not the sheet's: it moves by the sheet's measured size (`--travel`, set by the
// caller), falling back to its own size.
const inkAtRest = 'calc(var(--travel, 100%) - 6px)'
const inkOvershoot = 'calc(var(--travel, 100%) - 4px)'

/** The window while the sheet moves: from the roll's leading edge onwards, with room for the shadow. */
export const verticalWindow = 'inset(calc(100% - 12px) -24px calc(-100% - 24px))'
export const horizontalWindow = 'inset(-24px calc(-100% - 24px) -24px calc(100% - 12px))'
/** Where the roll rides while the sheet moves: on the carriage's far edge (offsets within the sheet's padding box). */
export const closedRollTop = 'calc(100% - 11px)'
export const closedRollLeft = 'calc(100% - 11px)'

const shift = (axis: 'X' | 'Y', offset: string) => ({ transform: `translate${axis}(${offset})` })

// #507: the menu and the player cards start gently, gather speed and pass their resting edge by 2px once.
export const UNROLL_EASING = 'cubic-bezier(.32, 0, .28, 1)'
const unroll = (axis: 'X' | 'Y', over: string, rest: string) =>
  keyframes({ from: shift(axis, '0'), '80%': shift(axis, over), to: shift(axis, rest) })

/** #468: the menu sheet, its paint and its list; the roll travels up from the bottom edge. */
export const menuSheetUp = unroll('Y', overshoot, atRest)
export const menuPaintUp = unroll('Y', paintOvershoot, paintAtRest)
export const menuInkUp = unroll('Y', inkOvershoot, inkAtRest)
/** #469: a player card, its paint and its content; the roll travels from the right edge to the left. */
export const cardSheetLeft = unroll('X', overshoot, atRest)
export const cardPaintLeft = unroll('X', paintOvershoot, paintAtRest)
export const cardInkLeft = unroll('X', inkOvershoot, inkAtRest)

// #509: a dialog's blank sheet waits as a closed roll at the bottom, travels up with gentle acceleration and weight,
// then settles once past its edge: 550 ms of travel and 100 ms of settling. Its content does not show while it moves.
const settled = '84.6%'
const travelling = { animationTimingFunction: 'cubic-bezier(.5, 0, .2, 1)' }
const settling = { animationTimingFunction: 'cubic-bezier(.45, 0, .55, 1)' }
// #509: an invisible wait while the content is still being prepared, bounded by its duration.
export const waitPrepared = keyframes({ from: { opacity: 0 }, to: { opacity: 0 } })
// Holds the closed roll in place; its end tells that the closed state has been on screen for the hold.
export const holdClosed = keyframes({ from: shift('Y', '0'), to: shift('Y', '0') })
// A dialog can change direction before reaching either edge (#507): it then leaves from the offsets it had
// (`--roll-offset` for the sheet, `--paint-offset` for its paint).
const travel = (offset: string, over: string, rest: string) => keyframes({
  from: { transform: `var(--${offset}, translateY(0))`, ...travelling },
  [settled]: { ...shift('Y', over), ...settling },
  to: shift('Y', rest),
})
const rollDown = (offset: string, rest: string) => keyframes({ from: { transform: `var(--${offset}, translateY(${rest}))` }, to: shift('Y', '0') })
export const sheetUp = travel('roll-offset', overshoot, atRest)
export const paintUp = travel('paint-offset', paintOvershoot, paintAtRest)
export const sheetDown = rollDown('roll-offset', atRest)
export const paintDown = rollDown('paint-offset', paintAtRest)
/**
 * #548: a covered sheet closing beneath another one disappears at once, without rolling up. Hidden rather than
 * transparent, so it is not raised onto a layer of its own that would have to be painted again as the close starts.
 */
export const vanish = keyframes({ from: { visibility: 'hidden' }, to: { visibility: 'hidden' } })

// Ink fades in on the settled sheet and out again before it rolls down;
// seals lift off the paper while the ink fades. Both leave from the state
// the closing sheet captured (`--fade-from`, `--seal-from`), so ink or a seal
// interrupted while still appearing never jumps back to fully visible.
/**
 * #543: a revealed dialog fades its content while its sheet already stands lifted for the roll-up (the sheet's first
 * keyframe applies during the fade's delay); this holds the content where it rests against that lift. The sheet's
 * height is measured into `--travel` when it starts to roll up.
 */
export const inkHeldAtRest = shift('Y', inkAtRest)
export const inkIn = keyframes({ from: { opacity: 0 } })
export const inkOut = keyframes({ from: { opacity: 'var(--fade-from, 1)' }, to: { opacity: 0 } })
export const sealOff = keyframes({
  from: { opacity: 'var(--fade-from, 1)', transform: 'var(--seal-from, none)' },
  to: { opacity: 0, transform: 'translateY(-8px) scale(1.12)' },
})

/** Positions the roll on the sheet it rides on; the roll itself never animates. */
export const rollTrackSx = { position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2 } as const

// Rotate the upright three-part artwork inside a size container. The caps keep their shape at any sheet width.
export const topRollSx = {
  position: 'absolute', top: -7, height: 18, zIndex: 2, pointerEvents: 'none', containerType: 'size',
  '&::after': {
    content: '""', position: 'absolute', top: 0, left: 0, width: '100cqh', height: '100cqw', background: barrelLayers,
    transformOrigin: 'top left', transform: 'translateX(100cqw) rotate(90deg)',
  },
} as const

/**
 * #543: the sheet's size along its travel, for content that moves against it. Set as the roll track mounts, before the
 * browser paints the first frame of the unroll.
 */
export function measureTravel(axis: 'X' | 'Y') {
  return (track: HTMLElement | null) => {
    const sheet = track?.parentElement
    if (!sheet) return
    // Unrounded: the sheet's own transform percentages use its fractional size.
    const { width, height } = sheet.getBoundingClientRect()
    sheet.style.setProperty('--travel', `${axis === 'Y' ? height : width}px`)
  }
}
