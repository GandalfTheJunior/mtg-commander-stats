import type { Theme } from '@mui/material/styles'

// Styles for content on the marble plaque (#395): engraved serif text and controls in dark,
// recessed wells. Colours come from `palette.marble`.

/** Serif text cut into the stone: dark recess with a lit lower edge. */
export const engraved = (theme: Theme) => ({
  fontFamily: 'Georgia, "Times New Roman", serif',
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: theme.palette.marble.engraving,
  textShadow: `0 1px 0 ${theme.palette.marble.highlight}cc, 0 -1px 0 #0000003d`,
})

/** A dark well cut into the stone, holding a control with cream text. */
const well = (theme: Theme) => ({
  backgroundColor: theme.palette.marble.well,
  boxShadow: `inset 0 2px 3px #000a, 0 1px 0 ${theme.palette.marble.highlight}b3`,
  color: theme.palette.marble.wellText,
})

/** Disabled controls in a well stay legible while saving. */
const dimmed = { opacity: 0.6 }

export const plaqueDateField = (theme: Theme) => ({
  '& .MuiOutlinedInput-root': {
    ...well(theme), borderRadius: '6px', '& fieldset': { border: 0 },
    '&.Mui-disabled': { ...well(theme), ...dimmed },
  },
  '& input, & input.Mui-disabled': {
    minHeight: 32, color: theme.palette.marble.wellText, WebkitTextFillColor: theme.palette.marble.wellText, colorScheme: 'dark',
  },
  '& .MuiFormHelperText-root, & .MuiFormHelperText-root.Mui-error': { color: theme.palette.marble.error, fontWeight: 600, mx: 0 },
})

export const plaqueToggles = (theme: Theme) => {
  const m = theme.palette.marble
  return {
    ...well(theme), borderRadius: '8px', p: '3px', gap: '3px',
    '& .MuiToggleButton-root': {
      border: 0, borderRadius: '6px !important', color: m.wellText,
      '&:hover': { backgroundColor: '#ffffff14' },
      '&.Mui-disabled': { color: m.wellText, ...dimmed },
    },
    // Selected: a raised, polished stone key with engraved text and an underline (not colour alone).
    '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': {
      color: m.engraving, textDecoration: 'underline', textUnderlineOffset: '0.25em',
      background: `linear-gradient(110deg, ${m.light}, ${m.base} 55%, ${m.shade})`,
      boxShadow: `0 1px 2px #000a, inset 0 1px 0 ${m.highlight}`,
    },
    '& .MuiToggleButton-root.Mui-selected.Mui-disabled': { color: m.engraving, ...dimmed },
  }
}

export const plaqueSwitch = (theme: Theme) => ({
  '& .MuiSwitch-track': { ...well(theme), opacity: '1 !important' },
  '& .MuiSwitch-thumb': { backgroundColor: theme.palette.marble.light, boxShadow: '0 1px 2px #000a' },
  '& .Mui-checked + .MuiSwitch-track': { backgroundColor: `${theme.palette.marble.groove} !important` },
  '& .Mui-disabled .MuiSwitch-thumb, & .Mui-disabled + .MuiSwitch-track': dimmed,
})

/** The label row under the outcome toggle: an engraved label above a groove line. */
export const plaqueSwitchRow = (theme: Theme) => ({
  borderTop: `1px solid ${theme.palette.marble.groove}`,
  boxShadow: `inset 0 1px 0 ${theme.palette.marble.highlight}`,
  '& .MuiFormControlLabel-label, & .MuiFormControlLabel-label.Mui-disabled': { ...engraved(theme), fontSize: '1rem' },
  '& .MuiFormControlLabel-label.Mui-disabled': dimmed,
})
