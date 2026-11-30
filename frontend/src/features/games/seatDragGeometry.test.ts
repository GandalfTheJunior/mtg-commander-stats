import { afterEach, expect, test, vi } from 'vitest'
import { edgeVelocity, insert, insertionIndex, previewOffsets, startEdgeScroll, startLandingClock, withinDropZone, type Slot } from './seatDragGeometry'

// Cases mirror the playground's verified thresholds (#160, #164); slots replace heights + gap.
const slots = (heights: number[], gap = 12): Slot[] => {
  let top = 0
  return heights.map(size => { const slot = { start: top, size }; top += size + gap; return slot })
}
const index = (heights: number[], origin: number, previous: number, y: number, gap?: number) => insertionIndex(slots(heights, gap), origin, previous, y)

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

test('an upward 120px target needs exactly 6px (5 %) penetration, independent of the held height', () => {
  for (const held of [80, 300]) {
    expect(index([120, held], 1, 1, 120)).toBe(1)
    expect(index([120, held], 1, 1, 114.01)).toBe(1)
    expect(index([120, held], 1, 1, 114)).toBe(0)
  }
})

test('a downward 120px target needs exactly 6px penetration; retreat needs more than 6px', () => {
  for (const held of [80, 300]) {
    const threshold = held + 19 + 6
    for (const [offset, expected] of [[-.01, 0], [0, 1], [.01, 1]]) expect(index([held, 120], 0, 0, threshold + offset, 19)).toBe(expected)
    let current = 0
    for (const y of [threshold, threshold - 1, threshold + 1, threshold - 6]) {
      current = index([held, 120], 0, current, y, 19)
      expect(current).toBe(1)
    }
    expect(index([held, 120], 0, current, threshold - 6.01, 19)).toBe(0)
  }
})

test('hysteresis holds jitter, unequal targets keep their original thresholds across multi-slot jumps', () => {
  let current = 1
  for (const y of [114, 115, 113, 119, 114, 120]) {
    current = index([120, 300], 1, current, y)
    expect(current).toBe(0)
  }
  expect(index([120, 300], 1, current, 120.01)).toBe(1)
  const heights = [120, 220, 100, 170]
  current = 1
  for (const [y, expected] of [[368.99, 1], [369, 2], [484.5, 3], [479, 3], [478.49, 2], [363, 2], [362.99, 1],
    [114, 0], [120, 0], [120.01, 1], [600, 3], [100, 0], [600, 3]]) {
    current = index(heights, 1, current, y)
    expect(current).toBe(expected)
  }
})

test('mirroring the axis gives symmetric results', () => {
  const heights = [120, 220, 100, 170]
  const total = heights.reduce((a, b) => a + b, 0) + 3 * 19
  for (let origin = 0; origin < 4; origin++) {
    let current = origin, mirrored = 3 - origin
    for (const y of [100, 114, 115, 400, 600, 590, 470, 200, 100, 0, total]) {
      current = index(heights, origin, current, y, 19)
      mirrored = index([...heights].reverse(), 3 - origin, mirrored, total - y, 19)
      expect(current).toBe(3 - mirrored)
    }
  }
})

test('unequal gaps use each measured target edge', () => {
  const measured = [{ start: 0, size: 100 }, { start: 130, size: 60 }, { start: 200, size: 200 }]
  // Downward into the last card: its top (200) plus 5 % of 200.
  expect(insertionIndex(measured, 0, 0, 209.99)).toBe(1)
  expect(insertionIndex(measured, 0, 0, 210)).toBe(2)
  // Upward into the first card: its bottom (100) minus 5 % of 100.
  expect(insertionIndex(measured, 2, 2, 95)).toBe(0)
})

test('insert moves one item and clamps the index', () => {
  expect(insert([1, 2, 3, 4], 4, 0)).toEqual([4, 1, 2, 3])
  expect(insert([1, 2, 3, 4], 1, 9)).toEqual([2, 3, 4, 1])
  expect(insert([1, 2, 3], 2, 1)).toEqual([1, 2, 3])
})

