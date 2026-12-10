import { keyframes } from '@emotion/react'
import Dialog, { type DialogProps } from '@mui/material/Dialog'
import { ThemeProvider, type SxProps, type Theme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { parchmentTheme } from '../../theme/theme'
import { barrelLayers, parchmentPaper } from './parchmentPaper'

/** #456: the roll travels from the right edge to its resting place on the left in this time. */
export const UNROLL_DURATION = 450
/** Closing fades the whole dialog out; there is no roll-up. */
export const CLOSE_FADE_DURATION = 195

// The roll is 18px wide and overhangs the left edge by 7px at rest, like the cards' barrel (#415). It starts
// mirrored at the right edge, so the sheet is revealed from right to left behind it. The clip's left edge
// follows the roll's left edge; the generous outer margins keep the shadow and the roll's caps visible.
const rollStart = 'calc(100% - 11px)'
const unrollSheet = keyframes({
  from: { clipPath: `inset(-24px -24px -24px ${rollStart})` },
  to: { clipPath: 'inset(-24px -24px -24px -7px)' },
})
const unrollBarrel = keyframes({ from: { left: rollStart }, to: { left: '-7px' } })
const easing = 'cubic-bezier(.2, .7, .3, 1)'

const paperSx = (theme: Theme) => {
  const paper = parchmentPaper(theme)
  return {
    position: 'relative', isolation: 'isolate', overflow: 'visible', color: 'text.primary',
    ...paper,
    '&::before': { ...paper['&::before'], zIndex: -1 },
    // The roll lies on top of the sheet while it travels and rests in the left gutter afterwards.
    '&::after': {
      content: '""', position: 'absolute', left: -7, top: -3, bottom: -3, width: 18, zIndex: 2, pointerEvents: 'none',
      background: barrelLayers, animation: `${unrollBarrel} ${UNROLL_DURATION}ms ${easing}`,
    },
    animation: `${unrollSheet} ${UNROLL_DURATION}ms ${easing}`,
    '@media (prefers-reduced-motion: reduce)': { animation: 'none', '&::after': { animation: 'none' } },
    '@media (forced-colors: active)': { borderColor: 'CanvasText', '&::before, &::after': { display: 'none' } },
  } as const
}

export type ParchmentDialogProps = Omit<DialogProps, 'slotProps' | 'transitionDuration' | 'TransitionComponent'> & {
  /** Extra styles for the sheet (the dialog paper), such as margins and size. */
  paperSx?: SxProps<Theme>
}

/**
 * A dialog on a parchment sheet with the rolled edge on the left (#456). On opening the roll unrolls from the
 * right edge to the left and reveals the sheet; closing fades out. Under reduced motion it appears and leaves
 * at once. Content uses `parchmentTheme` (dark ink). Focus handling, Escape and backdrop closing are the MUI
 * dialog's own; the animation only clips the visible area, so the dialog is usable and named from the start.
 */
export function ParchmentDialog({ paperSx: extra, children, ...props }: ParchmentDialogProps) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true })
  return <ThemeProvider theme={parchmentTheme}>
    <Dialog {...props} data-parchment-dialog=""
      // The sheet appears at once and unrolls; only the backdrop fades in. Closing fades both out.
      transitionDuration={reducedMotion ? 0 : { enter: 0, exit: CLOSE_FADE_DURATION }}
      slotProps={{
        backdrop: { transitionDuration: reducedMotion ? 0 : { enter: 225, exit: CLOSE_FADE_DURATION } },
        paper: { sx: [paperSx, ...(Array.isArray(extra) ? extra : [extra])] },
      }}>
      {children}
    </Dialog>
  </ThemeProvider>
}
