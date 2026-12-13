import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import { ThemeProvider } from '@mui/material/styles'
import { parchmentTheme } from '../../theme/theme'
import paperGrain from './parchment/paper-grain.webp'
import paperCreases from './parchment/paper-creases.svg'

// Fixed-depth nicks preserve the edge detail on both short and tall sheets.
const wornEdge = 'polygon(0 5px, 2% 2px, 4% 4px, 6% 1px, 8% 3px, 9% 8px, 9.5% 2px, 14% 0, 17% 3px, 21% 1px, 24% 4px, 29% 1px, 32% 3px, 36% 0, 41% 2px, 45% 1px, 48% 6px, 49% 2px, 54% 0, 59% 3px, 63% 1px, 68% 4px, 72% 1px, 77% 3px, 81% 0, 85% 2px, 87% 7px, 88% 2px, 93% 0, 97% 3px, 100% 5px, calc(100% - 2px) 18%, 100% 30%, calc(100% - 6px) 32%, calc(100% - 1px) 34%, calc(100% - 3px) 52%, 100% 65%, calc(100% - 4px) 77%, calc(100% - 1px) 87%, 100% calc(100% - 5px), 96% calc(100% - 2px), 92% calc(100% - 4px), 88% 100%, 84% calc(100% - 2px), 82% calc(100% - 8px), 81% calc(100% - 2px), 76% 100%, 71% calc(100% - 3px), 66% calc(100% - 1px), 60% calc(100% - 4px), 55% 100%, 51% calc(100% - 2px), 47% 100%, 42% calc(100% - 3px), 38% calc(100% - 1px), 36% calc(100% - 6px), 35% calc(100% - 2px), 30% 100%, 25% calc(100% - 3px), 20% calc(100% - 1px), 15% calc(100% - 4px), 11% 100%, 7% calc(100% - 2px), 3% calc(100% - 1px), 0 calc(100% - 5px), 2px 85%, 0 74%, 5px 71%, 1px 68%, 3px 52%, 0 39%, 2px 28%, 6px 26%, 1px 24%, 3px 12%)'

/**
 * A flat sheet using the player cards' paper and ink: game editor (#425, #426) and page headings (#437).
 * `compact` trims the vertical padding for the shared playgroup header (#488); 12px still clears the 8px edge nicks.
 */
export function ParchmentSheet({ children, compact = false }: { children: ReactNode, compact?: boolean }) {
  return <ThemeProvider theme={parchmentTheme}>
    <Box data-parchment-sheet="" sx={theme => ({
      position: 'relative', isolation: 'isolate', minWidth: 0, px: 2.5, py: compact ? 1.5 : 2,
      color: 'text.primary',
      filter: 'drop-shadow(0 2px 2px #0006) drop-shadow(0 4px 5px #0004)',
      '&::before': {
        content: '""', position: 'absolute', inset: 0, zIndex: -2, pointerEvents: 'none',
        clipPath: wornEdge,
        background: [
          `radial-gradient(ellipse at 2% 10%, ${theme.palette.parchment.rim}99, transparent 30%)`,
          `radial-gradient(ellipse at 95% 95%, ${theme.palette.parchment.rim}70, transparent 25%)`,
          `linear-gradient(to right, ${theme.palette.parchment.rim}99, transparent 18px, transparent calc(100% - 18px), ${theme.palette.parchment.rim}80)`,
          `linear-gradient(to bottom, ${theme.palette.parchment.rim}b3, transparent 15px, transparent calc(100% - 16px), ${theme.palette.parchment.rim}99)`,
          `url("${paperGrain}") center / 100% 100% no-repeat ${theme.palette.parchment.surface}`,
        ].join(', '),
      },
      '&::after': {
        content: '""', position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none',
        clipPath: wornEdge, bgcolor: 'parchment.inkSecondary',
        mask: `url("${paperCreases}") center / 100% 100% no-repeat`,
      },
      // Outrank the editor's focus rule, which resolves against the dark table theme.
      '&& :focus-visible, && .Mui-focusVisible, && [tabindex="-1"]:focus': { outlineColor: theme.palette.interaction.focus },
      '@media (forced-colors: active)': {
        border: '1px solid CanvasText', filter: 'none',
        '&::before': { background: 'Canvas', clipPath: 'none' },
        '&::after': { display: 'none' },
      },
    })}>{children}</Box>
  </ThemeProvider>
}
