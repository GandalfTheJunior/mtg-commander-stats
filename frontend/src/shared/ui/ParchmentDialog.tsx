import { createContext, useContext, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import Dialog, { type DialogProps } from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import { ThemeProvider, type SxProps, type Theme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { parchmentTheme } from '../../theme/theme'
import { parchmentPaper } from './parchmentPaper'
import { UNROLL_EASING, rollTrackSx, concealDown, revealUp, rollDown, rollUp, topRollSx } from './parchmentUnroll'
import { sealActionsSx } from './parchmentDialogSx'
import { WaxSealButton, type WaxSealButtonProps } from './WaxSealButton'

export const UNROLL_DURATION = 450
export const ROLL_UP_DURATION = 350
const closingEasing = 'cubic-bezier(.36, 0, .66, .72)'
const rollSelector = '& > [data-roll-track] > [data-parchment-roll]'

const paperSx = (theme: Theme) => {
  const paper = parchmentPaper(theme)
  return {
    position: 'relative', isolation: 'isolate', overflow: 'visible', color: 'text.primary',
    ...paper,
    '&::before': { ...paper['&::before'], zIndex: -1 },
    '& > [data-roll-track]': rollTrackSx,
    animation: `${revealUp} ${UNROLL_DURATION}ms ${UNROLL_EASING}`,
    [rollSelector]: { ...topRollSx, left: -1, right: -1, overflow: 'clip', animation: `${rollUp} ${UNROLL_DURATION}ms ${UNROLL_EASING}` },
    '&[data-rolling-up]': {
      animation: `${concealDown} ${ROLL_UP_DURATION}ms ${closingEasing} forwards`,
      [rollSelector]: { animation: `${rollDown} ${ROLL_UP_DURATION}ms ${closingEasing} forwards` },
    },
    '@media (prefers-reduced-motion: reduce)': {
      '&&': { animation: 'none', [rollSelector]: { animation: 'none' } },
    },
    '@media (forced-colors: active)': { borderColor: 'CanvasText', '&::before, & > [data-roll-track] > [data-parchment-roll]': { display: 'none' } },
  } as const
}

// Read the outgoing animation only on reversal, before switching keyframes.
// The paper and roll share the same lifetime, including a cancelled exit.
function DialogRoll({ open }: { open: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const roll = ref.current!
    const paper = roll.parentElement!.parentElement!
    if (paper.hasAttribute('data-rolling-up') === !open) return
    const clip = getComputedStyle(paper).clipPath
    const offset = getComputedStyle(roll).transform
    if (clip && clip !== 'none' && offset && offset !== 'none') {
      paper.style.setProperty('--roll-clip', clip)
      roll.style.setProperty('--roll-offset', offset)
    } else {
      paper.style.removeProperty('--roll-clip')
      roll.style.removeProperty('--roll-offset')
    }
    paper.toggleAttribute('data-rolling-up', !open)
  }, [open])
  return <span data-roll-track=""><span ref={ref} data-parchment-roll="" aria-hidden="true" /></span>
}

export type ParchmentDialogProps = Omit<DialogProps, 'slotProps' | 'transitionDuration' | 'TransitionComponent'> & {
  /** Keep an open sheet at rest beneath another dialog without accepting input. */
  covered?: boolean
  /** Extra styles for the sheet (the dialog paper), such as margins and size. */
  paperSx?: SxProps<Theme>
  /** Called once the dialog has fully left after closing, so the owner can unmount it. */
  onExited?: () => void
  /** Called once the dialog has opened, for example to move the initial focus (#462). */
  onEntered?: () => void
}

/**
 * A dialog on a parchment sheet with the rolled edge on top (#480). The roll travels up from the bottom
 * to reveal the sheet, then returns to the bottom on close before the
 * dialog disappears (keep it mounted with `open={false}` until `onExited`). Under reduced motion it appears and
 * leaves at once. Content uses `parchmentTheme` (dark ink). Focus handling, Escape and backdrop closing are the MUI
 * dialog's own; the animation only clips the visible area, so the dialog is usable and named from the start.
 * While the sheet rolls up it is no longer modal (#462): the page is exposed to assistive technology again and the
 * owner may move the focus back at once, while the closing dialog is hidden, its sheet inert and further close
 * requests ignored, so a stale click, Escape or backdrop click can never repeat the action that closed it. The fading
 * backdrop still takes pointer input until the dialog has left.
 */
export function ParchmentDialog({ paperSx: extra, covered = false, onExited, onEntered, onClose, children, ...props }: ParchmentDialogProps) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true })
  const inert = !props.open || covered
  // #462: each opening gets its own content, which notes when the sheet will have unrolled.
  const [opening, setOpening] = useState({ open: props.open, count: 0 })
  if (opening.open !== props.open) setOpening({ open: props.open, count: opening.count + (props.open ? 1 : 0) })
  return <ThemeProvider theme={parchmentTheme}>
    <Dialog {...props} data-parchment-dialog="" onClose={(event, reason) => { if (!inert) onClose?.(event, reason) }}
      // #462: on closing the dialog stops being modal at once (the page is no longer hidden from assistive technology
      // and focus may return), while the sheet itself rolls up hidden and inert.
      closeAfterTransition={false}
      // The sheet appears at once and unrolls; only the backdrop fades. On closing the sheet stays opaque while it
      // rolls up (a step at the very end) and the backdrop fades out alongside.
      transitionDuration={reducedMotion ? 0 : { enter: 0, exit: ROLL_UP_DURATION }}
      slotProps={{
        transition: { easing: { exit: 'step-end' }, onEntered, onExited },
        backdrop: { transitionDuration: reducedMotion ? 0 : { enter: 225, exit: ROLL_UP_DURATION } },
        paper: {
          inert, 'aria-hidden': inert || undefined,
          // Also guard synthetic clicks dispatched directly to a stale control.
          onClickCapture: inert ? (event: MouseEvent) => event.stopPropagation() : undefined,
          sx: [paperSx, ...(Array.isArray(extra) ? extra : [extra])],
        },
      }}>
      <DialogRoll open={props.open} />
      <Opening key={opening.count}>{children}</Opening>
    </Dialog>
  </ThemeProvider>
}

