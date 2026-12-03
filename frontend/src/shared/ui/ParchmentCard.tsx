import type { ElementType } from 'react'
import { Card, type CardProps } from '@mui/material'
import { ThemeProvider, type Theme } from '@mui/material/styles'
import type { SystemStyleObject } from '@mui/system'
import { parchmentTheme } from '../../theme/theme'
import paperGrain from './parchment/paper-grain.webp'
import rollTop from './parchment/paper-roll-top.svg'
import rollShaft from './parchment/paper-roll-shaft.svg'
import rollBottom from './parchment/paper-roll-bottom.svg'

// The original roll is 24×200 units, drawn 18px wide (0.75px per unit): the top cap covers
// units 0–12 (9px), the bottom cap 186–200 (10.5px), and only the shaft (11–187) stretches.
// The shaft overlaps each cap by one unit, so no seam opens at fractional heights.
const barrelLayers = [
  `url("${rollTop}") left top / 100% 9px no-repeat`,
  `url("${rollBottom}") left bottom / 100% 10.5px no-repeat`,
  `url("${rollShaft}") left 8.25px / 100% calc(100% - 18px) no-repeat`,
].join(', ')

// Irregular paper edge from the playground parchment study (#165); the rim colour shows through the gaps.
const tornEdge = 'polygon(0 .8%, 4% 1.4%, 8% 0, 13% 1%, 19% .3%, 24% 1.2%, 31% .2%, 39% 1%, 48% 0, 57% 1.1%, 63% .4%, 72% 1%, 80% .2%, 89% 1.2%, 96% 0, 100% 1%, 99.7% 19%, 100% 35%, 99.6% 51%, 100% 68%, 99.6% 86%, 100% 99%, 95% 98.7%, 89% 100%, 82% 99%, 73% 99.6%, 66% 98.7%, 57% 100%, 49% 99%, 41% 99.7%, 33% 98.7%, 24% 100%, 16% 99%, 9% 99.8%, 3% 98.8%, 0 100%, .4% 82%, 0 68%, .4% 50%, 0 36%, .3% 17%)'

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
      bgcolor: 'parchment.edge', border: '1px solid', borderColor: 'parchment.rim', borderRadius: '5px 8px 5px 7px',
      boxShadow: '-2px -2px 8px #130b0b33, 0 4px 9px rgb(0 0 0 / .28)',
      // Grain sheet below the content; a single stretched image avoids tile seams and runtime filters.
      '&::before': {
        content: '""', position: 'absolute', inset: '-1px', borderRadius: 'inherit', pointerEvents: 'none',
        clipPath: tornEdge, background: `url("${paperGrain}") center / 100% 100% no-repeat ${theme.palette.parchment.surface}`,
        boxShadow: `inset 0 0 2px ${theme.palette.parchment.rim}, inset 0 1px 1px #fff1d380`,
      },
      // Rolled edge overhanging into the left gutter; it follows the card height without squashing its caps.
      ...(barrel && {
        '&::after': { content: '""', position: 'absolute', left: -7, top: -3, bottom: -3, width: 18, pointerEvents: 'none', background: barrelLayers },
      }),
      '& > *': { position: 'relative', zIndex: 1 },
      ...(typeof sx === 'function' ? sx(theme) : sx),
    })}>{children}</Card>
  </ThemeProvider>
}
