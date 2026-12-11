import { createContext, useContext, useState, type ReactNode } from 'react'
import { keyframes } from '@emotion/react'
import Dialog, { type DialogProps } from '@mui/material/Dialog'
import { ThemeProvider, type SxProps, type Theme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { parchmentTheme } from '../../theme/theme'
import { barrelLayers, parchmentPaper } from './parchmentPaper'
import { WaxSealButton, type WaxSealButtonProps } from './WaxSealButton'

/** #456: the roll travels from the right edge to its resting place on the left in this time. */
export const UNROLL_DURATION = 450
/** On closing the roll travels back to the right edge, rolling the sheet up, in this time. */
export const ROLL_UP_DURATION = 350

// The roll is 18px wide and overhangs the left edge by 7px at rest, like the cards' barrel (#415). It starts
// mirrored at the right edge, so the sheet is revealed from right to left behind it. The clip's left edge
// follows the roll's left edge; the generous outer margins keep the shadow and the roll's caps visible.
const rollStart = 'calc(100% - 11px)'
const unrollSheet = keyframes({
  from: { clipPath: `inset(-24px -24px -24px ${rollStart})` },
  to: { clipPath: 'inset(-24px -24px -24px -7px)' },
})
const unrollBarrel = keyframes({ from: { left: rollStart }, to: { left: '-7px' } })
const rollUpSheet = keyframes({
  from: { clipPath: 'inset(-24px -24px -24px -7px)' },
  to: { clipPath: `inset(-24px -24px -24px ${rollStart})` },
})
const rollUpBarrel = keyframes({ from: { left: '-7px' }, to: { left: rollStart } })
/** Ease-out of the unroll, shared with the parchment menu (#468). */
export const UNROLL_EASING = 'cubic-bezier(.2, .7, .3, 1)'
const closingEasing = 'cubic-bezier(.5, 0, .75, .4)'

const paperSx = (open: boolean) => (theme: Theme) => {
  const paper = parchmentPaper(theme)
  return {
    position: 'relative', isolation: 'isolate', overflow: 'visible', color: 'text.primary',
    ...paper,
    '&::before': { ...paper['&::before'], zIndex: -1 },
    // The roll lies on top of the sheet while it travels and rests in the left gutter afterwards.
    '&::after': {
      content: '""', position: 'absolute', left: -7, top: -3, bottom: -3, width: 18, zIndex: 2, pointerEvents: 'none',
      background: barrelLayers,
      animation: open ? `${unrollBarrel} ${UNROLL_DURATION}ms ${UNROLL_EASING}` : `${rollUpBarrel} ${ROLL_UP_DURATION}ms ${closingEasing} forwards`,
    },
    animation: open ? `${unrollSheet} ${UNROLL_DURATION}ms ${UNROLL_EASING}` : `${rollUpSheet} ${ROLL_UP_DURATION}ms ${closingEasing} forwards`,
    '@media (prefers-reduced-motion: reduce)': { animation: 'none', '&::after': { animation: 'none' } },
    '@media (forced-colors: active)': { borderColor: 'CanvasText', '&::before, &::after': { display: 'none' } },
  } as const
}

export type ParchmentDialogProps = Omit<DialogProps, 'slotProps' | 'transitionDuration' | 'TransitionComponent'> & {
  /** Extra styles for the sheet (the dialog paper), such as margins and size. */
  paperSx?: SxProps<Theme>
  /** Called once the dialog has fully left after closing, so the owner can unmount it. */
  onExited?: () => void
  /** Called once the dialog has entered (immediately after opening, as the sheet appears at once). */
  onEntered?: () => void
}

/** The moment (`performance.now()`) the current opening's sheet has unrolled (#457). */
const UnrolledAt = createContext<number | null>(null)

/** Mounts with the dialog's content, so it starts a new clock for each opening. */
function OpeningClock({ children }: { children: ReactNode }) {
  const [unrolledAt] = useState(() => performance.now() + UNROLL_DURATION)
  return <UnrolledAt.Provider value={unrolledAt}>{children}</UnrolledAt.Provider>
}

/**
 * A wax seal for a parchment dialog's main action (#457): stamped on once per opening after the sheet has unrolled;
 * a seal that appears later is stamped at once. `stampOffset` staggers a second seal. Outside a parchment dialog it
 * is not stamped.
 */
export function DialogSeal({ stampOffset = 0, ...props }: Omit<WaxSealButtonProps, 'stampDelay'> & { stampOffset?: number }) {
  const unrolledAt = useContext(UnrolledAt)
  const [delay] = useState(() => unrolledAt === null ? undefined : Math.max(0, Math.round(unrolledAt - performance.now())) + stampOffset)
  return <WaxSealButton {...props} stampDelay={delay} />
}

/**
 * A dialog on a parchment sheet with the rolled edge on the left (#456). On opening the roll unrolls from the
 * right edge to the left and reveals the sheet; on closing it rolls up again from left to right before the
 * dialog disappears (keep it mounted with `open={false}` until `onExited`). Under reduced motion it appears and
 * leaves at once. Content uses `parchmentTheme` (dark ink). Focus handling, Escape and backdrop closing are the MUI
 * dialog's own; the animation only clips the visible area, so the dialog is usable and named from the start.
 */
export function ParchmentDialog({ paperSx: extra, onExited, onEntered, children, ...props }: ParchmentDialogProps) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true })
  return <ThemeProvider theme={parchmentTheme}>
    <Dialog {...props} data-parchment-dialog=""
      // The sheet appears at once and unrolls; only the backdrop fades. On closing the sheet stays opaque while it
      // rolls up (a step at the very end) and the backdrop fades out alongside.
      transitionDuration={reducedMotion ? 0 : { enter: 0, exit: ROLL_UP_DURATION }}
      slotProps={{
        transition: { easing: { exit: 'step-end' }, onExited, onEntered },
        backdrop: { transitionDuration: reducedMotion ? 0 : { enter: 225, exit: ROLL_UP_DURATION } },
        paper: { sx: [paperSx(props.open), ...(Array.isArray(extra) ? extra : [extra])] },
      }}>
      <OpeningClock>{children}</OpeningClock>
    </Dialog>
  </ThemeProvider>
}
