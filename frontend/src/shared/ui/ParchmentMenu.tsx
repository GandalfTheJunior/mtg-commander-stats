import { useState, type Ref } from 'react'
import Fade from '@mui/material/Fade'
import Menu, { type MenuProps } from '@mui/material/Menu'
import Paper, { type PaperProps } from '@mui/material/Paper'
import { ThemeProvider, type Theme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { parchmentTheme } from '../../theme/theme'
import { UNROLL_DURATION } from './ParchmentDialog'
import { parchmentPaper } from './parchmentPaper'
import { UNROLL_EASING, rollTrackSx, revealUp, rollUp, topRollSx } from './parchmentUnroll'

/** Closing keeps the existing quiet exit: the sheet fades without scaling. */
export const MENU_EXIT_DURATION = 150

const paperSx = (theme: Theme) => {
  const paper = parchmentPaper(theme)
  return {
    // The popover's own paper limits stay, so the menu keeps its viewport collision handling.
    position: 'absolute', minWidth: 16, minHeight: 16, maxWidth: 'calc(100% - 32px)', maxHeight: 'calc(100% - 96px)', outline: 0,
    isolation: 'isolate', overflow: 'visible', display: 'flex', flexDirection: 'column', color: 'text.primary',
    ...paper,
    '&::before': { ...paper['&::before'], zIndex: -1 },
    // The sheet stays put and only its list scrolls, so the roll and the paper edge are never scrolled away or clipped.
    '& > .MuiList-root': { flex: '0 1 auto', minHeight: 0, overflowY: 'auto', overflowX: 'hidden', pt: '14px', pb: 1 },
    // The parchment ink controls (#382): wash on hover, darker wash when pressed, the ink focus outline inside the sheet.
    '& .MuiMenuItem-root': {
      '&:hover': { bgcolor: 'interaction.hover' }, '&:active': { bgcolor: 'interaction.pressed' },
      '&.Mui-focusVisible': { bgcolor: 'interaction.hover', outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -3 },
    },
    // A heading is read on the paper itself; it does not stick with a solid fill over scrolled options.
    '& .MuiListSubheader-root': { position: 'static', bgcolor: 'transparent', overflowWrap: 'break-word' },
    '& > [data-roll-track]': rollTrackSx,
    animation: `${revealUp} ${UNROLL_DURATION}ms ${UNROLL_EASING}`,
    '& > [data-roll-track] > [data-parchment-roll]': {
      ...topRollSx, left: -3, right: -3, animation: `${rollUp} ${UNROLL_DURATION}ms ${UNROLL_EASING}`,
    },
    '@media (prefers-reduced-motion: reduce)': { animation: 'none', '& > [data-roll-track] > [data-parchment-roll]': { animation: 'none' } },
    '@media (forced-colors: active)': { borderColor: 'CanvasText', '&::before, & > [data-roll-track] > [data-parchment-roll]': { display: 'none' } },
  } as const
}

/** Menu paper with the rolled edge as a real element beside the list, so it never scrolls with the options. */
// The popover's `ownerState` passes on to `Paper`, whose styled root keeps it off the DOM.
function ScrollPaper({ children, ref, ...props }: PaperProps & { ref?: Ref<HTMLDivElement> }) {
  return <Paper ref={ref} {...props}>
    {children}
    <span data-roll-track=""><span data-parchment-roll="" aria-hidden="true" /></span>
  </Paper>
}

export type ParchmentMenuProps = Omit<MenuProps, 'transitionDuration' | 'slots'>

/**
 * An anchored menu on a parchment scroll (#468). On opening a horizontal roll travels from the bottom edge to its
 * resting place along the top and reveals the sheet behind it, in the dialog's rhythm (#456). The menu is named,
 * focused and operable from the start: the animation only clips the visible area. Every opening unrolls afresh;
 * closing fades quietly. Under reduced motion it appears and leaves at once. Content uses `parchmentTheme`.
 */
export function ParchmentMenu({ open, slotProps, ...props }: ParchmentMenuProps) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true })
  // A fresh menu for every opening restarts the unroll, also when it reopens while the previous one is still leaving.
  const [opening, setOpening] = useState({ open, count: 0 })
  if (opening.open !== open) setOpening({ open, count: opening.count + (open ? 1 : 0) })
  const paper = slotProps?.paper
  return <ThemeProvider theme={parchmentTheme}>
    <Menu key={opening.count} {...props} open={open} data-parchment-menu=""
      transitionDuration={reducedMotion ? 0 : { enter: 0, exit: MENU_EXIT_DURATION }}
      slots={{ transition: Fade, paper: ScrollPaper }}
      slotProps={{
        ...slotProps,
        paper: { ...(typeof paper === 'object' ? paper : {}), sx: paperSx },
      }} />
  </ThemeProvider>
}
