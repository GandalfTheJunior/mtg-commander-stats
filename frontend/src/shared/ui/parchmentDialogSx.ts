/** #457: the seal is centred; the secondary actions follow below it as full-width ink buttons. */
export const sealActionsSx = {
  p: 3, pt: 1, flexDirection: 'column', alignItems: 'stretch', gap: 1.5,
  '& > button:first-of-type': { alignSelf: 'center' },
  '& .MuiButton-root': { minHeight: 48 },
} as const
