// Trial of a marble plaque in the game editor; not yet approved for production.
// Colours stay local until the PO approves the design; theme tokens follow with the adoption.

export type MarbleTone = 'white' | 'cream' | 'greige'

export type MarblePalette = {
  /** Stone base, from the lit upper left to the shaded lower right. */
  light: string
  base: string
  shade: string
  /** Main veins and the finer secondary veins. */
  vein: string
  fineVein: string
  /** Soft clouding inside the stone. */
  cloud: string
  /** Polished edge highlight and the dark groove of the frame. */
  highlight: string
  groove: string
  engraving: string
}

/** Candidate stones after the PO's references: white with grey veins, cream with gold veins, greige. */
export const marbles: Record<MarbleTone, MarblePalette> = {
  white: { light: '#FAF9F6', base: '#ECEAE5', shade: '#D6D3CC', vein: '#7D838A', fineVein: '#9EA3A8', cloud: '#B9BDC0', highlight: '#FFFFFF', groove: '#8A8780', engraving: '#2F2C29' },
  cream: { light: '#F6EFE6', base: '#E7DACB', shade: '#CDBBA8', vein: '#B0864A', fineVein: '#8E7560', cloud: '#B8A08A', highlight: '#FFFBF4', groove: '#8C7660', engraving: '#33261B' },
  greige: { light: '#E6E1D8', base: '#D3CBBE', shade: '#B9AE9E', vein: '#F2EBDD', fineVein: '#8F8474', cloud: '#A79A88', highlight: '#F7F3EC', groove: '#7F7466', engraving: '#2B241D' },
}

export const marble = marbles.cream

/** Serif heading cut into the stone: dark recess with a lit lower edge. */
export const engravedFor = (stone: MarblePalette) => ({
  fontFamily: 'Georgia, "Times New Roman", serif',
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: stone.engraving,
  textShadow: `0 1px 0 ${stone.highlight}cc, 0 -1px 0 #0000003d`,
})

const wellText = '#F4EBDF'

/** A dark well cut into the stone, holding a control with cream text. */
export const well = {
  bgcolor: '#2B2722EB',
  boxShadow: 'inset 0 2px 3px #000a, 0 1px 0 #ffffffb3',
  color: wellText,
}

/** Focus outline that stays visible on the light stone. */
export const plaqueFocus = { outline: '3px solid #2B2722', outlineOffset: 2 }

export const plaqueError = '#7E1B17'

export const plaqueDateField = {
  '& .MuiOutlinedInput-root': { ...well, borderRadius: '6px', '& fieldset': { border: 0 } },
  '& input': { minHeight: 32, color: wellText, colorScheme: 'dark' },
  '& .MuiFormHelperText-root': { color: plaqueError, fontWeight: 600, mx: 0 },
}

export const plaqueTogglesFor = (stone: MarblePalette) => ({
  ...well, borderRadius: '8px', p: '3px', gap: '3px',
  '& .MuiToggleButton-root': {
    border: 0, borderRadius: '6px !important', color: wellText,
    '&:hover': { bgcolor: '#ffffff14' },
  },
  // Selected: a raised, polished stone key with engraved text and an underline (not colour alone).
  '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': {
    color: stone.engraving, textDecoration: 'underline', textUnderlineOffset: '0.25em',
    background: `linear-gradient(110deg, ${stone.light}, ${stone.base} 55%, ${stone.shade})`,
    boxShadow: '0 1px 2px #000a, inset 0 1px 0 #fff',
  },
})

export const plaqueSwitchFor = (stone: MarblePalette) => ({
  '& .MuiSwitch-track': { ...well, opacity: '1 !important' },
  '& .MuiSwitch-thumb': { bgcolor: stone.light, boxShadow: '0 1px 2px #000a' },
  '& .Mui-checked + .MuiSwitch-track': { bgcolor: '#4A4239 !important' },
})
