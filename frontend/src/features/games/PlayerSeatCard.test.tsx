import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { PlayerSeatCard, type PlayerSeatCardProps } from './PlayerSeatCard'
import { savedCommander } from '../../test/commanderFixtures'
import { uid } from '../../test/gameFixtures'

const props = (overrides: Partial<PlayerSeatCardProps> = {}): PlayerSeatCardProps => ({
  seatKey: 1, position: 1, count: 2, name: 'Ada', done: true, expanded: true, startSeat: 1, busy: false,
  deck: { id: uid(101), name: 'Praetors’ Council', commanders: [savedCommander('Atraxa')], colorIdentity: [], companion: null },
  result: { mode: 'WIN', draft: {}, count: 2, hasWinner: false },
  onSelect: vi.fn(), onToggle: vi.fn(), onChangeMember: vi.fn(), onChangeDeck: vi.fn(), onMoveUp: vi.fn(), onMoveDown: vi.fn(),
  onRemove: vi.fn(), onResult: vi.fn(), onDraw: vi.fn(), ...overrides,
})

const original = window.matchMedia
afterEach(() => { window.matchMedia = original })

function reduceMotion() {
  window.matchMedia = ((query: string) => ({ ...original(query), matches: query.includes('prefers-reduced-motion') })) as typeof window.matchMedia
}

test('collapsing hides the details from assistive technology and the tab order at once, while they animate out (#382)', () => {
  const { rerender } = render(<PlayerSeatCard {...props()} />)
  const toggle = screen.getByRole('button', { name: 'Spieler 1 einklappen' })
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('button', { name: 'Mitglied ändern' })).toBeVisible()

  rerender(<PlayerSeatCard {...props({ expanded: false })} />)
  expect(screen.getByRole('button', { name: 'Spieler 1 bearbeiten' })).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('button', { name: 'Mitglied ändern' })).not.toBeInTheDocument()
  // Still mounted for the exit animation, but inert and hidden from assistive technology.
  const details = document.getElementById('game-1-details')
  expect(details).not.toBeNull()
  expect(details).toHaveAttribute('inert')
  expect(details).toHaveAttribute('aria-hidden', 'true')
})

test('with reduced motion the details unmount without an animation (#382)', async () => {
  reduceMotion()
  const { rerender } = render(<PlayerSeatCard {...props()} />)
  rerender(<PlayerSeatCard {...props({ expanded: false })} />)
  await waitFor(() => expect(document.getElementById('game-1-details')).toBeNull())
})

test('the parchment card keeps the drag target and seat semantics (#382)', () => {
  render(<PlayerSeatCard {...props({ seatKey: 7, position: 2, expanded: false })} />)
  const card = screen.getByRole('region', { name: 'Spieler 2' })
  expect(card).toHaveAttribute('data-seat-key', '7')
  expect(screen.getByRole('button', { name: 'Ada verschieben' })).toBeInTheDocument()
})

test('an empty slot offers member selection (#382)', () => {
  const onSelect = vi.fn()
  render(<PlayerSeatCard {...props({ name: undefined, deck: undefined, done: false, expanded: false, onSelect })} />)
  screen.getByRole('button', { name: 'Spieler 1 auswählen' }).click()
  expect(onSelect).toHaveBeenCalledOnce()
})

test('tapping the grip opens a move menu instead of card buttons; a drag does not (#382)', () => {
  const onMoveUp = vi.fn(), onMoveDown = vi.fn()
  render(<PlayerSeatCard {...props({ position: 1, count: 2, onMoveUp, onMoveDown })} />)
  expect(screen.queryByRole('button', { name: 'Spieler 1 nach unten' })).not.toBeInTheDocument()
  const grip = screen.getByRole('button', { name: 'Ada verschieben' })
  expect(grip).toHaveAttribute('aria-haspopup', 'menu')

  fireEvent.pointerDown(grip, { clientX: 10, clientY: 10 })
  fireEvent.pointerMove(grip, { clientX: 10, clientY: 60 })
  fireEvent.click(grip)
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()

  fireEvent.pointerDown(grip, { clientX: 10, clientY: 10 })
  fireEvent.click(grip)
  expect(screen.getByRole('menuitem', { name: 'Spieler 1 nach oben' })).toHaveAttribute('aria-disabled', 'true')
  fireEvent.click(screen.getByRole('menuitem', { name: 'Spieler 1 nach unten' }))
  expect(onMoveDown).toHaveBeenCalledOnce()
  expect(onMoveUp).not.toHaveBeenCalled()
})

test('a companion is named in upright text, announced as Companion, and the deck name is not shown (#382)', () => {
  const base = props().deck!
  const { name, oracleId, selectionRef, scryfallCardId, colorIdentity, artworkFaceIndex, artCropUrl, illustrationId, artist, scryfallUri, cardFaces } = savedCommander('Lutri, the Spellchaser')
  render(<PlayerSeatCard {...props({ deck: { ...base, companion: { name, oracleId, selectionRef, scryfallCardId, colorIdentity, artworkFaceIndex, artCropUrl, illustrationId, artist, scryfallUri, cardFaces } } })} />)
  const companion = screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === 'Companion: Lutri, the Spellchaser')
  expect(companion).toHaveStyle({ fontStyle: 'normal' })
  expect(screen.queryByText('Praetors’ Council')).not.toBeInTheDocument()
})
