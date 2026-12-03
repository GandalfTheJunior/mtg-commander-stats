import { magicColors, type MagicColor } from '../decks/api'
import type { DeckStatistics } from './api'

export type ManaColor = MagicColor | 'C'
/** Neutral brass for players and seats; one or more Mana colors otherwise. */
export type Liquid = 'neutral' | ManaColor[]

/** A deck's colour identity: the union of its commanders' effective identities in
 * WUBRG order, as the server computes it; an empty identity is colourless. */
export function deckIdentity(deck: Pick<DeckStatistics, 'commanders'>): ManaColor[] {
  const colors = new Set(deck.commanders.flatMap(commander => commander.effectiveColorIdentity ?? []))
  const identity = magicColors.filter(color => colors.has(color))
  return identity.length ? identity : ['C']
}
