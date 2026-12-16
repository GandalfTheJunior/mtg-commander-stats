import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { FullCardView } from './FullCardView'
import SavedDeckCard from './SavedDeckCard'
import { listDecks, type CardFace } from './api'
import { memberDecks } from '../games/api'
import { savedCommander } from '../../test/commanderFixtures'
import { deck } from '../../test/deckFixtures'
import { response, uid } from '../../test/gameFixtures'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { CLOSE_DURATION } from '../../shared/ui/ParchmentDialog'

const faces: CardFace[] = ['Front', 'Back'].map((name, faceIndex) => ({ faceIndex, name,
  typeLine: faceIndex === 0 ? 'Legendary Creature — Test' : 'Land', oracleText: `${name} rules\nSecond ability`,
  imageUrl: `https://cards.scryfall.io/normal/${name}.jpg` }))
const card = { ...savedCommander('Front // Back'), artworkFaceIndex: 1, cardFaces: faces }

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

test('opens the saved artwork face without fetching, switches faces, closes with Escape and restores focus', async () => {
  const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  render(<AppThemeProvider><FullCardView card={card} /></AppThemeProvider>)
  const trigger = screen.getByRole('button', { name: `Karte anzeigen: ${card.name}` })
  trigger.focus(); fireEvent.click(trigger)
  const dialog = screen.getByRole('dialog', { name: card.name })
  expect(within(dialog).getByRole('img', { name: 'Vollständige Karte: Back' })).toHaveAttribute('src', faces[1].imageUrl)
  expect(within(dialog).getByText('Land')).toBeInTheDocument()
  expect(within(dialog).getByText(/Back rules/)).toBeInTheDocument()
  const close = within(dialog).getByRole('button', { name: 'Schließen' })
  await waitFor(() => expect(close).toHaveFocus())
  // MUI's focus trap must reject focus moving outside the modal.
  act(() => trigger.focus())
  expect(trigger).not.toHaveFocus()
  expect(dialog.contains(document.activeElement) || document.activeElement?.contains(dialog)).toBe(true)
  // #239: a single top-right X, no footer close, and one flip button instead of a face selector.
  expect(within(dialog).getAllByRole('button', { name: 'Schließen' })).toHaveLength(1)
  expect(within(dialog).queryByRole('group', { name: 'Kartenseite' })).not.toBeInTheDocument()
  expect(within(dialog).getByText('Rückseite')).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Vorderseite anzeigen' }))
  expect(within(dialog).getByRole('img', { name: 'Vollständige Karte: Front' })).toHaveAttribute('src', faces[0].imageUrl)
  expect(within(dialog).getByRole('heading', { name: 'Front' })).toBeInTheDocument()
  expect(within(dialog).getByText('Legendary Creature — Test')).toBeInTheDocument()
  expect(within(dialog).getByText('Vorderseite')).toBeInTheDocument()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Rückseite anzeigen' }))
  expect(within(dialog).getByRole('img', { name: 'Vollständige Karte: Back' })).toBeInTheDocument()
  // The dialog title keeps the saved card identity while faces change.
  expect(screen.getByRole('dialog', { name: card.name })).toBe(dialog)
  fireEvent.keyDown(close, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(trigger).toHaveFocus()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('every close path rolls the parchment sheet up before it leaves; the closing sheet ignores input (#501)', () => {
  vi.useFakeTimers()
  try {
    render(<AppThemeProvider><FullCardView card={card} /></AppThemeProvider>)
    const trigger = screen.getByRole('button', { name: `Karte anzeigen: ${card.name}` })
    const paths: [string, (dialog: HTMLElement) => void][] = [
      ['X', dialog => fireEvent.click(within(dialog).getByRole('button', { name: 'Schließen' }))],
      ['Escape', dialog => fireEvent.keyDown(dialog, { key: 'Escape' })],
      ['backdrop', () => {
        const container = [...document.querySelectorAll('.MuiDialog-container')].at(-1)!
        fireEvent.mouseDown(container); fireEvent.click(container)
      }],
    ]
    for (const [, close] of paths) {
      trigger.focus(); fireEvent.click(trigger)
      act(() => { vi.advanceTimersByTime(1) })
      const dialog = screen.getByRole('dialog', { name: card.name })
      expect(dialog.closest('[data-parchment-dialog]')).not.toBeNull()
      expect(within(dialog).getByRole('button', { name: 'Schließen' })).toHaveFocus()
      // A face change before closing must not survive into the next opening.
      fireEvent.click(within(dialog).getByRole('button', { name: 'Vorderseite anzeigen' }))
      close(dialog)
      // The sheet is still there, rolling up: hidden, inert and deaf to a stale second close or face change.
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(dialog).toBeInTheDocument()
      expect(dialog).toHaveAttribute('inert')
      expect(trigger).toHaveFocus()
      fireEvent.click(within(dialog).getByRole('button', { name: 'Rückseite anzeigen', hidden: true }))
      expect(within(dialog).getByRole('img', { name: 'Vollständige Karte: Front', hidden: true })).toBeInTheDocument()
      act(() => { vi.advanceTimersByTime(CLOSE_DURATION + 50) })
      expect(dialog).not.toBeInTheDocument()
      expect(screen.queryByRole('dialog', { hidden: true })).not.toBeInTheDocument()
    }
    // Reopening starts again at the preferred (artwork) face.
    fireEvent.click(trigger)
    expect(within(screen.getByRole('dialog')).getByRole('img', { name: 'Vollständige Karte: Back' })).toBeInTheDocument()
  } finally { vi.useRealTimers() }
})

test('reopening while the previous sheet still rolls up opens a fresh sheet (#501)', () => {
  vi.useFakeTimers()
  try {
    render(<AppThemeProvider><FullCardView card={card} /></AppThemeProvider>)
    const trigger = screen.getByRole('button', { name: `Karte anzeigen: ${card.name}` })
    fireEvent.click(trigger)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Vorderseite anzeigen' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Schließen' }))
    act(() => { vi.advanceTimersByTime(CLOSE_DURATION / 2) })
    fireEvent.click(trigger)
    const dialog = screen.getByRole('dialog', { name: card.name })
    expect(dialog).not.toHaveAttribute('inert')
    expect(within(dialog).getByRole('img', { name: 'Vollständige Karte: Back' })).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(CLOSE_DURATION) })
    expect(screen.getAllByRole('dialog', { hidden: true })).toEqual([dialog])
  } finally { vi.useRealTimers() }
})

