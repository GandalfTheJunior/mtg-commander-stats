import { render } from '@testing-library/react'
import { expect, test } from 'vitest'
import { DeckArtwork } from './DeckArtwork'

const card = (name: string, position = 1) => ({ name, artCropUrl: `https://cards.scryfall.io/${position}.jpg`, oracleId: `oracle-${name}`, position })

test('the tile keeps one fixed size and stays decorative for every deck shape', () => {
  const sizes = [undefined, { commanders: [card('A')] }, { commanders: [card('A'), card('B', 2)], companion: card('C') }].map(deck => {
    const { container, unmount } = render(<DeckArtwork deck={deck} />)
    const tile = container.firstElementChild as HTMLElement
    expect(tile).toHaveAttribute('aria-hidden', 'true')
    const size = [getComputedStyle(tile).width, getComputedStyle(tile).height]
    unmount()
    return size.join('x')
  })
  expect(new Set(sizes)).toEqual(new Set(['52pxx64px']))
})

test('partners share the tile in two halves and a companion adds one badge image', () => {
  const { container } = render(<DeckArtwork deck={{ commanders: [card('A'), card('B', 2), card('Ignored', 3)], companion: card('C', 4) }} />)
  expect([...container.querySelectorAll('img')].map(image => image.getAttribute('src')))
    .toEqual(['https://cards.scryfall.io/1.jpg', 'https://cards.scryfall.io/2.jpg', 'https://cards.scryfall.io/4.jpg'])
})

test('the small tile of the statistics rows is 40×50px for every deck shape (#496)', () => {
  const sizes = [undefined, { commanders: [card('A')] }, { commanders: [card('A'), card('B', 2)] }].map(deck => {
    const { container, unmount } = render(<DeckArtwork deck={deck} size="small" />)
    const tile = container.firstElementChild as HTMLElement
    const size = [getComputedStyle(tile).width, getComputedStyle(tile).height]
    unmount()
    return size.join('x')
  })
  expect(new Set(sizes)).toEqual(new Set(['40pxx50px']))
})