/** The moment (`performance.now()`) the current opening's sheet has unrolled (#457, #462). */
const UnrolledAt = createContext<number | null>(null)

/** Mounts with each opening's content (keyed per opening), so it starts a new clock for each opening. */
function Opening({ children }: { children: ReactNode }) {
  const [unrolledAt] = useState(() => performance.now() + UNROLL_DURATION)
  return <UnrolledAt.Provider value={unrolledAt}>{children}</UnrolledAt.Provider>
}

/**
 * A wax seal for a parchment dialog's main action (#457, #462): stamped on once per opening after the sheet has
 * unrolled; a seal that appears later is stamped at once. `stampOffset` staggers a second seal. The caption defaults
 * to the accessible name. Outside a parchment dialog it is not stamped.
 */
export function DialogSeal({ caption, stampOffset = 0, ...props }: Omit<WaxSealButtonProps, 'stampDelay' | 'caption'> & { caption?: string; stampOffset?: number }) {
  const unrolledAt = useContext(UnrolledAt)
  const [delay] = useState(() => unrolledAt === null ? undefined : Math.max(0, Math.round(unrolledAt - performance.now())) + stampOffset)
  return <WaxSealButton {...props} caption={caption ?? props.label} stampDelay={delay} />
}

/** #462: the centred seal with the dialog's secondary actions as full-width ink buttons below it (#457 layout). */
export function DialogSealActions({ seal, children }: { seal: ReactNode; children: ReactNode }) {
  return <DialogActions disableSpacing sx={sealActionsSx}>
    {seal}
    {children}
  </DialogActions>
}
