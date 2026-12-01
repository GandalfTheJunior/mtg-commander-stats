// Shared values of the gold plaque experiment (GoldPlaque.tsx); not approved for production.

export type GoldTone = 'brass' | 'yellow' | 'bronze'

export type GoldPalette = {
  light: string
  mid: string
  dark: string
  deep: string
  rim: string
  highlight: string
  engraving: string
}

/** Three candidate tones: the first draft's brass, a brighter yellow gold and a darker bronze. */
export const golds: Record<GoldTone, GoldPalette> = {
  brass: { light: '#D4B46A', mid: '#B08C47', dark: '#94713A', deep: '#4F3A17', rim: '#5E4419', highlight: '#F3DDA4', engraving: '#3B2A0E' },
  yellow: { light: '#EACB6A', mid: '#CFA93E', dark: '#AE8A2C', deep: '#5C4510', rim: '#6E5214', highlight: '#FFF0B8', engraving: '#3F2E06' },
  bronze: { light: '#C99A64', mid: '#A57541', dark: '#835A30', deep: '#43280F', rim: '#4F3015', highlight: '#EFCFA0', engraving: '#2C1906' },
}

/** Default tone, used by the stories' controls. */
export const gold = golds.brass

/** Serif heading cut into the gold: dark recess with a lit lower edge. */
export const engravedFor = (tone: GoldPalette) => ({
  fontFamily: 'Georgia, "Times New Roman", serif',
  fontWeight: 600,
  letterSpacing: '0.02em',
  color: tone.engraving,
  textShadow: `0 1px 0 ${tone.highlight}99, 0 -1px 0 #0000004d`,
})

export const engraved = engravedFor(gold)
