import { expect, test } from 'vitest'
import { createHearthLight, EDGE_REGIONS, RESTING_HEARTH, type HearthLight } from './hearthLight'

function seeded(seed: number) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
}
const FRAME = 1000 / 30
function record(seed: number, seconds = 120) {
  const hearth = createHearthLight(seeded(seed))
  return Array.from({ length: Math.round(seconds * 1000 / FRAME) }, (_, i) => hearth.sample(i * FRAME))
}
const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length
const spread = (values: number[]) => { const m = mean(values); return Math.sqrt(mean(values.map(v => (v - m) ** 2))) / m }
// Flares as in the reference analysis: peaks of the lightly smoothed light among its brightest 15%
// that stand out by at least `prominence` (relative to the mean) within 1.5s on both sides.
function flares(values: number[], prominence: number) {
  const m = mean(values)
  const rel = values.map((_, i) => mean(values.slice(Math.max(0, i - 1), i + 2)) / m)
  const high = [...rel].sort((a, b) => a - b)[Math.floor(rel.length * .85)]
  let count = 0
  for (let i = 1; i < rel.length - 1; i++) {
    if (rel[i] < high || rel[i] < rel[i - 1] || rel[i] < rel[i + 1]) continue
    const before = Math.min(...rel.slice(Math.max(0, i - 45), i + 1)), after = Math.min(...rel.slice(i, i + 46))
    if (rel[i] - Math.max(before, after) > prominence) { count++; i += 5 }
  }
  return count
}
// Share of the movement faster than 2 Hz: what remains after a 0.5s moving average.
function fastShare(values: number[]) {
  const smooth = values.map((_, i) => mean(values.slice(Math.max(0, i - 7), i + 8)))
  const fast = values.map((v, i) => v - smooth[i]), m = mean(values)
  return mean(fast.map(v => v * v)) / mean(values.map(v => (v - m) ** 2))
}

test('a steady fire rests at the resting light (#451)', () => {
  expect(RESTING_HEARTH).toEqual({ edges: Array(EDGE_REGIONS).fill(.42), glow: .42, ember: .34 })
})

test('the sampled light is deterministic with a seed and stays within opacity bounds (#451)', () => {
  const a = record(7, 30), b = record(7, 30)
  expect(a).toEqual(b)
  for (const light of a) {
    for (const level of [...light.edges, light.glow, light.ember]) {
      expect(level).toBeGreaterThanOrEqual(0)
      expect(level).toBeLessThanOrEqual(1)
    }
  }
})

test('the room light follows the reference fire: about ±20% with about seven flares per 10s (#451)', () => {
  const glow = record(451).map(light => light.glow)
  expect(spread(glow)).toBeGreaterThan(.14)
  expect(spread(glow)).toBeLessThan(.26)
  expect(Math.max(...glow) / Math.min(...glow)).toBeGreaterThan(2)
  const perTenSeconds = flares(glow, .08) / 12
  expect(perTenSeconds).toBeGreaterThan(4)
  expect(perTenSeconds).toBeLessThan(10)
  // Mostly swells, with some faster flicker on top.
  expect(fastShare(glow)).toBeGreaterThan(.05)
  expect(fastShare(glow)).toBeLessThan(.4)
})

test('the edges flicker faster, with more flares, and the regions move out of step (#451)', () => {
  const lights = record(9)
  const [left, right] = [0, 1].map(r => lights.map(light => light.edges[r]))
  const glow = lights.map(light => light.glow)
  expect(fastShare(left)).toBeGreaterThan(fastShare(glow))
  expect(flares(left, .08)).toBeGreaterThan(flares(glow, .08))
  expect(flares(left, .08) / 12).toBeLessThan(16)
  const fast = (values: number[]) => values.map((v, i) => v - mean(values.slice(Math.max(0, i - 7), i + 8)))
  const [fl, fr] = [fast(left), fast(right)]
  const correlation = mean(fl.map((v, i) => v * fr[i])) / Math.sqrt(mean(fl.map(v => v * v)) * mean(fr.map(v => v * v)))
  expect(correlation).toBeLessThan(.5)
})

test('flares rise and fall smoothly: no frame jumps like a strobe (#451)', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const lights = record(seed)
    const steps = (pick: (light: HearthLight) => number) => lights.slice(1).map((light, i) => Math.abs(pick(light) - pick(lights[i])))
    const glow = steps(light => light.glow), edges = steps(light => light.edges[0])
    expect(Math.max(...glow)).toBeLessThan(.2)
    // The fastest edge flares rise within about two frames, as in the reference; never on or off at once.
    expect(Math.max(...edges)).toBeLessThan(.5)
    expect(edges.filter(step => step > .3).length / edges.length).toBeLessThan(.01)
  }
})
