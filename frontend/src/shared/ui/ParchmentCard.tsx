import type { ElementType } from 'react'
import { Card, type CardProps } from '@mui/material'
import { ThemeProvider, type Theme } from '@mui/material/styles'
import type { SystemStyleObject } from '@mui/system'
import { parchmentTheme } from '../../theme/theme'
import { barrelLayers, parchmentPaper } from './parchmentPaper'
import { UNROLL_DURATION } from './ParchmentDialog'
import { UNROLL_EASING, rollTrackSx, unrollBarrel, unrollSheet } from './parchmentUnroll'

const roll = { content: '""', position: 'absolute', left: -7, top: -3, bottom: -3, width: 18, pointerEvents: 'none', background: barrelLayers } as const

export type ParchmentCardProps = Omit<CardProps, 'sx'> & {
  component?: ElementType
  /** Rolled-paper barrel on the left edge; only larger cards carry it (#415). */
  barrel?: boolean
  /**
   * Plays the dialog's opening motion once (#456, #469): the barrel travels from the right edge to its resting place
   * on the left and reveals the sheet behind it. Only the visible area is clipped, so the layout never changes.
   * Requires `barrel`. Skipped under reduced motion and forced colours.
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
      ...parchmentPaper(theme),
      // Rolled edge overhanging into the left gutter; it follows the card height without squashing its caps.
      ...(barrel && !unroll && {
        '&::after': roll,
      }),
      // While it travels the roll lies on top of the content, as on the dialog; at rest it stays below.
      ...(barrel && unroll && {
        // A real child resolves container units against the track even in WebKit.
        '& > [data-roll-track]': rollTrackSx,
        animation: `${unrollSheet} ${UNROLL_DURATION}ms ${UNROLL_EASING}`,
        '& > [data-roll-track] > span': { ...roll, animation: `${unrollBarrel} ${UNROLL_DURATION}ms ${UNROLL_EASING}` },
        '@media (prefers-reduced-motion: reduce), (forced-colors: active)': { animation: 'none', '& > [data-roll-track] > span': { animation: 'none' } },
      }),
      '& > *': { position: 'relative', zIndex: 1 },
      ...(typeof sx === 'function' ? sx(theme) : sx),
    })}>
      {children}
      {barrel && unroll && <span data-roll-track="" aria-hidden="true"><span /></span>}
    </Card>
  </ThemeProvider>
}
