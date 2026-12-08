import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import { ThemeProvider } from '@mui/material/styles'
import { parchmentTheme } from '../../theme/theme'
import paperGrain from './parchment/paper-grain.webp'

/** A flat sheet on the game editor's table, using the player cards' paper and ink. */
export function ParchmentSheet({ children }: { children: ReactNode }) {
  return <ThemeProvider theme={parchmentTheme}>
    <Box data-parchment-sheet="" sx={theme => ({
      position: 'relative', isolation: 'isolate', minWidth: 0, px: 2.5, py: 2,
      color: 'text.primary', borderRadius: '5px 8px 5px 7px',
      boxShadow: '0 2px 3px #0005, 0 5px 10px #0004',
      '&::before': {
        content: '""', position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none',
        borderRadius: 'inherit',
        clipPath: 'polygon(0 .8%, 8% 0, 19% .5%, 31% .2%, 48% 0, 63% .4%, 80% .2%, 96% 0, 100% 1%, 99.7% 35%, 100% 68%, 99.6% 86%, 100% 99%, 89% 100%, 73% 99.6%, 57% 100%, 41% 99.7%, 24% 100%, 9% 99.8%, 0 100%, .4% 68%, 0 36%)',
        background: `url("${paperGrain}") center / 100% 100% no-repeat ${theme.palette.parchment.surface}`,
        boxShadow: `inset 0 0 2px ${theme.palette.parchment.rim}, inset 0 1px 1px #fff1d380`,
      },
      // Outrank the editor's focus rule, which resolves against the dark table theme.
      '&& :focus-visible, && .Mui-focusVisible': { outlineColor: theme.palette.interaction.focus },
      '@media (forced-colors: active)': {
        border: '1px solid CanvasText', boxShadow: 'none',
        '&::before': { background: 'Canvas', clipPath: 'none', boxShadow: 'none' },
      },
    })}>{children}</Box>
  </ThemeProvider>
}
