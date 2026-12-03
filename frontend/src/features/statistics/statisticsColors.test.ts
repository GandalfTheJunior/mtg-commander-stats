import { expect, test } from 'vitest'
import { savedCommander } from '../../test/commanderFixtures'
import { deckIdentity } from './statisticsColors'

test('a single-colour deck keeps its colour', () => {
  expect(deckIdentity({ commanders: [savedCommander('Krenko', ['R'])] })).toEqual(['R'])
})

test('a multicolour identity is ordered WUBRG regardless of the stored order', () => {
  expect(deckIdentity({ commanders: [savedCommander('Atraxa', ['G', 'B', 'W', 'U'])] })).toEqual(['W', 'U', 'B', 'G'])
})

test('partner commanders contribute the union of their effective identities without duplicates', () => {
  const tymna = savedCommander('Tymna', ['W', 'B'])
  const kraum = { ...savedCommander('Kraum', ['U', 'R']), position: 2 }
  const thrasios = { ...savedCommander('Thrasios', ['G', 'U']), position: 2 }
  expect(deckIdentity({ commanders: [tymna, kraum] })).toEqual(['W', 'U', 'B', 'R'])
  expect(deckIdentity({ commanders: [kraum, thrasios] })).toEqual(['U', 'R', 'G'])
})

test('the chosen colour of a commander counts through its effective identity', () => {
  const chosen = { ...savedCommander('Faceless One', []), requiresChosenColor: true, chosenColor: 'G' as const, effectiveColorIdentity: ['G' as const] }
  expect(deckIdentity({ commanders: [chosen] })).toEqual(['G'])
})

test('an empty identity is colourless', () => {
  expect(deckIdentity({ commanders: [savedCommander('Karn', [])] })).toEqual(['C'])
})
