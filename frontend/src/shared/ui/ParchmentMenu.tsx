import { useState, type Ref } from 'react'
import { keyframes } from '@emotion/react'
import Fade from '@mui/material/Fade'
import Menu, { type MenuProps } from '@mui/material/Menu'
import Paper, { type PaperProps } from '@mui/material/Paper'
import { ThemeProvider, type Theme } from '@mui/material/styles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { parchmentTheme } from '../../theme/theme'
import { UNROLL_DURATION, UNROLL_EASING } from './ParchmentDialog'
import { barrelLayers, parchmentPaper } from './parchmentPaper'

/** Closing keeps the existing quiet exit: the sheet fades without scaling. */
export const MENU_EXIT_DURATION = 150

// #468: the roll lies horizontally, 18px high, and overhangs the top edge by 7px at rest, like the dialog's roll on
// its left edge (#456). It starts at the bottom edge and travels up, revealing the sheet from the bottom to the top
// behind it. The clip's top edge follows the roll's top edge; the generous outer margins keep the shadow, the
// roll's caps and the overhang visible.
const rollStart = 'calc(100% - 11px)'
const unrollSheet = keyframes({
  from: { clipPath: `inset(${rollStart} -24px -24px -24px)` },
  to: { clipPath: 'inset(-7px -24px -24px -24px)' },
})
const unrollRoll = keyframes({ from: { top: rollStart }, to: { top: '-7px' } })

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
    animation: `${unrollSheet} ${UNROLL_DURATION}ms ${UNROLL_EASING}`,
    // The barrel artwork is drawn upright (`barrelLayers`); the roll element is a size container, so its `::after`
    // can take the menu's width as its height and be turned onto its side: top cap to the right, shadow side onto
    // the sheet.
    '& > [data-parchment-roll]': {
      position: 'absolute', left: -3, right: -3, top: -7, height: 18, zIndex: 2, pointerEvents: 'none', containerType: 'size',
      animation: `${unrollRoll} ${UNROLL_DURATION}ms ${UNROLL_EASING}`,
      '&::after': {
        content: '""', position: 'absolute', top: 0, left: 0, width: '100cqh', height: '100cqw', background: barrelLayers,
        transformOrigin: 'top left', transform: 'translateX(100cqw) rotate(90deg)',
      },
    },
    '@media (prefers-reduced-motion: reduce)': { animation: 'none', '& > [data-parchment-roll]': { animation: 'none' } },
    '@media (forced-colors: active)': { borderColor: 'CanvasText', '&::before, & > [data-parchment-roll]': { display: 'none' } },
  } as const
}

/** Menu paper with the rolled edge as a real element beside the list, so it never scrolls with the options. */
// The popover's `ownerState` passes on to `Paper`, whose styled root keeps it off the DOM.
function ScrollPaper({ children, ref, ...props }: PaperProps & { ref?: Ref<HTMLDivElement> }) {
  return <Paper ref={ref} {...props}>
    {children}
    <span data-parchment-roll="" aria-hidden="true" />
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
