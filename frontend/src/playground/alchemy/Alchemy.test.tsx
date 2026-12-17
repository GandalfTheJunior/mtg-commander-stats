import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Alchemy } from './Alchemy'

const original = Element.prototype.getBoundingClientRect

beforeEach(() => {
  // The lab is 360 px wide (one viewBox unit per pixel); the cauldron mouth
  // sits near (180, 234). Parchments lie on the desk below.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.classList.contains('lab')) return DOMRect.fromRect({ x: 0, y: 0, width: 360, height: 345 })
    if (this.classList.contains('parchment')) {
      const index = [...this.parentElement!.children].indexOf(this)
      return DOMRect.fromRect({ x: 10 + (index % 3) * 116, y: 400 + Math.floor(index / 3) * 74, width: 104, height: 62 })
    }
    return original.call(this)
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'vibrate')
})

function clock() {
  const callbacks = new Map<number, FrameRequestCallback>()
  let id = 0,
    now = 0
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    callbacks.set(++id, fn)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (key: number) => callbacks.delete(key))
  function advance(ms: number) {
    const end = now + ms
    while (now < end) {
      now = Math.min(now + 20, end)
      const pending = [...callbacks.values()]
      callbacks.clear()
      act(() => pending.forEach((cb) => cb(now)))
    }
  }
  return { advance, callbacks }
}

function fixture() {
  const vibration = vi.fn<(time: number) => boolean>(() => true)
  Object.defineProperty(navigator, 'vibrate', { value: vibration, configurable: true })
  const timer = clock()
  const view = render(<Alchemy />)
  const root = view.container.querySelector<HTMLElement>('.alchemy')!
  const vial = (name: string) => screen.getByRole('button', { name: new RegExp('^' + name + ':') })
  const level = (color: string) =>
    Number(view.container.querySelector<HTMLElement>(`.vial[data-color=${color}] .tube`)!.style.getPropertyValue('--level'))
  const counter = (color: string) => view.container.querySelector(`.vial[data-color=${color}] .pct`)!.textContent
  return { ...view, ...timer, root, vial, level, counter, pulses: () => vibration.mock.calls.length }
}
const parchment = (name: string) => screen.getByRole('button', { name })
const pointer = (target: Element, type: 'Down' | 'Move' | 'Up', x: number, y: number) =>
  fireEvent[`pointer${type}`](target, { pointerId: 1, button: 0, clientX: x, clientY: y })

test('the resting lab shows every colour of the whole sample', () => {
  const { vial, counter, level, root } = fixture()
  expect(screen.getByText('Alle Spielerzahlen', { selector: '.mast span' })).toBeInTheDocument()
  expect(parchment('Alle Spielerzahlen, im Kessel')).toHaveAttribute('aria-pressed', 'true')
  expect(vial('Blau')).toHaveAccessibleName('Blau: 40,74 %, 22 Siege in 54 Spielen')
  expect(vial('Blau')).toHaveAttribute('aria-pressed', 'true')
  expect(counter('U')).toBe('40,74\u202f%')
  expect(level('W')).toBeCloseTo(31.58)
  expect(root.querySelectorAll('.leader')).toHaveLength(1)
  expect(screen.getByRole('status')).toHaveTextContent('Blau führt mit 40,74 %')
  fireEvent.click(vial('Rot'))
  expect(screen.getByText('Rot · 33,33 %')).toBeInTheDocument()
})

test('a tapped parchment brews: statistics apply at once, the liquids follow', () => {
  const { advance, callbacks, vial, level, counter, root, pulses } = fixture()
  fireEvent.click(screen.getByLabelText('Kurzer Vibrationsimpuls'))
  fireEvent.click(parchment('4 Spieler brauen'))
  expect(parchment('4 Spieler, im Kessel')).toHaveAttribute('aria-pressed', 'true')
  expect(vial('Weiß')).toHaveAccessibleName('Weiß: 35 %, 7 Siege in 20 Spielen')
  expect(root).toHaveAttribute('data-brewing', 'true')
  expect(pulses()).toBe(1)
  advance(20)
  expect(level('W')).toBeCloseTo(31.58)
  advance(900) // Drained and mixing: the old liquid is gone, the number fades.
  expect(level('W')).toBe(0)
  expect(Number(root.querySelector<HTMLElement>('.lab')!.style.getPropertyValue('--heat'))).toBeGreaterThan(0.5)
  advance(800)
  expect(level('U')).toBeGreaterThan(0)
  expect(level('U')).toBeLessThan(56.25)
  advance(800)
  expect(level('U')).toBeCloseTo(56.25)
  expect(counter('U')).toBe('56,25\u202f%')
  expect(root).toHaveAttribute('data-brewing', 'false')
  expect(callbacks.size).toBe(0)
  expect(pulses()).toBe(2)
  expect(screen.getByRole('status')).toHaveTextContent('4 Spieler: Trank gebraut. Blau führt mit 56,25 %')
})

