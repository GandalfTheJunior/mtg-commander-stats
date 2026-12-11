import { keyframes } from '@emotion/react'

// The roll is 18px wide and overhangs the left edge by 7px at rest, like the cards' barrel (#415). It starts
// mirrored at the right edge, so the sheet is revealed from right to left behind it. The clip's left edge
// follows the roll's left edge; the generous outer margins keep the shadow and the roll's caps visible.
/** Where the roll starts its travel, mirrored at the right edge; the dialog rolls back up to it. */
export const rollStart = 'calc(100% - 11px)'
/** The sheet's clip during the unroll (#456), shared by the dialog and the game editor's player cards (#469). */
export const unrollSheet = keyframes({
  from: { clipPath: `inset(-24px -24px -24px ${rollStart})` },
  to: { clipPath: 'inset(-24px -24px -24px -7px)' },
})
/** The roll's travel during the unroll; it belongs on the sheet's `::after` barrel. */
export const unrollBarrel = keyframes({ from: { left: rollStart }, to: { left: '-7px' } })
