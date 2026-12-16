import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ThemeProvider } from '@mui/material/styles'
import { parchmentTheme } from '../../theme/theme'
import { DRAW_MS, InkTabIndicator, SLIDE_MS } from './InkTabIndicator'

// Tab cells are 100px wide; each word is 40px wide, starts 30px into its cell and spans y 10–30.
const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect

/** A Web Animation stand-in (jsdom has none) whose end the test decides. */
type Motion = { target: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions, end: () => Promise<void>, cancelled: boolean }
let motions: Motion[] = []
beforeEach(() => {
  motions = []
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const index = Number(this.closest('[data-index]')?.getAttribute('data-index'))
    if (this.hasAttribute('data-ink-label')) return rect(index * 100 + 30, 10, 40, 20)
    if (this.getAttribute('role') === 'tab') return rect(index * 100, 0, 100, 48)
    return rect(0, 0, 400, 48)
  })
  HTMLElement.prototype.animate = function (this: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    let resolve!: () => void
    let reject!: (error: Error) => void
    const finished = new Promise<void>((done, fail) => { resolve = done; reject = fail })
    const motion: Motion = { target: this, keyframes, options, cancelled: false, end: async () => { await act(async () => resolve()) } }
    motions.push(motion)
    return { finished, cancel: () => { motion.cancelled = true; reject(new Error('AbortError')) }, finish: () => resolve() } as unknown as Animation
  } as typeof HTMLElement.prototype.animate
})
afterEach(() => { vi.restoreAllMocks(); delete (HTMLElement.prototype as Partial<HTMLElement>).animate })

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
  expect(line.style).toMatchObject({ left: '130px', width: '40px', top: '31px', clipPath: 'inset(0 0 0 0)' })
  // The shadow fades out beyond the word but stays inside its 100px × 48px cell.
  expect(shadow.style).toMatchObject({ left: '108px', width: '84px', top: '0px', height: '42px' })
  expect(motions).toEqual([])
})

test('a tab change hides the old stroke, slides the shadow, and draws the new stroke only after the slide', async () => {
  const { container, rerender } = render(<Bar value={0} />)
  const { shadow, line } = parts(container)
  rerender(<Bar value={3} />)
  expect(line.dataset.phase).toBe('hidden')
  expect(line.style).toMatchObject({ left: '330px', clipPath: 'inset(0 100% 0 0)' })
  expect(shadow.style).toMatchObject({ left: '308px', width: '84px' })
  const [slide] = motions
  expect(slide.target).toBe(shadow)
  expect(slide.keyframes).toEqual([{ left: '8px', top: '0px', width: '84px' }, { left: '308px', top: '0px', width: '84px' }])
  expect(slide.options.duration).toBe(SLIDE_MS)
  expect(motions).toHaveLength(1)
  await slide.end()
  expect(line.dataset.phase).toBe('drawing')
  const draw = motions[1]
  expect(draw.target).toBe(line)
  // Left to right: the clip opens from the right edge.
  expect(draw.keyframes).toEqual([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }])
  expect(draw.options.duration).toBe(DRAW_MS)
  expect(line.style.clipPath).toBe('inset(0 0 0 0)')
  await draw.end()
  expect(line.dataset.phase).toBe('drawn')
})

test('a change during a slide or a draw restarts towards the latest tab', async () => {
  const { container, rerender } = render(<Bar value={0} />)
  const { line } = parts(container)
  rerender(<Bar value={1} />)
  rerender(<Bar value={2} />)
  // The first slide is stopped and can no longer start a draw.
  expect(motions[0].cancelled).toBe(true)
  await act(async () => { await Promise.resolve() })
  expect(line.dataset.phase).toBe('hidden')
  await motions[1].end()
  expect(line.dataset.phase).toBe('drawing')
  rerender(<Bar value={3} />)
  // The half-drawn stroke disappears at once.
  expect(motions[2].cancelled).toBe(true)
  expect(line.dataset.phase).toBe('hidden')
  expect(line.style).toMatchObject({ left: '330px', clipPath: 'inset(0 100% 0 0)' })
  await motions[3].end()
  await motions[4].end()
  expect(line.dataset.phase).toBe('drawn')
})

test('selecting the shown tab again changes nothing', () => {
  const { container, rerender } = render(<Bar value={2} />)
  rerender(<Bar value={2} />)
  expect(parts(container).line.dataset.phase).toBe('drawn')
  expect(motions).toEqual([])
})

test('under reduced motion the shadow jumps and the complete underline appears at once', () => {
  const matchMedia = window.matchMedia
  window.matchMedia = (query: string) => ({ ...matchMedia(query), matches: query === '(prefers-reduced-motion: reduce)' })
  try {
    const { container, rerender } = render(<Bar value={0} />)
    rerender(<Bar value={2} />)
    const { shadow, line } = parts(container)
    expect(line.dataset.phase).toBe('drawn')
    expect(line.style).toMatchObject({ left: '230px', clipPath: 'inset(0 0 0 0)' })
    expect(shadow.style).toMatchObject({ left: '208px' })
    expect(motions).toEqual([])
  } finally {
    window.matchMedia = matchMedia
  }
})

/** Toggle buttons (the member filters, #466): selection by `aria-pressed`, and label 1 wraps to two lines. */
function Filters({ value }: { value: number }) {
  return <ThemeProvider theme={parchmentTheme}><div>
    {[0, 1, 2].map(index => <button key={index} data-index={index} aria-pressed={index === value} data-wrapped={index === 1 || undefined}>
      <span data-ink-label="">Filter {index}</span>
    </button>)}
    <InkTabIndicator value={String(value)} selected='[aria-pressed="true"]' />
  </div></ThemeProvider>
}

test('with a custom selector the decoration follows the pressed toggle, and a wrapped label as a whole', async () => {
  vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
    const index = Number(this.closest('[data-index]')?.getAttribute('data-index'))
    // The wrapped label's inline box spans both lines: 60px wide at its widest, y 4–40.
    if (this.hasAttribute('data-ink-label')) return this.closest('[data-wrapped]') ? rect(index * 100 + 20, 4, 60, 36) : rect(index * 100 + 30, 10, 40, 20)
    if (this.hasAttribute('aria-pressed')) return rect(index * 100, 0, 100, 48)
    return rect(0, 0, 300, 48)
  })
  const { container, rerender } = render(<Filters value={0} />)
  const { shadow, line } = parts(container)
  expect(line.dataset.phase).toBe('drawn')
  expect(line.style).toMatchObject({ left: '30px', width: '40px', top: '31px' })
  expect(motions).toEqual([])
  rerender(<Filters value={1} />)
  // Under the last line, as wide as the widest; the shadow covers both lines but stays inside the cell on every side.
  expect(line.style).toMatchObject({ left: '120px', width: '60px', top: '41px' })
  expect(shadow.style).toMatchObject({ left: '100px', width: '100px', top: '0px', height: '48px' })
  expect(motions[0].target).toBe(shadow)
  await motions[0].end()
  await motions[1].end()
  expect(line.dataset.phase).toBe('drawn')
})
