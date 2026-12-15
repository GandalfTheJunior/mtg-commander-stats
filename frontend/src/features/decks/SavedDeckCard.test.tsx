import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import SavedDeckCard from './SavedDeckCard'
import type { SavedCompanion } from './api'
import { savedCommander } from '../../test/commanderFixtures'
import { deck, deckApi, showDeckApp } from '../../test/deckFixtures'
import { AppThemeProvider } from '../../theme/AppThemeProvider'

const first = { ...savedCommander("Kraum, Ludevic's Opus", ['U', 'R']), artCropUrl: 'https://cards.scryfall.io/art_crop/front/kraum.jpg', artist: 'First artist' }
const second = { ...savedCommander('Tymna the Weaver', ['W', 'B']), position: 2, oracleId: '00000000-0000-4000-8000-000000000402',
  artworkFaceIndex: 1, artCropUrl: 'https://cards.scryfall.io/art_crop/back/tymna.jpg', artist: 'Back-side artist' }
const companion: SavedCompanion = { oracleId: '00000000-0000-4000-8000-000000000410', name: 'Obosh, the Preypiercer',
  selectionRef: { scryfallCardId: '00000000-0000-4000-8000-000000000310' }, scryfallCardId: '00000000-0000-4000-8000-000000000310',
  colorIdentity: ['B', 'R'], artworkFaceIndex: null, artCropUrl: 'https://cards.scryfall.io/art_crop/front/obosh.jpg', illustrationId: null,
  artist: null, scryfallUri: null }
const show = (props: Parameters<typeof SavedDeckCard>[0]) => render(<AppThemeProvider><ul><SavedDeckCard {...props} /></ul></AppThemeProvider>)
afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, '', '/') })