test('preview offsets stack measured sizes in the new order and keep the original gaps', () => {
  const measured = [{ start: 0, size: 100 }, { start: 116, size: 40 }, { start: 172, size: 200 }]
  const offsets = previewOffsets(measured, ['a', 'b', 'c'], ['c', 'a', 'b'])
  expect(Object.fromEntries(offsets)).toEqual({ c: -172, a: 216, b: 216 })
  expect(Object.fromEntries(previewOffsets(measured, ['a', 'b', 'c'], ['a', 'b', 'c']))).toEqual({ a: 0, b: 0, c: 0 })
  expect(previewOffsets([], ['a'], ['a']).size).toBe(0)
})

test('edge speed ramps up progressively within 80px, is bounded at 480px/s and zero in the middle', () => {
  expect(edgeVelocity(400, 0, 800)).toBe(0)
  expect(edgeVelocity(770, 0, 800)).toBeGreaterThan(edgeVelocity(740, 0, 800))
  expect(edgeVelocity(721, 0, 800)).toBeGreaterThan(0)
  expect(edgeVelocity(719, 0, 800)).toBe(0)
  expect(edgeVelocity(900, 0, 800)).toBe(480)
  expect(edgeVelocity(-100, 0, 800)).toBe(-480)
  // The visual viewport offset moves the band with a pinch-zoomed or toolbar-shifted viewport.
  expect(edgeVelocity(130, 100, 400)).toBeLessThan(0)
})

test('the edge loop scrolls within its limits, remeasures, and stopping retires the frame', () => {
  let next: FrameRequestCallback = () => {}
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => { next = cb; return 123 })
  const cancel = vi.spyOn(window, 'cancelAnimationFrame')
  const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
  const measure = vi.fn()
  const stop = startEdgeScroll(() => ({ y: window.innerHeight, downLimit: 3 }), measure)
  next(10); next(26)
  expect(scroll).toHaveBeenCalledWith({ top: 3, behavior: 'instant' })
  expect(measure).toHaveBeenCalledOnce()
  stop()
  expect(cancel).toHaveBeenCalledWith(123)
})

test('no pointer target means no edge scroll', () => {
  let next: FrameRequestCallback = () => {}
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => { next = cb; return 1 })
  const scroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
  startEdgeScroll(() => null, vi.fn())()
  next(10); next(26)
  expect(scroll).not.toHaveBeenCalled()
})

test('a long frame cannot skip the landing; completion stops scheduling', () => {
  let id = 0
  const pending = new Map<number, FrameRequestCallback>()
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { pending.set(++id, callback); return id })
  vi.stubGlobal('cancelAnimationFrame', (frame: number) => pending.delete(frame))
  const paint = (time: number) => { const callbacks = [...pending.values()]; pending.clear(); callbacks.forEach(callback => callback(time)) }
  const seen: number[] = []
  startLandingClock(elapsed => { seen.push(elapsed); return elapsed < 80 })
  paint(1000); paint(1016); paint(1216); paint(1232); paint(1248)
  expect(seen).toEqual([0, 16, 48, 64, 80])
  expect(pending.size).toBe(0)
  const update = vi.fn(() => true)
  const stop = startLandingClock(update)
  paint(2000); stop(); paint(2200)
  expect(update).toHaveBeenCalledOnce()
})

test('the drop zone tolerates fractional edge-scroll rounding but rejects outside drops', () => {
  const bounds = { left: 16, right: 374, top: 20.4375, bottom: 794.3125 }
  expect(withinDropZone(51, 20, bounds)).toBe(true)
  expect(withinDropZone(51, 795, bounds)).toBe(true)
  expect(withinDropZone(51, 18, bounds)).toBe(false)
  expect(withinDropZone(380, 200, bounds)).toBe(false)
})
