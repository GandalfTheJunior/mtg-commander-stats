import { afterEach, expect, test, vi } from 'vitest'
import { createCurrents, type CurrentsState } from './currents'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// Records every point a flake streak is drawn through.
function canvas(width: number, height: number) {
  const points: [number, number][] = []
  const ctx = {
    setTransform() {},
    fillRect() {},
    beginPath() {},
    stroke() {},
    moveTo: (x: number, y: number) => points.push([x, y]),
    lineTo: (x: number, y: number) => points.push([x, y]),
  }
  const element = document.createElement('canvas')
  Object.defineProperties(element, { clientWidth: { value: width }, clientHeight: { value: height } })
  vi.spyOn(element, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
  return { element, points }
}

function setup(state: CurrentsState) {
  let measure = () => {}
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        measure = callback
      }
      observe() {}
      disconnect() {}
    },
  )
  const frames = new Map<number, FrameRequestCallback>()
  let id = 0
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => (frames.set(++id, fn), id))
  vi.stubGlobal('cancelAnimationFrame', (key: number) => frames.delete(key))
  const vial = canvas(30, 100)
  const cauldron = canvas(140, 24)
  const currents = createCurrents(
    [
      { canvas: vial.element, tint: '#8DBBFF', shape: 'vial' },
      { canvas: cauldron.element, tint: '#c49ab0', shape: 'cauldron' },
    ],
    () => state,
  )
  measure()
  let now = 0
  const run = (ms: number) => {
    for (const end = now + ms; now < end; ) {
      now += 16
      const pending = [...frames.values()]
      frames.clear()
      pending.forEach((fn) => fn(now))
    }
  }
  return { currents, vial, cauldron, frames, run }
}

test('flakes stay inside the liquid, below its level, while it swirls', () => {
  const state = { levels: [40, 100], stir: [1, 0], heat: 1 }
  const { currents, vial, cauldron, frames, run } = setup(state)
  currents.start()
  run(1500)
  state.stir = [0, 0]
  state.heat = 0
  run(1500)
  expect(vial.points.length).toBeGreaterThan(1000)
  for (const [x, y] of vial.points) {
    expect(x).toBeGreaterThanOrEqual(0)
    expect(x).toBeLessThanOrEqual(30)
    // Streaks may start a step behind a flake, never above the surface.
    expect(y).toBeGreaterThanOrEqual(60 - 2)
    expect(y).toBeLessThanOrEqual(100 + 2)
  }
  for (const [x, y] of cauldron.points) expect(((x - 70) / 70) ** 2 + ((y - 12) / 12) ** 2).toBeLessThan(1.2)
  currents.stop()
  expect(frames.size).toBe(0)
})

test('an empty vial draws nothing, and a stopped loop paints one still frame', () => {
  const { currents, vial, frames } = setup({ levels: [0, 100], stir: [0, 0], heat: 0 })
  const before = vial.points.length
  currents.still()
  expect(vial.points.length).toBe(before)
  expect(frames.size).toBe(0)
  currents.dispose()
})
