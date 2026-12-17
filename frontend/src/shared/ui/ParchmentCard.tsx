import type { ElementType } from 'react'
import { Card, type CardProps } from '@mui/material'
import { ThemeProvider, type Theme } from '@mui/material/styles'
import type { SystemStyleObject } from '@mui/system'
import { parchmentTheme } from '../../theme/theme'
import { barrelLayers, parchmentPaper, rollingParchmentPaper } from './parchmentPaper'
import { UNROLL_DURATION } from './ParchmentDialog'
import { UNROLL_EASING, cardInkLeft, cardPaintLeft, cardSheetLeft, closedRollLeft, horizontalWindow, measureTravel, rollTrackSx } from './parchmentUnroll'

const roll = { content: '""', position: 'absolute', left: -7, top: -3, bottom: -3, width: 18, pointerEvents: 'none', background: barrelLayers } as const
const unrolling = `${UNROLL_DURATION}ms ${UNROLL_EASING} forwards`
const content = '& > :not([data-roll-track])'

/** The paint of an unrolling card, stacked below its content within the card. */
function rollingPaper(theme: Theme) {
  const paper = rollingParchmentPaper(theme)
  return { ...paper, isolation: 'isolate', '&::before': { ...paper['&::before'], zIndex: -1 }, '&::after': { ...paper['&::after'], zIndex: -2 } } as const
}

export type ParchmentCardProps = Omit<CardProps, 'sx'> & {
  component?: ElementType
  /** Rolled-paper barrel on the left edge; only larger cards carry it (#415). */
  barrel?: boolean
  /**
   * Plays the dialog's opening motion once (#456, #469): the barrel travels from the right edge to its resting place
   * on the left and reveals the sheet behind it. The card carries the barrel and moves while its paper and content move
   * the other way and stay still (#543), so the layout never changes. Requires `barrel`. Skipped under reduced motion
   * and forced colours.
   */
  unroll?: boolean
  sx?: SystemStyleObject<Theme> | ((theme: Theme) => SystemStyleObject<Theme>)
  [data: `data-${string}`]: string | number | undefined
}

/**
 * Parchment sheet (#382, #415): paper grain, torn edge and optional rolled edge. Its content is
 * rendered with `parchmentTheme`, so text, controls and focus outlines switch to dark ink.
 */
export function ParchmentCard({ barrel = false, unroll = false, sx, children, ...props }: ParchmentCardProps) {
  return <ThemeProvider theme={parchmentTheme}>
    <Card {...props} data-parchment-card="" data-parchment-unroll={barrel && unroll ? '' : undefined} sx={theme => ({
      position: 'relative', minWidth: 0, overflow: 'visible', color: 'text.primary',
      ...(barrel && unroll ? rollingPaper(theme) : parchmentPaper(theme)),
      // Rolled edge overhanging into the left gutter; it follows the card height without squashing its caps.
      // #543: an unrolled card takes its shadow back at once, without the card's elevation transition.
      ...(barrel && !unroll && {
        '&::after': roll, transition: 'none',
      }),
      // While it travels the roll lies on top of the content, as on the dialog; at rest it stays below.
      // #543: the card carries the roll on its right edge and shows the paper only behind it. It moves left from its
      // own place by transform alone while its paint and content move right, so they stay still. Its last frame matches
      // the card at rest, which it keeps until the owner withdraws `unroll`.
      ...(barrel && unroll && {
        '& > [data-roll-track]': rollTrackSx,
        '& > [data-roll-track] > span': { ...roll, left: closedRollLeft },
        clipPath: horizontalWindow, animation: `${cardSheetLeft} ${unrolling}`,
        '&::before, &::after': { animation: `${cardPaintLeft} ${unrolling}` },
        [content]: { animation: `${cardInkLeft} ${unrolling}` },
        '@media (prefers-reduced-motion: reduce), (forced-colors: active)': {
          clipPath: 'none', animation: 'none', '& > [data-roll-track] > span': { left: roll.left }, [`&::before, &::after, ${content}`]: { animation: 'none' },
        },
      }),
      '& > *': { position: 'relative', zIndex: 1 },
      ...(typeof sx === 'function' ? sx(theme) : sx),
    })}>
      {children}
      {barrel && unroll && <span data-roll-track="" aria-hidden="true" ref={measureTravel('X')}><span /></span>}
    </Card>
  </ThemeProvider>
}
