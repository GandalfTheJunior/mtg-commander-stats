import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Alchemy } from './Alchemy'

afterEach(() => vi.restoreAllMocks())

function setup() {
  const { container, unmount } = render(<Alchemy />)
  const paper = screen.getByRole('button', { name: '4 Spieler' })
  const seal = container.querySelector<HTMLElement>('.alc-target')!
  vi.spyOn(seal, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 160, 160))
  paper.setPointerCapture = vi.fn()
  const at = (y: number) => ({ pointerId: 7, isPrimary: true, clientX: 180, clientY: y, button: 0 })
  const lift = () => fireEvent.pointerDown(paper, at(340))
  const cabinet = container.querySelector('.alc-cabinet')!
  const liquid = () => cabinet.querySelector('.alc-liquid path')!.getAttribute('d')
  return { at, lift, paper, seal, cabinet, liquid, unmount }
}

test('returning a parchment, escape and pointer cancellation preserve the current results', () => {
  const { at, lift, paper, seal, liquid } = setup()
  const original = liquid()
  for (const cancel of [
    () => fireEvent.pointerUp(paper, at(340)),
    () => fireEvent.pointerCancel(paper, at(180)),
    () => fireEvent.lostPointerCapture(paper, at(180)),
    () => fireEvent.keyDown(window, { key: 'Escape' }),
    () => fireEvent.blur(window),
  ]) {
    lift()
    fireEvent.pointerMove(paper, at(180))
    expect(seal).toHaveAttribute('data-over', 'true')
    cancel()
    fireEvent.pointerUp(paper, at(180))
    fireEvent.click(paper, { detail: 1 })
    expect(seal.parentElement).toHaveAttribute('data-holding', 'false')
    expect(paper).toHaveAttribute('aria-pressed', 'false')
    expect(liquid()).toBe(original)
  }
})

test('a valid drop starts mixing and an interruption continues from the painted level', () => {
  let frame: FrameRequestCallback
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(fn => { frame = fn; return 42 })
  const stop = vi.spyOn(window, 'cancelAnimationFrame')
  const { at, lift, paper, cabinet, liquid, unmount } = setup()
  const initial = liquid()
  lift()
  fireEvent.pointerUp(paper, at(180))
  expect(paper).toHaveAttribute('aria-pressed', 'true')
  expect(cabinet).toHaveTextContent('56,25 %')
  expect(cabinet).toHaveAttribute('data-brewing', 'true')
  const advance = (n: number) => act(() => { for (let i = 0; i <= n; i++) frame(i * 30) })
  advance(21)
  const mid = liquid()
  expect(mid).not.toBe(initial)
  fireEvent.click(screen.getByLabelText('6 Spieler'))
  expect(stop).toHaveBeenCalledWith(42)
  expect(liquid()).toBe(mid)
  advance(44)
  expect(cabinet).toHaveAttribute('data-brewing', 'false')
  expect(cabinet.querySelector('[data-mana=W]')).toHaveTextContent('Keine Daten')
  expect(cabinet.querySelector('[data-mana=G]')).toHaveTextContent('0 %0 von 6')
  expect(cabinet.querySelectorAll('[data-empty=true]')).toHaveLength(3)
  fireEvent.click(paper)
  stop.mockClear()
  unmount()
  expect(stop).toHaveBeenCalledWith(42)
})

test('reduced motion commits the exact target without requesting a frame', () => {
  const media = window.matchMedia('')
  vi.spyOn(window, 'matchMedia').mockReturnValue({ ...media, matches: true })
  const clock = vi.spyOn(window, 'requestAnimationFrame')
  const { paper, cabinet, liquid } = setup()
  fireEvent.click(paper)
  expect(cabinet).toHaveAttribute('data-brewing', 'false')
  expect(liquid()).toMatch(/^M14 95.9 /)
  expect(clock).not.toHaveBeenCalled()
})
