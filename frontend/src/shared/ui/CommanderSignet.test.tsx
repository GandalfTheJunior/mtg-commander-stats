import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { CommanderSignet, CommanderText } from './CommanderSignet'

const card = (name: string, position = 1) => ({ name, artCropUrl: `https://cards.scryfall.io/${name}.jpg`, position })
const partners = [card('B', 2), card('A')]
const companion = card('C')

for (const [size, width, height] of [['S', 48, 35], ['M', 64, 47], ['L', 112, 82]] as const) {
  test.each([
    { name: 'empty', deck: undefined, slots: [] },
    { name: 'solo', deck: { commanders: [card('A')] }, slots: [[0, 0, 100]] },
    { name: 'solo and companion', deck: { commanders: [card('A')], companion }, slots: [[12.5, 0, 75], [30, 60, 40]] },
    { name: 'partners', deck: { commanders: partners }, slots: [[0, 25.75, 48.5], [51.5, 25.75, 48.5]] },
    { name: 'partners and companion', deck: { commanders: [...partners, card('Ignored', 3)], companion },
      slots: [[0, 12, 48.5], [51.5, 12, 48.5], [30, 55, 40]] },
  ])(`${size} keeps the decorative frame fixed for $name`, ({ deck, slots }) => {
    const { container } = render(<CommanderSignet deck={deck} size={size} />)
    const frame = container.firstElementChild!
    expect(frame).toHaveAttribute('aria-hidden', 'true')
    expect(frame).toHaveStyle({ width: `${width}px`, height: `${height}px` })
    expect(frame.children).toHaveLength(slots.length)
    slots.forEach(([x, y, scale], index) => {
      const slot = frame.children[index]
      expect(slot).toHaveStyle({ left: `${x}%`, top: `${y}%`, width: `${scale}%`, height: `${scale}%` })
      const image = slot.querySelector('img')!
      expect(image).toHaveStyle({ objectFit: 'contain' })
      expect(image.alt).toBe(`Illustration für ${['A', 'B', 'C'][index === slots.length - 1 && deck?.companion ? 2 : index]}`)
    })
  })
}

test('missing and failed artwork retain their original slots', () => {
  const { container } = render(<CommanderSignet deck={{ commanders: [card('A')], companion: { ...companion, artCropUrl: null } }} />)
  const [first, second] = container.firstElementChild!.children
  fireEvent.error(screen.getByAltText('Illustration für A'))
  expect(first).toContainElement(screen.getByLabelText('Keine Illustration für A verfügbar'))
  expect(second).toContainElement(screen.getByLabelText('Keine Illustration für C verfügbar'))
})

test('the text block orders bold partner lines, an accessible Companion line and the optional deck name', () => {
  const { container } = render(<CommanderText deck={{ commanders: partners, companion }} deckName="Deck" />)
  expect(container.firstElementChild).toHaveStyle({ fontWeight: 700 })
  expect([...container.firstElementChild!.children].map(line => line.textContent)).toEqual(['A', 'B'])
  expect(screen.getByText('A')).toHaveStyle({ display: 'block' })
  const line = container.children[1]
  expect(line).toHaveTextContent('Companion: C')
  expect(line.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(screen.getByText('Companion:')).toHaveStyle({ position: 'absolute', overflow: 'hidden' })
  expect(container.lastElementChild).toHaveTextContent('Deck')
})
