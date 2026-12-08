import type { Theme } from '@mui/material/styles'
import inkFrame from './ink-frame.svg'
import inkDivider from './ink-divider.svg'

const frame = {
  content: '""', position: 'absolute', inset: 0, pointerEvents: 'none',
  backgroundColor: 'currentColor', mask: `url("${inkFrame}") center / 100% 100% no-repeat`,
}

/** Decorative pen strokes leave the native input, error and keyboard focus behavior intact. */
export const inkDateField = (theme: Theme) => ({
  width: 180,
  '& input': { minHeight: 32, colorScheme: 'light' },
  '&& .MuiOutlinedInput-notchedOutline': { border: 0 },
  '& .MuiOutlinedInput-root': {
    bgcolor: 'transparent', borderRadius: '9px 7px 8px 6px',
    // WebKit's native date segments can receive focus without MUI setting Mui-focused.
    '&:focus-within': { outline: `2px solid ${theme.palette.interaction.focus}`, outlineOffset: 2 },
    '&::before': { ...frame, color: theme.palette.parchment.ink },
    '&.Mui-error::before': { color: theme.palette.error.main },
    '&.Mui-disabled::before': { color: theme.palette.text.disabled },
    '@media (forced-colors: active)': {
      '&::before': { display: 'none' },
    },
  },
  '@media (forced-colors: active)': {
    '&& .MuiOutlinedInput-notchedOutline': { border: '1px solid CanvasText' },
    '&& .Mui-error .MuiOutlinedInput-notchedOutline': { borderWidth: 2 },
  },
})

export const inkOutcome = (theme: Theme) => ({
  clear: 'both', position: 'relative', borderRadius: '9px 7px 8px 6px', p: '3px',
  '&::before': { ...frame, zIndex: 1, color: theme.palette.parchment.ink },
  '&& .MuiToggleButton-root': { border: 0, borderRadius: '8px 6px 7px 5px' },
  '& .MuiToggleButton-root': {
    minHeight: 48, px: 1, textTransform: 'none', fontWeight: 600, overflowWrap: 'normal',
    '&:first-of-type::after': {
      content: '""', position: 'absolute', right: -3, top: 0, bottom: 0, width: 6,
      pointerEvents: 'none', bgcolor: theme.palette.parchment.ink,
      mask: `url("${inkDivider}") center / 100% 100% no-repeat`,
    },
  },
  '& .Mui-selected': { textDecoration: 'underline', textUnderlineOffset: '0.25em' },
  '@media (forced-colors: active)': {
    border: '1px solid CanvasText', '&::before': { display: 'none' },
    '&& .MuiToggleButton-root': {
      forcedColorAdjust: 'none', bgcolor: 'Canvas', color: 'CanvasText',
      '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'Highlight', color: 'HighlightText' },
    },
    '& .MuiToggleButton-root:first-of-type::after': { mask: 'none', width: '1px', right: 0, bgcolor: 'CanvasText' },
  },
})