test('single-faced cards omit the flip row; more than two saved faces keep accessible face selection', () => {
  const view = render(<FullCardView card={{ ...card, artworkFaceIndex: 0, cardFaces: [faces[0]] }} />)
  fireEvent.click(screen.getByRole('button'))
  expect(screen.getByRole('img', { name: 'Vollständige Karte: Front' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /seite anzeigen/ })).not.toBeInTheDocument()
  expect(screen.queryByText('Vorderseite')).not.toBeInTheDocument()
  view.unmount()
  const third = { ...faces[0], faceIndex: 2, name: 'Third', oracleText: 'Third rules', imageUrl: 'https://cards.scryfall.io/normal/Third.jpg' }
  render(<FullCardView card={{ ...card, artworkFaceIndex: 2, cardFaces: [...faces, third] }} />)
  fireEvent.click(screen.getByRole('button'))
  const group = screen.getByRole('group', { name: 'Kartenseite' })
  expect(within(group).getByRole('button', { name: '3: Third' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByRole('button', { name: /seite anzeigen/ })).not.toBeInTheDocument()
  fireEvent.click(within(group).getByRole('button', { name: '2: Back' }))
  expect(screen.getByRole('img', { name: 'Vollständige Karte: Back' })).toBeInTheDocument()
  expect(screen.getByText(/Back rules/)).toBeInTheDocument()
})

test('two rules faces on one physical side (Adventure/split) keep name-based selection, never a front/back turn', () => {
  const { animate, restore } = stubAnimate()
  try {
    const shared = 'https://cards.scryfall.io/normal/beluna.jpg'
    const adventure: CardFace[] = [
      { faceIndex: 0, name: 'Beluna Grandsquall', typeLine: 'Legendary Creature — Giant Noble', oracleText: 'Beluna rules', imageUrl: shared },
      { faceIndex: 1, name: 'Seek Thrills', typeLine: 'Sorcery — Adventure', oracleText: 'Seek Thrills rules', imageUrl: shared },
    ]
    render(<FullCardView card={{ ...savedCommander('Beluna Grandsquall // Seek Thrills'), artworkFaceIndex: 0, cardFaces: adventure }} />)
    fireEvent.click(screen.getByRole('button'))
    const dialog = screen.getByRole('dialog', { name: 'Beluna Grandsquall // Seek Thrills' })
    expect(within(dialog).queryByRole('button', { name: /seite anzeigen/ })).not.toBeInTheDocument()
    expect(within(dialog).queryByText('Vorderseite')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('Rückseite')).not.toBeInTheDocument()
    const group = within(dialog).getByRole('group', { name: 'Kartenseite' })
    expect(within(group).getByRole('button', { name: '1: Beluna Grandsquall' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(group).getByRole('button', { name: '2: Seek Thrills' }))
    expect(within(group).getByRole('button', { name: '2: Seek Thrills' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByRole('heading', { name: 'Seek Thrills' })).toBeInTheDocument()
    expect(within(dialog).getByText('Sorcery — Adventure')).toBeInTheDocument()
    expect(within(dialog).getByText('Seek Thrills rules')).toBeInTheDocument()
    // The same physical card image remains; no card turn is animated.
    expect(within(dialog).getByRole('img', { name: 'Vollständige Karte: Seek Thrills' })).toHaveAttribute('src', shared)
    expect(animate).not.toHaveBeenCalled()
  } finally { restore() }
})

test('a two-face snapshot without a displayable image for one side keeps name-based selection', () => {
  render(<FullCardView card={{ ...card, cardFaces: [faces[0], { ...faces[1], imageUrl: null }] }} />)
  fireEvent.click(screen.getByRole('button'))
  expect(screen.queryByRole('button', { name: /seite anzeigen/ })).not.toBeInTheDocument()
  const group = screen.getByRole('group', { name: 'Kartenseite' })
  expect(within(group).getByRole('button', { name: '2: Back' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByText('Kein Kartenbild gespeichert.')).toBeInTheDocument()
  fireEvent.click(within(group).getByRole('button', { name: '1: Front' }))
  expect(screen.getByRole('img', { name: 'Vollständige Karte: Front' })).toBeInTheDocument()
})

type FakeAnimation = { keyframes: Keyframe[]; finish: () => void; cancel: ReturnType<typeof vi.fn>; onfinish: (() => void) | null }
function stubAnimate() {
  const animations: FakeAnimation[] = []
  const animate = vi.fn(function (this: HTMLElement, keyframes: Keyframe[]) {
    const animation: FakeAnimation = { keyframes, cancel: vi.fn(), onfinish: null, finish: () => act(() => animation.onfinish?.()) }
    animations.push(animation)
    return animation as unknown as Animation
  })
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, writable: true, value: animate })
  return { animations, animate, restore: () => { delete (HTMLElement.prototype as Partial<HTMLElement>).animate } }
}

test('the flip turns the card wrapper, swaps image and text at the half-turn and ignores repeated activation', () => {
  const { animations, animate, restore } = stubAnimate()
  try {
    render(<FullCardView card={card} />)
    fireEvent.click(screen.getByRole('button'))
    const flip = screen.getByRole('button', { name: 'Vorderseite anzeigen' })
    fireEvent.click(flip)
    expect(animate).toHaveBeenCalledOnce()
    expect(animations[0].keyframes.at(-1)?.transform).toContain('rotateY(90deg)')
    // Until the half-turn, image, text and labels still describe the same (old) face.
    expect(screen.getByRole('img', { name: 'Vollständige Karte: Back' })).toBeInTheDocument()
    expect(screen.getByText(/Back rules/)).toBeInTheDocument()
    fireEvent.click(flip)
    expect(animate).toHaveBeenCalledOnce()
    animations[0].finish()
    expect(screen.getByRole('img', { name: 'Vollständige Karte: Front' })).toBeInTheDocument()
    expect(screen.getByText(/Front rules/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rückseite anzeigen' })).toBeInTheDocument()
    expect(animations[1].keyframes[0].transform).toContain('rotateY(-90deg)')
    expect(animations[1].keyframes.at(-1)?.transform).toContain('rotateY(0deg)')
    fireEvent.click(screen.getByRole('button', { name: 'Rückseite anzeigen' }))
    expect(animate).toHaveBeenCalledTimes(2)
    animations[1].finish()
    fireEvent.click(screen.getByRole('button', { name: 'Rückseite anzeigen' }))
    expect(animate).toHaveBeenCalledTimes(3)
    // Closing mid-turn cancels the running animation.
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }))
    expect(animations[2].cancel).toHaveBeenCalled()
  } finally { restore() }
})

test('reduced motion changes the face immediately without animating', () => {
  const { animate, restore } = stubAnimate()
  const original = window.matchMedia
  window.matchMedia = ((query: string) => ({ ...original(query), matches: query.includes('prefers-reduced-motion') })) as typeof window.matchMedia
  try {
    render(<FullCardView card={card} />)
    fireEvent.click(screen.getByRole('button'))
    fireEvent.click(screen.getByRole('button', { name: 'Vorderseite anzeigen' }))
    expect(screen.getByRole('img', { name: 'Vollständige Karte: Front' })).toBeInTheDocument()
    expect(animate).not.toHaveBeenCalled()
  } finally { restore(); window.matchMedia = original }
})

test('an exceptional gameplay face takes precedence over the artwork face', () => {
  render(<FullCardView card={{ ...card, selectionRef: { ...card.selectionRef, gameplayFaceIndex: 0 } }} />)
  fireEvent.click(screen.getByRole('button'))
  expect(screen.getByRole('img', { name: 'Vollständige Karte: Front' })).toBeInTheDocument()
})

test('missing legacy snapshots and failed images remain readable without a lookup', () => {
  const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock)
  const view = render(<FullCardView card={{ ...card, cardFaces: null }} />)
  fireEvent.click(screen.getByRole('button'))
  expect(screen.getByText('Kein Kartenbild gespeichert.')).toBeInTheDocument()
  expect(screen.getByText('Typzeile nicht gespeichert.')).toBeInTheDocument()
  expect(screen.getByText('Regeltext nicht gespeichert.')).toBeInTheDocument()
  view.rerender(<FullCardView card={card} />)
  fireEvent.error(screen.getByRole('img', { name: 'Vollständige Karte: Back' }))
  expect(screen.getByText('Kartenbild konnte nicht geladen werden.')).toBeInTheDocument()
  expect(screen.getByText(/Back rules/)).toBeInTheDocument()
  expect(screen.getByText('Land')).toBeInTheDocument()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('only visible artworks preload every safe face, and unmount cancels unfinished images', () => {
  const observers: { notify: (visible: boolean) => void; disconnect: ReturnType<typeof vi.fn> }[] = []
  vi.stubGlobal('IntersectionObserver', class {
    disconnect = vi.fn()
    observe = vi.fn()
    constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit) {
      expect(options.rootMargin).toBe('0px')
      observers.push({ notify: visible => callback([{ isIntersecting: visible } as IntersectionObserverEntry], this as unknown as IntersectionObserver), disconnect: this.disconnect })
    }
  })
  const images: { src: string; complete: boolean; removeAttribute: ReturnType<typeof vi.fn> }[] = []
  vi.stubGlobal('Image', class {
    src = ''; complete = false; removeAttribute = vi.fn()
    constructor() { images.push(this) }
  })
  const view = render(<>{[0, 1].map(index => <FullCardView key={index} card={{ ...card, cardFaces: [...faces,
    { ...faces[0], faceIndex: 2 }, { ...faces[1], faceIndex: 3, imageUrl: 'https://evil.test/image.jpg' }] }} artwork />)}</>)
  expect(images).toHaveLength(0)
  act(() => observers[1].notify(false))
  expect(images).toHaveLength(0)
  act(() => observers[0].notify(true))
  expect(images.map(image => image.src)).toEqual(faces.map(face => face.imageUrl))
  expect(observers[0].disconnect).toHaveBeenCalledOnce()
  act(() => observers[1].notify(true))
  expect(images).toHaveLength(4)
  images[0].complete = true
  view.unmount()
  expect(images[0].removeAttribute).not.toHaveBeenCalled()
  for (const image of images.slice(1)) expect(image.removeAttribute).toHaveBeenCalledWith('src')
  expect(observers.every(observer => observer.disconnect.mock.calls.length >= 1)).toBe(true)
})

test('own paired decks keep one gallery action and open all cards from the single signet target (#525)', async () => {
  const onOpen = vi.fn(), onOpenArtwork = vi.fn(), fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  const second = { ...savedCommander('Partner'), position: 2 }
  render(<SavedDeckCard deck={{ ...deck, commanders: [card, second], companion: { ...savedCommander('Companion'), cardFaces: faces } }}
    onOpen={onOpen} onOpenArtwork={onOpenArtwork} />)
  fireEvent.click(screen.getByRole('button', { name: `Artwork ändern: ${deck.name}` }))
  expect(onOpenArtwork).toHaveBeenCalledOnce()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  const frame = screen.getByRole('button', { name: `Karten anzeigen: ${card.name}, Partner, Companion Companion` })
  fireEvent.click(frame)
  const dialog = screen.getByRole('dialog', { name: card.name })
  for (const name of [second.name, 'Companion', card.name]) {
    fireEvent.click(within(dialog).getByRole('tab', { name: new RegExp(`^${name},`) }))
    expect(dialog).toHaveAccessibleName(name)
  }
  // Backdrop dismissal closes only the viewer, never the gallery or the deck editor underneath.
  const backdrop = [...document.querySelectorAll('.MuiBackdrop-root')].at(-1)!
  fireEvent.mouseDown(backdrop); fireEvent.click(backdrop)
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(onOpenArtwork).toHaveBeenCalledOnce()
  expect(onOpen).not.toHaveBeenCalled()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('deck and member selection parsers preserve the saved Commander and Companion faces', async () => {
  const stored = { ...deck, commanders: [card], companion: { ...savedCommander('Companion'), cardFaces: faces } }
  const fetchMock = vi.fn(async () => response([stored])); vi.stubGlobal('fetch', fetchMock)
  for (const result of [await listDecks(), await memberDecks(uid(1), uid(2))]) {
    expect(result[0].commanders[0].cardFaces).toEqual(faces)
    expect(result[0].companion?.cardFaces).toEqual(faces)
  }
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test.each([[{ ...faces[0], faceIndex: -1 }], [{ ...faces[0], oracleText: 123 }], [faces[0], faces[0]], []].map(cardFaces => ({ cardFaces })))(
  'rejects malformed face snapshots: $cardFaces', async ({ cardFaces }) => {
    vi.stubGlobal('fetch', vi.fn(async () => response([{ ...deck, commanders: [{ ...card, cardFaces }] }])))
    await expect(listDecks()).rejects.toThrow(/card face/)
  })

describe('card switcher (#525)', () => {
  const partner = { ...savedCommander('Partner'), position: 2, artworkFaceIndex: null,
    cardFaces: [{ faceIndex: null, name: 'Partner', typeLine: 'Legendary Creature — Partner', oracleText: 'Partner rules', imageUrl: 'https://cards.scryfall.io/normal/Partner.jpg' }] }
  const companion = { ...savedCommander('Lurrus of the Dream-Den'), artworkFaceIndex: null,
    cardFaces: [{ faceIndex: null, name: 'Lurrus of the Dream-Den', typeLine: 'Legendary Creature — Cat Nightmare', oracleText: 'Lifelink', imageUrl: 'https://cards.scryfall.io/normal/Lurrus.jpg' }] }
  // Saved out of order: the view follows the saved positions, then the Companion.
  const full = { commanders: [partner, card], companion }
  const open = (deckCards: Parameters<typeof FullCardView>[0]['deck']) => {
    render(<AppThemeProvider><FullCardView deck={deckCards}>Signet</FullCardView></AppThemeProvider>)
    fireEvent.click(screen.getByRole('button', { name: /^Karten? anzeigen/ }))
    return screen.getByRole('dialog')
  }
  const tabs = (dialog: HTMLElement) => within(dialog).getAllByRole('tab')

  test('the single trigger names every card and opens at the first; tabs follow Commander 1, Commander 2, Companion', () => {
    render(<AppThemeProvider><FullCardView deck={full}>Signet</FullCardView></AppThemeProvider>)
    const trigger = screen.getByRole('button', { name: `Karten anzeigen: ${card.name}, Partner, Companion Lurrus of the Dream-Den` })
    expect(trigger).toHaveTextContent('Signet')
    fireEvent.click(trigger)
    const dialog = screen.getByRole('dialog', { name: card.name })
    const list = within(dialog).getByRole('tablist', { name: 'Karten des Decks' })
    expect(tabs(dialog).map(tab => tab.getAttribute('aria-label'))).toEqual([
      `${card.name}, Commander 1 von 2`, 'Partner, Commander 2 von 2', 'Lurrus of the Dream-Den, Companion'])
    expect(tabs(dialog).map(tab => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    expect(tabs(dialog).map(tab => tab.tabIndex)).toEqual([0, -1, -1])
    // Only the Companion tab carries the C ring; the visible names are clamped, the full name stays in the label.
    expect(tabs(dialog).map(tab => tab.querySelectorAll('svg').length)).toEqual([0, 0, 1])
    expect(list.style.gridTemplateColumns || getComputedStyle(list).gridTemplateColumns).toContain('repeat(3')
    const panel = within(dialog).getByRole('tabpanel')
    expect(panel).toHaveAccessibleName(`${card.name}, Commander 1 von 2`)
    expect(tabs(dialog)[0]).toHaveAttribute('aria-controls', panel.id)
  })

  test('title, image, text, face and tokens belong to the selected card; switching resets the face as a fresh opening does', () => {
    const dialog = open({ commanders: [card, { ...partner, relatedTokens: [] }], companion })
    expect(within(dialog).getByRole('img', { name: 'Vollständige Karte: Back' })).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Vorderseite anzeigen' }))
    expect(within(dialog).getByRole('img', { name: 'Vollständige Karte: Front' })).toBeInTheDocument()
    fireEvent.click(tabs(dialog)[1])
    expect(dialog).toHaveAccessibleName('Partner')
    expect(within(dialog).getByRole('img', { name: 'Vollständige Karte: Partner' })).toHaveAttribute('src', partner.cardFaces[0].imageUrl)
    expect(within(dialog).getByText('Legendary Creature — Partner')).toBeInTheDocument()
    expect(within(dialog).getByText('Partner rules')).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: /seite anzeigen/ })).not.toBeInTheDocument()
    expect(tabs(dialog).map(tab => tab.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false'])
    expect(within(dialog).getByRole('tabpanel')).toHaveAccessibleName('Partner, Commander 2 von 2')
    fireEvent.click(tabs(dialog)[2])
    expect(dialog).toHaveAccessibleName('Lurrus of the Dream-Den')
    expect(within(dialog).getByText('Lifelink')).toBeInTheDocument()
    // Back to the first card: its preferred (artwork) face again, not the face chosen before.
    fireEvent.click(tabs(dialog)[0])
    expect(within(dialog).getByRole('img', { name: 'Vollständige Karte: Back' })).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { name: 'Back' })).toBeInTheDocument()
    // The live region holds the switched card's text, so the new card is announced.
    expect(within(dialog).getByRole('heading', { name: 'Back' }).closest('[aria-live="polite"]')).not.toBeNull()
  })

  test('arrow keys, Home and End move focus and selection without wrapping', () => {
    const dialog = open(full)
    const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key })
    act(() => tabs(dialog)[0].focus())
    press('ArrowLeft')
    expect(tabs(dialog)[0]).toHaveFocus()
    expect(dialog).toHaveAccessibleName(card.name)
    press('ArrowRight')
    expect(tabs(dialog)[1]).toHaveFocus()
    expect(tabs(dialog)[1]).toHaveAttribute('aria-selected', 'true')
    expect(dialog).toHaveAccessibleName('Partner')
    press('End')
    expect(tabs(dialog)[2]).toHaveFocus()
    expect(dialog).toHaveAccessibleName('Lurrus of the Dream-Den')
    press('ArrowRight')
    expect(tabs(dialog)[2]).toHaveFocus()
    expect(dialog).toHaveAccessibleName('Lurrus of the Dream-Den')
    press('Home')
    expect(tabs(dialog)[0]).toHaveFocus()
    expect(tabs(dialog).map(tab => tab.tabIndex)).toEqual([0, -1, -1])
  })

  test('a clearly horizontal touch swipe on the card image switches cards; short, vertical or mouse gestures do not', () => {
    const dialog = open(full)
    const image = () => within(dialog).getByRole('img', { name: /^Vollständige Karte/ }).parentElement!
    expect(image().closest('[data-card-swipe]')).toHaveStyle({ touchAction: 'pan-y', overflow: 'hidden' })
    const swipe = (dx: number, dy: number, pointerType = 'touch') => {
      fireEvent.pointerDown(image(), { pointerId: 1, pointerType, clientX: 200, clientY: 300 })
      fireEvent.pointerUp(image(), { pointerId: 1, pointerType, clientX: 200 + dx, clientY: 300 + dy })
    }
    swipe(60, 0)
    expect(dialog).toHaveAccessibleName(card.name) // no wrap-around before the first card
    swipe(-40, 0)
    expect(dialog).toHaveAccessibleName(card.name) // below the minimum distance
    swipe(-60, -80)
    expect(dialog).toHaveAccessibleName(card.name) // vertical scrolling dominates
    swipe(-120, 0, 'mouse')
    expect(dialog).toHaveAccessibleName(card.name)
    // A cancelled pointer (the browser took over a vertical scroll) never switches.
    fireEvent.pointerDown(image(), { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 300 })
    fireEvent.pointerCancel(image(), { pointerId: 1, pointerType: 'touch' })
    fireEvent.pointerUp(image(), { pointerId: 1, pointerType: 'touch', clientX: 60, clientY: 300 })
    expect(dialog).toHaveAccessibleName(card.name)
    swipe(-60, 20)
    expect(dialog).toHaveAccessibleName('Partner')
    swipe(-80, 10)
    expect(dialog).toHaveAccessibleName('Lurrus of the Dream-Den')
    swipe(-80, 0)
    expect(dialog).toHaveAccessibleName('Lurrus of the Dream-Den') // no wrap-around after the last card
    swipe(80, 0)
    expect(dialog).toHaveAccessibleName('Partner')
    expect(tabs(dialog)[1]).toHaveAttribute('aria-selected', 'true')
  })

  test('a single card keeps the unchanged view without tabs or swipe handling; a Commander with Companion has two tabs', () => {
    let dialog = open({ commanders: [card] })
    expect(screen.getByRole('button', { name: `Karte anzeigen: ${card.name}`, hidden: true })).toBeInTheDocument()
    expect(within(dialog).queryByRole('tablist')).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('tabpanel')).not.toBeInTheDocument()
    expect(within(dialog).getByRole('img', { name: 'Vollständige Karte: Back' }).parentElement).not.toHaveStyle({ touchAction: 'pan-y' })
    expect(dialog.querySelector('[data-card-swipe], [data-card-side]')).toBeNull()
    cleanup()
    dialog = open({ commanders: [card], companion })
    expect(tabs(dialog).map(tab => tab.getAttribute('aria-label'))).toEqual([`${card.name}, Commander`, 'Lurrus of the Dream-Den, Companion'])
  })

  test('a switch scrolls the panel back to the top; the panel is focusable for keyboard scrolling (review of #525)', () => {
    const dialog = open(full)
    const panel = within(dialog).getByRole('tabpanel')
    expect(panel).toHaveAttribute('tabindex', '0')
    panel.scrollTop = 400
    fireEvent.click(tabs(dialog)[1])
    expect(within(dialog).getByRole('tabpanel')).toBe(panel)
    expect(panel.scrollTop).toBe(0)
    panel.scrollTop = 250
    act(() => tabs(dialog)[1].focus())
    fireEvent.keyDown(tabs(dialog)[1], { key: 'End' })
    expect(panel.scrollTop).toBe(0)
  })

  test('a single card keeps its non-focusable scroll body', () => {
    const dialog = open({ commanders: [card] })
    expect(dialog.querySelector('.MuiDialogContent-root')).not.toHaveAttribute('tabindex')
  })

  test('reopening after a switch starts at the first card again', async () => {
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    render(<AppThemeProvider><FullCardView deck={full}>Signet</FullCardView></AppThemeProvider>)
    const trigger = screen.getByRole('button', { name: /^Karten anzeigen/ })
    trigger.focus(); fireEvent.click(trigger)
    fireEvent.click(tabs(screen.getByRole('dialog'))[2])
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
    fireEvent.click(trigger)
    expect(screen.getByRole('dialog')).toHaveAccessibleName(card.name)
    expect(tabs(screen.getByRole('dialog'))[0]).toHaveAttribute('aria-selected', 'true')
  })

  describe('slide animation (#533)', () => {
    const WIDTH = 300, DISTANCE = WIDTH + 16
    const strip = (dialog: HTMLElement) => dialog.querySelector<HTMLElement>('[data-card-swipe]')!.firstElementChild as HTMLElement
    const side = (dialog: HTMLElement, value: -1 | 1) => dialog.querySelector(`[data-card-side="${value}"]`)
    const sideImage = (dialog: HTMLElement, value: -1 | 1) => side(dialog, value)?.querySelector('img')?.getAttribute('src') ?? null
    const touch = (dialog: HTMLElement) => {
      const target = () => within(dialog).getByRole('img', { name: /^Vollständige Karte/ })
      const at = (dx: number, dy = 0) => ({ pointerId: 1, pointerType: 'touch', clientX: 200 + dx, clientY: 300 + dy })
      return {
        down: () => fireEvent.pointerDown(target(), at(0)),
        move: (dx: number, dy = 0) => fireEvent.pointerMove(target(), at(dx, dy)),
        up: (dx: number, dy = 0) => fireEvent.pointerUp(target(), at(dx, dy)),
        cancel: () => fireEvent.pointerCancel(target(), at(0)),
      }
    }
    const motion = () => {
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(WIDTH)
      return stubAnimate()
    }

    test('tabs and keys slide only the image in the card order; text switches at once; jumps skip the intermediate card', () => {
      const { animations, animate, restore } = motion()
      try {
        const dialog = open(full)
        // At rest both sides hold the neighbours at their preferred faces, hidden from assistive technology.
        expect(side(dialog, -1)).toBeNull()
        expect(sideImage(dialog, 1)).toBe(partner.cardFaces[0].imageUrl)
        expect(side(dialog, 1)).toHaveAttribute('aria-hidden', 'true')
        fireEvent.click(tabs(dialog)[1])
        expect(animate).toHaveBeenCalledOnce()
        expect(animate.mock.contexts[0]).toBe(strip(dialog))
        expect(animations[0].keyframes).toEqual([{ transform: `translateX(${DISTANCE}px)` }, { transform: 'translateX(0)' }])
        // Title, tab, text and image switched at the trigger; the leaving card (its shown face) waits on the left.
        expect(dialog).toHaveAccessibleName('Partner')
        expect(within(dialog).getByText('Partner rules')).toBeInTheDocument()
        expect(within(dialog).getByRole('img', { name: 'Vollständige Karte: Partner' })).toBeInTheDocument()
        expect(sideImage(dialog, -1)).toBe(faces[1].imageUrl)
        expect(side(dialog, 1)).toBeNull()
        animations[0].finish()
        expect(sideImage(dialog, -1)).toBe(faces[1].imageUrl)
        expect(sideImage(dialog, 1)).toBe(companion.cardFaces[0].imageUrl)
        // A jump from the first card to the Companion slides directly, with the first card leaving, not the Partner.
        fireEvent.click(tabs(dialog)[0])
        expect(animations[1].keyframes[0]).toEqual({ transform: `translateX(${-DISTANCE}px)` })
        expect(sideImage(dialog, 1)).toBe(partner.cardFaces[0].imageUrl)
        animations[1].finish()
        act(() => tabs(dialog)[0].focus())
        fireEvent.keyDown(tabs(dialog)[0], { key: 'End' })
        expect(animations[2].keyframes[0]).toEqual({ transform: `translateX(${DISTANCE}px)` })
        expect(sideImage(dialog, -1)).toBe(faces[1].imageUrl)
        expect(side(dialog, 1)).toBeNull()
        expect(dialog).toHaveAccessibleName('Lurrus of the Dream-Den')
        expect(strip(dialog).style.transform).toBe('')
      } finally { restore() }
    })

    test('a horizontal drag moves the strip with the finger; release past the threshold slides on, otherwise it springs back', () => {
      const { animations, restore } = motion()
      try {
        const dialog = open(full)
        const finger = touch(dialog)
        // Too short or mostly vertical: the strip stays where it is (the browser scrolls).
        finger.down(); finger.move(-4); finger.move(-5, 40)
        expect(strip(dialog).style.transform).toBe('')
        finger.up(-5, 40)
        expect(animations).toHaveLength(0)
        // Below the threshold: follows, then springs back from where it was released without switching.
        finger.down(); finger.move(-20); finger.move(-30)
        expect(strip(dialog).style.transform).toBe('translateX(-30px)')
        finger.up(-30)
        expect(dialog).toHaveAccessibleName(card.name)
        expect(animations[0].keyframes).toEqual([{ transform: 'translateX(-30px)' }, { transform: 'translateX(0)' }])
        expect(strip(dialog).style.transform).toBe('')
        // Past the threshold: the Partner, attached on the right, continues from the released position.
        finger.down(); finger.move(-100)
        expect(strip(dialog).style.transform).toBe('translateX(-100px)')
        expect(sideImage(dialog, 1)).toBe(partner.cardFaces[0].imageUrl)
        finger.up(-100)
        expect(dialog).toHaveAccessibleName('Partner')
        expect(animations[1].keyframes[0]).toEqual({ transform: `translateX(${DISTANCE - 100}px)` })
        expect(strip(dialog).style.transform).toBe('')
        // A drag during the slide stops it at rest and shows the real neighbours again.
        finger.down()
        expect(animations[1].cancel).toHaveBeenCalled()
        expect(sideImage(dialog, 1)).toBe(companion.cardFaces[0].imageUrl)
        finger.move(70)
        expect(strip(dialog).style.transform).toBe('translateX(70px)')
        // A cancelled pointer (the browser took over) springs back without switching.
        finger.cancel()
        expect(dialog).toHaveAccessibleName('Partner')
        expect(animations[2].keyframes[0]).toEqual({ transform: 'translateX(70px)' })
        // The drag never moves further than one card.
        finger.down(); finger.move(-900)
        expect(strip(dialog).style.transform).toBe(`translateX(${-WIDTH}px)`)
        finger.up(-900)
        expect(dialog).toHaveAccessibleName('Lurrus of the Dream-Den')
      } finally { restore() }
    })

    test('towards a missing card the strip gives way damped and always springs back', () => {
      const { animations, restore } = motion()
      try {
        const dialog = open(full)
        const finger = touch(dialog)
        finger.down(); finger.move(100)
        expect(strip(dialog).style.transform).toBe('translateX(25px)')
        finger.up(100)
        expect(dialog).toHaveAccessibleName(card.name)
        expect(animations[0].keyframes[0]).toEqual({ transform: 'translateX(25px)' })
        fireEvent.click(tabs(dialog)[2])
        animations[1].finish()
        expect(side(dialog, 1)).toBeNull()
        finger.down(); finger.move(-200)
        expect(strip(dialog).style.transform).toBe('translateX(-50px)')
        finger.up(-200)
        expect(dialog).toHaveAccessibleName('Lurrus of the Dream-Den')
        expect(animations[2].keyframes[0]).toEqual({ transform: 'translateX(-50px)' })
      } finally { restore() }
    })

    test('overlapping switches, a switch during a card turn and closing mid-slide end at rest without a finish event', () => {
      const { animations, restore } = motion()
      try {
        const dialog = open({ commanders: [card, partner], companion })
        fireEvent.click(tabs(dialog)[1])
        // No finish event: the strip is already at rest underneath the animation.
        expect(strip(dialog).style.transform).toBe('')
        fireEvent.click(tabs(dialog)[2])
        expect(animations[0].cancel).toHaveBeenCalled()
        expect(sideImage(dialog, -1)).toBe(partner.cardFaces[0].imageUrl)
        expect(dialog).toHaveAccessibleName('Lurrus of the Dream-Den')
        // Back to the first card, turn it, and switch during the turn: the turn is cancelled, the slide starts.
        fireEvent.click(tabs(dialog)[0])
        fireEvent.click(within(dialog).getByRole('button', { name: 'Vorderseite anzeigen' }))
        const turn = animations.at(-1)!
        expect(turn.keyframes.at(-1)?.transform).toContain('rotateY(90deg)')
        fireEvent.click(tabs(dialog)[1])
        expect(turn.cancel).toHaveBeenCalled()
        const running = animations.at(-1)!
        expect(running.keyframes[0]).toEqual({ transform: `translateX(${DISTANCE}px)` })
        fireEvent.click(within(dialog).getByRole('button', { name: 'Schließen' }))
        expect(running.cancel).toHaveBeenCalled()
        expect(strip(dialog).style.transform).toBe('')
      } finally { restore() }
    })

    test('reduced motion switches instantly: no tracking, no slide, the swipe threshold still applies', () => {
      const { animate, restore } = motion()
      const original = window.matchMedia
      window.matchMedia = ((query: string) => ({ ...original(query), matches: query.includes('prefers-reduced-motion') })) as typeof window.matchMedia
      try {
        const dialog = open(full)
        const finger = touch(dialog)
        finger.down(); finger.move(-100)
        expect(strip(dialog).style.transform).toBe('')
        finger.up(-100)
        expect(dialog).toHaveAccessibleName('Partner')
        fireEvent.click(tabs(dialog)[2])
        expect(dialog).toHaveAccessibleName('Lurrus of the Dream-Den')
        expect(animate).not.toHaveBeenCalled()
        expect(sideImage(dialog, -1)).toBe(partner.cardFaces[0].imageUrl)
      } finally { restore(); window.matchMedia = original }
    })
  })
})