test('one Commander: prominent name, quieter deck name, mana identity and independent artwork/pencil/editor targets (#431)', () => {
  const onOpen = vi.fn(), onOpenArtwork = vi.fn()
  show({ deck: { ...deck, name: 'Ein Deck', commanders: [first], colorIdentity: ['U', 'R'] }, onOpen, onOpenArtwork })
  const editor = screen.getByRole('button', { name: 'Ein Deck bearbeiten' })
  expect(editor).toHaveTextContent(first.name)
  expect(editor).not.toHaveTextContent('Ein Deck')
  expect(editor).toHaveAccessibleDescription(expect.stringContaining('Ein Deck'))
  expect(screen.getByRole('img', { name: 'Farbidentität: Blau, Rot' })).toBeInTheDocument()
  expect(screen.queryByText('Karte anzeigen')).not.toBeInTheDocument()
  const art = screen.getByRole('button', { name: `Karte anzeigen: ${first.name}` })
  const pencil = screen.getByRole('button', { name: 'Artwork ändern: Ein Deck' })
  expect(pencil).toHaveAttribute('aria-haspopup', 'dialog')
  expect(screen.getAllByRole('button', { name: /^Artwork/ })).toEqual([pencil])
  for (const target of [art, pencil]) expect(target.parentElement?.closest('button')).toBeNull()
  expect(art.contains(pencil) || pencil.contains(art)).toBe(false)
  expect(within(editor).queryByRole('button')).not.toBeInTheDocument()
  fireEvent.click(pencil)
  expect(onOpenArtwork).toHaveBeenCalledWith(expect.objectContaining({ id: deck.id }), pencil)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(onOpen).not.toHaveBeenCalled()
  fireEvent.click(art)
  expect(screen.getByRole('dialog', { name: first.name })).toBeInTheDocument()
  expect(onOpenArtwork).toHaveBeenCalledOnce()
  expect(onOpen).not.toHaveBeenCalled()
  fireEvent.click(editor)
  expect(onOpen).toHaveBeenCalledOnce()
})
test('two Commanders and a genuine Companion: the signet is one viewer target, one pencil opens the gallery (#431, #525)', () => {
  const onOpenArtwork = vi.fn()
  show({ deck: { ...deck, name: 'Partner-Protokoll', commanders: [second, first], companion, colorIdentity: ['W', 'U', 'B', 'R'] }, onOpen: vi.fn(), onOpenArtwork })
  const editor = screen.getByRole('button', { name: 'Partner-Protokoll bearbeiten' })
  // Commander lines in saved order, then the C-ring Companion line outside the editor's name.
  expect([...editor.querySelectorAll('span.MuiTypography-root')].map(line => line.textContent)).toEqual([first.name, second.name])
  expect(editor).not.toHaveTextContent(companion.name)
  expect(editor).toHaveAccessibleDescription(expect.stringContaining(`Companion: ${companion.name}`))
  expect(screen.getByText('Companion:').parentElement!.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  const frame = screen.getByRole('button', { name: `Karten anzeigen: ${first.name}, ${second.name}, Companion ${companion.name}` })
  expect(frame).toHaveAttribute('aria-haspopup', 'dialog')
  expect(screen.getAllByRole('button', { name: /anzeigen: / })).toEqual([frame])
  expect(screen.queryByRole('group', { name: 'Gespeicherte Kartenillustrationen' })).not.toBeInTheDocument()
  // The decorative L signet inside the target shows the Companion as the centred bottom artwork.
  const signet = frame.firstElementChild!
  expect(signet).toHaveAttribute('aria-hidden', 'true')
  expect(signet).toHaveStyle({ width: '112px', height: '82px' })
  expect(signet.children[2]).toHaveStyle({ left: '30%', top: '55%', width: '40%' })
  expect(screen.getByRole('img', { name: `Illustration für ${second.name}`, hidden: true })).toHaveAttribute('src', second.artCropUrl)
  const pencil = screen.getByRole('button', { name: 'Artwork ändern: Partner-Protokoll' })
  expect(screen.getAllByRole('button', { name: /^Artwork/ })).toEqual([pencil])
  // Sibling targets, never nested: the pencil sits on the frame's top-right corner, outside the frame.
  expect(frame.contains(pencil) || pencil.contains(frame)).toBe(false)
  expect(pencil.parentElement).toBe(frame.parentElement!.parentElement)
  expect(pencil).toHaveStyle({ position: 'absolute', top: '-22px', right: '-22px', width: '44px', height: '44px' })
  fireEvent.click(frame)
  const dialog = screen.getByRole('dialog', { name: first.name })
  expect(within(dialog).getAllByRole('tab').map(tab => tab.getAttribute('aria-label'))).toEqual([
    `${first.name}, Commander 1 von 2`, `${second.name}, Commander 2 von 2`, `${companion.name}, Companion`])
  expect(onOpenArtwork).not.toHaveBeenCalled()
  fireEvent.click(pencil)
  expect(onOpenArtwork).toHaveBeenCalledOnce()
})
test('missing or unsafe imagery and a long name keep a readable fallback', () => {
  const name = 'Long Commander name '.repeat(20).trim()
  show({ deck: { ...deck, everUsed: true, commanders: [{ ...savedCommander(name), artCropUrl: 'https://evil.test/art.jpg' }] }, onOpen: vi.fn() })
  expect(screen.getByRole('img', { name: `Keine Illustration für ${name} verfügbar`, hidden: true })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: `${deck.name} bearbeiten` })).toHaveTextContent(name)
  expect(screen.getByRole('button', { name: `Karte anzeigen: ${name}` })).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Farbidentität: Farblos' })).toBeInTheDocument()
})
test('a broken image falls back without changing the saved choice', () => {
  show({ deck: { ...deck, commanders: [first] }, onOpen: vi.fn() })
  fireEvent.error(screen.getByRole('img', { name: `Illustration für ${first.name}`, hidden: true }))
  expect(screen.getByRole('img', { name: `Keine Illustration für ${first.name} verfügbar`, hidden: true })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: `Artwork ändern: ${deck.name}` })).toBeInTheDocument()
})
test('a valid ManaBox link sits beside the deck name, outside the editor target', () => {
  const onOpen = vi.fn(), onOpenArtwork = vi.fn()
  const linked = { ...deck, manaBoxUrl: 'https://manabox.app/decks/Synthetic-Mixed_123' }
  show({ deck: linked, onOpen, onOpenArtwork })
  const link = screen.getByRole('link', { name: 'Alpha: Deck in ManaBox ansehen (öffnet einen neuen Tab)' })
  expect(link).toHaveAttribute('href', linked.manaBoxUrl)
  expect(link).toHaveAttribute('target', '_blank')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  expect(link.closest('button')).toBeNull()
  expect(link.parentElement?.parentElement).toHaveTextContent(deck.name)
  fireEvent.click(link)
  expect(onOpen).not.toHaveBeenCalled()
  expect(onOpenArtwork).not.toHaveBeenCalled()
})
test.each([null, 'https://evil.test/decks/id', 'https://www.manabox.app/decks/id'])('ManaBox value %j renders no control', url => {
  show({ deck: { ...deck, manaBoxUrl: url }, onOpen: vi.fn() })
  expect(screen.queryByRole('link')).not.toBeInTheDocument()
})
test('Meine Decks shows owner links on active and archived cards without provider reads', async () => {
  const linked = 'https://manabox.app/decks/Synthetic-Mixed_123'
  const api = deckApi([deck, ...[false, true].map((archived, index) => ({ ...deck, id: `00000000-0000-4000-8000-00000000020${index}`, name: `Linked ${index}`, everUsed: true, archived, manaBoxUrl: linked }))])
  showDeckApp('/decks')
  await screen.findByRole('button', { name: 'Linked 0 bearbeiten' })
  expect(screen.getAllByRole('link', { name: /ManaBox/ })).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Archivierte Decks' }))
  expect(screen.getAllByRole('link', { name: /ManaBox/ })).toHaveLength(2)
  expect(api.fetchMock.mock.calls.some(([url]) => url.includes('scryfall'))).toBe(false)
})
