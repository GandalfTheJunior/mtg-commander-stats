import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ThemeProvider } from '@mui/material/styles'
import { parchmentTheme } from '../../theme/theme'
import { DRAW_MS, InkTabIndicator, LOST_SLIDE_MS, SLIDE_MS } from './InkTabIndicator'

// Tab cells are 100px wide; each word is 40px wide, starts 30px into its cell and spans y 10–30.
const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const index = Number(this.closest('[data-index]')?.getAttribute('data-index'))
    if (this.hasAttribute('data-ink-label')) return rect(index * 100 + 30, 10, 40, 20)
    if (this.getAttribute('role') === 'tab') return rect(index * 100, 0, 100, 48)
    return rect(0, 0, 400, 48)
  })
})
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers() })
// The slide is placed in the next animation frame.
const nextFrame = () => act(() => { vi.advanceTimersToNextFrame() })
const transition = (element: HTMLElement, type: 'transitionrun' | 'transitionend', propertyName = 'left', elapsedTime = SLIDE_MS / 1000) =>
  act(() => { element.dispatchEvent(Object.assign(new Event(type), { propertyName, elapsedTime })) })

function Bar({ value }: { value: number }) {
  return <ThemeProvider theme={parchmentTheme}><div>
    {[0, 1, 2, 3].map(index => <button key={index} role="tab" data-index={index} aria-selected={index === value}>
      <span data-ink-label="">Tab {index}</span>
    </button>)}
    <InkTabIndicator value={String(value)} />
  </div></ThemeProvider>
}
const parts = (container: HTMLElement) => ({
  shadow: container.querySelector<HTMLElement>('[data-ink-shadow]')!,
  line: container.querySelector<HTMLElement>('[data-ink-underline]')!,
})

test('first render shows the shadow and the complete underline under the selected word at once', () => {
  const { container } = render(<Bar value={1} />)
  const { shadow, line } = parts(container)
  expect(line).toHaveAttribute('aria-hidden', 'true')
  expect(shadow).toHaveAttribute('aria-hidden', 'true')
  expect(line.dataset.phase).toBe('drawn')
  expect(line.style).toMatchObject({ left: '130px', width: '40px', top: '31px', clipPath: 'inset(0 0 0 0)', transition: 'none' })
  // The shadow fades out beyond the word but stays inside its 100px cell.
  expect(shadow.style).toMatchObject({ left: '108px', width: '84px', transition: 'none' })
})

test('the new stroke draws once this slide has ended, however late it started', () => {
  vi.useFakeTimers()
  // A rendered shadow: the draw waits for the slide's own end event.
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([rect(0, 0, 1, 1)] as unknown as DOMRectList)
  const { container, rerender } = render(<Bar value={0} />)
  const { shadow, line } = parts(container)
  rerender(<Bar value={2} />)
  nextFrame()
  // The end of an earlier, retargeted slide does not count.
  transition(shadow, 'transitionend')
  act(() => { vi.advanceTimersByTime(SLIDE_MS + 100) })
  expect(line.dataset.phase).toBe('hidden')
  transition(shadow, 'transitionrun', 'width')
  transition(shadow, 'transitionrun')
  transition(shadow, 'transitionend', 'width')
  expect(line.dataset.phase).toBe('hidden')
  // A slide ended early, without time elapsed, and run again does not count as arrived.
  transition(shadow, 'transitionend', 'left', 0)
  expect(line.dataset.phase).toBe('hidden')
  transition(shadow, 'transitionend')
  expect(line.dataset.phase).toBe('drawing')
  act(() => { vi.advanceTimersByTime(DRAW_MS) })
  expect(line.dataset.phase).toBe('drawn')
})

test('the stroke draws anyway when the slide end never arrives', () => {
  vi.useFakeTimers()
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([rect(0, 0, 1, 1)] as unknown as DOMRectList)
  const { container, rerender } = render(<Bar value={0} />)
  const { line } = parts(container)
  rerender(<Bar value={2} />)
  nextFrame()
  act(() => { vi.advanceTimersByTime(SLIDE_MS + LOST_SLIDE_MS - 1) })
  expect(line.dataset.phase).toBe('hidden')
  act(() => { vi.advanceTimersByTime(1) })
  expect(line.dataset.phase).toBe('drawing')
})

// In these tests the shadow is not rendered (jsdom has no layout), so the stroke follows after the slide time.
test('a tab change hides the old stroke, slides the shadow, then draws the new stroke', () => {
  vi.useFakeTimers()
  const { container, rerender } = render(<Bar value={0} />)
  const { shadow, line } = parts(container)
  rerender(<Bar value={3} />)
  nextFrame()
  expect(line.dataset.phase).toBe('hidden')
  expect(line.style).toMatchObject({ left: '330px', clipPath: 'inset(0 100% 0 0)', transition: 'none' })
  expect(shadow.style.left).toBe('308px')
  expect(shadow.style.transition).toContain(`left ${SLIDE_MS}ms`)
  act(() => { vi.advanceTimersByTime(SLIDE_MS) })
  expect(line.dataset.phase).toBe('drawing')
  expect(line.style).toMatchObject({ clipPath: 'inset(0 0 0 0)', transition: `clip-path ${DRAW_MS}ms ease-out` })
  act(() => { vi.advanceTimersByTime(DRAW_MS) })
  expect(line.dataset.phase).toBe('drawn')
})

test('a change while drawing restarts towards the latest tab', () => {
  vi.useFakeTimers()
  const { container, rerender } = render(<Bar value={0} />)
  const { line } = parts(container)
  rerender(<Bar value={1} />)
  nextFrame()
  act(() => { vi.advanceTimersByTime(SLIDE_MS + DRAW_MS / 2) })
  expect(line.dataset.phase).toBe('drawing')
  rerender(<Bar value={2} />)
  nextFrame()
  expect(line.dataset.phase).toBe('hidden')
  expect(line.style.left).toBe('230px')
  act(() => { vi.advanceTimersByTime(SLIDE_MS + DRAW_MS) })
  expect(line.dataset.phase).toBe('drawn')
})

test('under reduced motion the shadow jumps and the complete underline appears at once', () => {
  const matchMedia = window.matchMedia
  window.matchMedia = (query: string) => ({ ...matchMedia(query), matches: query === '(prefers-reduced-motion: reduce)' })
  try {
    const { container, rerender } = render(<Bar value={0} />)
    rerender(<Bar value={2} />)
    const { shadow, line } = parts(container)
    expect(line.dataset.phase).toBe('drawn')
    expect(line.style).toMatchObject({ left: '230px', clipPath: 'inset(0 0 0 0)', transition: 'none' })
    expect(shadow.style).toMatchObject({ left: '208px', transition: 'none' })
  } finally {
    window.matchMedia = matchMedia
  }
})
