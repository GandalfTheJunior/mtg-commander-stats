/** Left padding that keeps content clear of the rolled edge, in theme spacing units. */
export const BARREL_INSET = 2.5

/**
 * Hover/press feedback for a clickable area on parchment: a translucent ink wash that darkens the
 * paper without hiding its grain. Hover fades in briefly (immediate under reduced motion); press is
 * immediate. Focus outlines stay with each caller, which resolves `interaction.focus` to dark ink
 * inside `ParchmentCard`.
 */
export const parchmentPress = {
  transition: 'background-color 150ms ease-out',
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
  '&:hover': { bgcolor: 'parchment.wash' },
  // Pressing responds at once; only the hover tone fades in.
  '&:active': { bgcolor: 'parchment.washPressed', transition: 'none' },
  // MUI's own highlight would add a second, theme-dependent overlay.
  '& .MuiCardActionArea-focusHighlight': { display: 'none' },
} as const
