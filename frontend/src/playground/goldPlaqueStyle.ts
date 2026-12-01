// Shared values of the gold plaque experiment (GoldPlaque.tsx); not approved for production.
export const gold = {
  light: '#D4B46A',
  mid: '#B08C47',
  dark: '#94713A',
  deep: '#4F3A17',
  rim: '#5E4419',
  highlight: '#F3DDA4',
  engraving: '#3B2A0E',
}

/** Serif heading cut into the gold: dark recess with a lit lower edge. */
export const engraved = {
  fontFamily: 'Georgia, "Times New Roman", serif',
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: gold.engraving,
  textShadow: `0 1px 0 ${gold.highlight}99, 0 -1px 0 #0000004d`,
}
