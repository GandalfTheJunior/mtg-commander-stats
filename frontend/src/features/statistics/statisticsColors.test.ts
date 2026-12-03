import { expect, test } from 'vitest'
import { savedCommander } from '../../test/commanderFixtures'
import { deckIdentity, mixColors } from './statisticsColors'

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

const rgb = (hex: string) => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16))

test('a single colour mixes to itself', () => {
  expect(mixColors(['#8DBBFF'])).toBe('#8DBBFF')
  expect(mixColors(['#A7ADB5'])).toBe('#A7ADB5')
})

test('mixes keep the saturation of their parts instead of turning grey or brown', () => {
  // Red and green: a clear orange, not the grey-brown of a plain RGB average.
  const [r, g, b] = rgb(mixColors(['#FF9C90', '#A6CFAB']))
  expect(r).toBeGreaterThan(g)
  expect(g).toBeGreaterThan(b)
  expect(r - b).toBeGreaterThan(60)
  // Blue and green: turquoise, with blue and green clearly above red.
  const [r2, g2, b2] = rgb(mixColors(['#8DBBFF', '#A6CFAB']))
  expect(Math.min(g2, b2) - r2).toBeGreaterThan(40)
})

test('the mix does not depend on the order of the colours', () => {
  expect(mixColors(['#F4EBDF', '#9E89A8', '#FF9C90'])).toBe(mixColors(['#FF9C90', '#F4EBDF', '#9E89A8']))
})
