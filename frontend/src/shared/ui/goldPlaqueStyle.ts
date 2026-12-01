// Trial of the gold plaque (bronze, ornate) in the game editor; not yet approved for production.
// Colours stay local until the PO approves the design; theme tokens follow with the adoption.

export const bronze = {
  light: '#C99A64',
  mid: '#A57541',
  dark: '#835A30',
  deep: '#43280F',
  rim: '#4F3015',
  highlight: '#EFCFA0',
  engraving: '#2C1906',
  well: '#2A1D0CE6',
  wellText: '#F4EBDF',
  error: '#5C0E0A',
}

/** Serif heading cut into the bronze: dark recess with a lit lower edge. */
export const engraved = {
  fontFamily: 'Georgia, "Times New Roman", serif',
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: bronze.engraving,
  textShadow: `0 1px 0 ${bronze.highlight}99, 0 -1px 0 #0000004d`,
}

/** A dark well cut into the plate, holding a control with cream text. */
export const well = {
  bgcolor: bronze.well,
  boxShadow: `inset 0 2px 3px #000a, 0 1px 0 ${bronze.highlight}80`,
  color: bronze.wellText,
}

/** Focus outline that stays visible on the bronze surface. */
export const plaqueFocus = { outline: `3px solid ${bronze.deep}`, outlineOffset: 2 }

export const plaqueDateField = {
  '& .MuiOutlinedInput-root': { ...well, borderRadius: '6px', '& fieldset': { border: 0 } },
  '& input': { minHeight: 32, color: bronze.wellText, colorScheme: 'dark' },
  '& .MuiFormHelperText-root': { color: bronze.error, fontWeight: 600, mx: 0 },
}

export const plaqueToggles = {
  ...well, borderRadius: '8px', p: '3px', gap: '3px',
  '& .MuiToggleButton-root': {
    border: 0, borderRadius: '6px !important', color: bronze.wellText,
    '&:hover': { bgcolor: '#ffffff14' },
  },
  // Selected: a raised, polished key with engraved text and an underline (not colour alone).
  '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': {
    color: bronze.engraving, textDecoration: 'underline', textUnderlineOffset: '0.25em',
    background: `linear-gradient(110deg, ${bronze.highlight}, ${bronze.light} 55%, ${bronze.mid})`,
    boxShadow: '0 1px 2px #000a, inset 0 1px 0 #fff8',
    textShadow: `0 1px 0 ${bronze.highlight}`,
  },
}

export const plaqueSwitch = {
  '& .MuiSwitch-track': { ...well, opacity: '1 !important' },
  '& .MuiSwitch-thumb': { bgcolor: bronze.highlight, boxShadow: '0 1px 2px #000a' },
  '& .Mui-checked + .MuiSwitch-track': { bgcolor: `${bronze.deep} !important` },
}