test('dragging a parchment opens the circle; releasing over the cauldron brews', () => {
  const { root, advance } = fixture()
  const sheet = parchment('5 Spieler brauen')
  pointer(sheet, 'Down', 180, 480)
  pointer(sheet, 'Move', 182, 477) // Below the activation distance: still a tap.
  expect(root).toHaveAttribute('data-holding', 'false')
  pointer(sheet, 'Move', 190, 440)
  expect(root).toHaveAttribute('data-holding', 'true')
  expect(root).toHaveAttribute('data-over', 'false')
  expect(screen.getByText('Über den Kessel halten oder zurücklegen')).toBeInTheDocument()
  expect(sheet.querySelector<HTMLElement>('.sheet')!.style.transform).toMatch(/^translate\(10px, -40px\)/)
  pointer(sheet, 'Move', 182, 250)
  expect(root).toHaveAttribute('data-over', 'true')
  expect(screen.getByText('Loslassen – der Kessel übernimmt')).toBeInTheDocument()
  pointer(sheet, 'Up', 182, 250)
  fireEvent.click(sheet) // The click after a drag must not brew a second time.
  expect(root).toHaveAttribute('data-holding', 'false')
  expect(screen.getByText('5 Spieler', { selector: '.mast span' })).toBeInTheDocument()
  advance(3000)
  // Five players: a measured zero for white, unlike a missing colour.
  expect(screen.getByRole('button', { name: 'Weiß: 0 %, 0 Siege in 10 Spielen' })).toBeInTheDocument()
})

test('a parchment released away from the cauldron goes back to the desk', () => {
  const { root, callbacks } = fixture()
  const sheet = parchment('3 Spieler brauen')
  pointer(sheet, 'Down', 300, 430)
  pointer(sheet, 'Move', 300, 380)
  expect(root).toHaveAttribute('data-holding', 'true')
  pointer(sheet, 'Up', 330, 380)
  fireEvent.click(sheet)
  expect(root).toHaveAttribute('data-holding', 'false')
  expect(sheet.querySelector<HTMLElement>('.sheet')!.style.transform).toBe('')
  expect(parchment('Alle Spielerzahlen, im Kessel')).toBeInTheDocument()
  expect(callbacks.size).toBe(0)
  // Escape and a cancelled pointer also put a held sheet back.
  pointer(sheet, 'Down', 300, 430)
  pointer(sheet, 'Move', 250, 300)
  fireEvent.keyDown(sheet, { key: 'Escape' })
  expect(root).toHaveAttribute('data-holding', 'false')
  pointer(sheet, 'Down', 300, 430)
  pointer(sheet, 'Move', 180, 240)
  fireEvent.pointerCancel(sheet, { pointerId: 1 })
  expect(root).toHaveAttribute('data-holding', 'false')
  expect(parchment('Alle Spielerzahlen, im Kessel')).toBeInTheDocument()
  // The parchment already in the cauldron cannot be picked up again.
  const active = parchment('Alle Spielerzahlen, im Kessel')
  pointer(active, 'Down', 60, 430)
  pointer(active, 'Move', 60, 300)
  expect(root).toHaveAttribute('data-holding', 'false')
})

test('a new parchment mid-brew continues from the painted liquid', () => {
  const { advance, level, callbacks, vial, unmount } = fixture()
  fireEvent.click(parchment('2 Spieler brauen'))
  advance(1900)
  const white = level('W')
  expect(white).toBeGreaterThan(0)
  fireEvent.click(parchment('6 Spieler brauen'))
  advance(20)
  expect(level('W')).toBeCloseTo(white, 0)
  expect(callbacks.size).toBe(1)
  advance(3000)
  // No games with white or black at six players: corked, never a zero.
  expect(vial('Weiß')).toHaveAccessibleName('Weiß: keine Daten')
  expect(level('W')).toBe(0)
  expect(document.querySelector('.vial[data-color=B]')).toHaveAttribute('data-missing', 'true')
  expect(document.querySelector('.vial[data-color=B] .pct')!.textContent).toBe('—')
  fireEvent.click(vial('Schwarz'))
  expect(screen.getByText('Keine Partien mit Schwarz')).toBeInTheDocument()
  fireEvent.click(parchment('Alle Spielerzahlen brauen'))
  advance(200)
  unmount()
  expect(callbacks.size).toBe(0)
})

test('reduced motion and a hidden page settle immediately', () => {
  const media = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', () => media)
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const { advance, level, callbacks, root, counter } = fixture()
  fireEvent.click(parchment('4 Spieler brauen'))
  advance(600)
  hidden.mockReturnValue(true)
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(callbacks.size).toBe(0)
  expect(level('U')).toBeCloseTo(56.25)
  expect(counter('U')).toBe('56,25\u202f%')
  expect(root).toHaveAttribute('data-brewing', 'false')
  hidden.mockReturnValue(false)
  media.matches = true
  fireEvent.click(parchment('3 Spieler brauen'))
  expect(callbacks.size).toBe(0)
  expect(level('U')).toBeCloseTo(58.33)
  expect(root).toHaveAttribute('data-brewing', 'false')
})

test('the tuning panel changes and resets the brewing time', () => {
  fixture()
  const slider = screen.getByLabelText('Brauzeit')
  fireEvent.change(slider, { target: { value: '1500' } })
  expect(screen.getByText('1500 ms', { selector: 'summary span' })).toBeInTheDocument()
  fireEvent.click(screen.getByText('Auf Standard zurücksetzen'))
  expect(screen.getByText('2400 ms', { selector: 'summary span' })).toBeInTheDocument()
})
