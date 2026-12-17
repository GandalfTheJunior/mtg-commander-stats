import { useState, type AnimationEvent, type Ref } from 'react'
import Fade from '@mui/material/Fade'
import Menu, { type MenuProps } from '@mui/material/Menu'
import Paper, { type PaperProps } from '@mui/material/Paper'
import { ThemeProvider, type Theme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { parchmentTheme } from '../../theme/theme'
import { UNROLL_DURATION } from './ParchmentDialog'
import { rollingParchmentPaper } from './parchmentPaper'
import { UNROLL_EASING, closedRollTop, measureTravel, menuInkUp, menuPaintUp, menuSheetUp, rollTrackSx, topRollSx, verticalWindow } from './parchmentUnroll'

/** Closing keeps the existing quiet exit: the sheet fades without scaling. */
export const MENU_EXIT_DURATION = 150

const unrolling = `${UNROLL_DURATION}ms ${UNROLL_EASING} forwards`
const roll = '& > [data-roll-track] > [data-parchment-roll]'

const paperSx = (theme: Theme) => {
  const paper = rollingParchmentPaper(theme)
  return {
    // The popover's own paper limits stay, so the menu keeps its viewport collision handling.
    position: 'absolute', minWidth: 16, minHeight: 16, maxWidth: 'calc(100% - 32px)', maxHeight: 'calc(100% - 96px)', outline: 0,
    isolation: 'isolate', overflow: 'visible', display: 'flex', flexDirection: 'column', color: 'text.primary',
    ...paper,
    '&::before': { ...paper['&::before'], zIndex: -1 },
    '&::after': { ...paper['&::after'], zIndex: -2 },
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
    [roll]: { ...topRollSx, left: -3, right: -3 },
    // #543: while it unrolls, the sheet carries its roll on its bottom edge and shows the paper only behind it. It moves
    // up from its own place by transform alone while its paint and list move down, so they stay still. Its last frame
    // matches the sheet at rest, which it keeps until the unroll has ended.
    '&[data-unrolling]': {
      clipPath: verticalWindow, animation: `${menuSheetUp} ${unrolling}`, [roll]: { top: closedRollTop },
      '&::before, &::after': { animation: `${menuPaintUp} ${unrolling}` },
      '& > .MuiList-root': { animation: `${menuInkUp} ${unrolling}` },
    },
    '@media (prefers-reduced-motion: reduce)': {
      '&[data-unrolling]': { clipPath: 'none', animation: 'none', [roll]: { top: -7 }, '&::before, &::after, & > .MuiList-root': { animation: 'none' } },
    },
    '@media (forced-colors: active)': { '&::before, & > [data-roll-track] > [data-parchment-roll]': { display: 'none' }, '&::after': { borderColor: 'CanvasText' } },
  } as const
}

/**
 * Menu paper with the rolled edge as a real element beside the list, so it never scrolls with the options. It unrolls
 * once (every opening mounts a fresh paper); its window is lifted once the sheet's own unroll has ended.
 */
// The popover's `ownerState` passes on to `Paper`, whose styled root keeps it off the DOM.
function ScrollPaper({ children, ref, onAnimationEnd, ...props }: PaperProps & { ref?: Ref<HTMLDivElement> }) {
  const [unrolling, setUnrolling] = useState(true)
  const ended = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && event.animationName === menuSheetUp.name) setUnrolling(false)
    onAnimationEnd?.(event)
  }
  return <Paper ref={ref} {...props} data-unrolling={unrolling ? '' : undefined} onAnimationEnd={ended}>
    {children}
    <span data-roll-track="" ref={measureTravel('Y')}><span data-parchment-roll="" aria-hidden="true" /></span>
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
