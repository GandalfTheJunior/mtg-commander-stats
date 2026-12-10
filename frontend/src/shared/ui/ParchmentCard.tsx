import type { ElementType } from 'react'
import { Card, type CardProps } from '@mui/material'
import { ThemeProvider, type Theme } from '@mui/material/styles'
import type { SystemStyleObject } from '@mui/system'
import { parchmentTheme } from '../../theme/theme'
import { barrelLayers, parchmentPaper } from './parchmentPaper'

export type ParchmentCardProps = Omit<CardProps, 'sx'> & {
  component?: ElementType
  /** Rolled-paper barrel on the left edge; only larger cards carry it (#415). */
  barrel?: boolean
  sx?: SystemStyleObject<Theme> | ((theme: Theme) => SystemStyleObject<Theme>)
  [data: `data-${string}`]: string | number | undefined
}

/**
 * Parchment sheet (#382, #415): paper grain, torn edge and optional rolled edge. Its content is
 * rendered with `parchmentTheme`, so text, controls and focus outlines switch to dark ink.
 */
export function ParchmentCard({ barrel = false, sx, children, ...props }: ParchmentCardProps) {
  return <ThemeProvider theme={parchmentTheme}>
    <Card {...props} sx={theme => ({
      position: 'relative', minWidth: 0, overflow: 'visible', color: 'text.primary',
      ...parchmentPaper(theme),
      // Rolled edge overhanging into the left gutter; it follows the card height without squashing its caps.
      ...(barrel && {
        '&::after': { content: '""', position: 'absolute', left: -7, top: -3, bottom: -3, width: 18, pointerEvents: 'none', background: barrelLayers },
      }),
      '& > *': { position: 'relative', zIndex: 1 },
      ...(typeof sx === 'function' ? sx(theme) : sx),
    })}>{children}</Card>
  </ThemeProvider>
}
