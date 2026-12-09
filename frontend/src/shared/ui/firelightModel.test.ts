import { expect, test } from 'vitest'
import { cardLightLevel, createFirelightModel, createShimmer, flareEnvelope, reflectedLevels, stoneWallLight } from './firelightModel'

test('card illumination shares flare direction with the room, has distinct modes and peak headroom', () => {
  const model = createFirelightModel(seeded(156))
  let previous = cardLightLevel(model.sample(0), true)
  const samples: number[] = []
  for (let t = 33; t < 120000; t += 33) {
    const signal = model.sample(t)
    const quiet = cardLightLevel(signal, false), strong = cardLightLevel(signal, true)
    expect(quiet).toBeGreaterThan(.15)
    expect(strong).toBeGreaterThan(quiet)
    expect(strong).toBeLessThan(.84)
    expect(Math.abs(strong - previous)).toBeLessThan(.07)
    previous = strong; samples.push(strong)
    const flare = { ...signal, flare: signal.flare + .04 }
    expect(cardLightLevel(flare, true)).toBeGreaterThan(strong)
    expect(reflectedLevels(flare, true).a).toBeGreaterThan(reflectedLevels(signal, true).a)
  }
  expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(.2)
})

function seeded(seed: number) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
}

test('a reference-shaped flare rises quickly and releases gently without edge jumps', () => {
  expect(flareEnvelope(-1, 300, 900)).toBe(0)
  expect(flareEnvelope(0, 300, 900)).toBe(0)
  expect(flareEnvelope(300, 300, 900)).toBe(1)
  expect(flareEnvelope(1200, 300, 900)).toBe(0)
  expect(flareEnvelope(150, 300, 900)).toBeCloseTo(.5)
  expect(flareEnvelope(750, 300, 900)).toBeCloseTo(.5)
  expect(flareEnvelope(299, 300, 900)).toBeCloseTo(flareEnvelope(301, 300, 900), 4)
})
test('reference-informed timing is deterministic with a seed and has irregular event gaps', () => {
  const a = createFirelightModel(seeded(77)), b = createFirelightModel(seeded(77))
  const starts: number[] = []; let previous = 0
  for (let t = 0; t < 120000; t += 33) {
    const sample = a.sample(t)
    expect(sample).toEqual(b.sample(t))
    if (!previous && sample.flare > 0) starts.push(t)
    previous = sample.flare
  }
  expect(starts.length).toBeGreaterThan(10)
  const gaps = starts.slice(1).map((t, i) => t - starts[i])
  expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(1500)
})
test('base glow persists and both modes retain headroom and bounded frame changes', () => {
  const model = createFirelightModel(seeded(42))
  let previous = reflectedLevels(model.sample(0), true).a * 2.1, largestStep = 0
  const quiet: number[] = [], strong: number[] = []
  for (let t = 33; t < 120000; t += 33) {
    const sample = model.sample(t), q = reflectedLevels(sample, false), s = reflectedLevels(sample, true)
    quiet.push(q.a); strong.push(s.a * 2.1)
    expect(q.a).toBeGreaterThan(.3)
    expect(s.a * 2.1).toBeLessThan(.977)
    expect(s.b * 2.1).toBeGreaterThan(0)
    expect(s.b * 2.1).toBeLessThan(1)
    largestStep = Math.max(largestStep, Math.abs(s.a * 2.1 - previous)); previous = s.a * 2.1
  }
  expect(Math.max(...strong) - Math.min(...strong)).toBeGreaterThan(.2)
  expect(Math.max(...strong) - Math.min(...strong)).toBeGreaterThan(Math.max(...quiet) - Math.min(...quiet))
  expect(largestStep).toBeLessThan(.08)
})
test('slow baseline can remain on the same side instead of alternating compulsory highs/lows', () => {
  const model = createFirelightModel(() => .8)
  for (let t = 0; t <= 40000; t += 33) expect(model.sample(t).slow).toBeGreaterThanOrEqual(0)
})

test('the stone wall rests at the experiment\'s resting light without fire (#451)', () => {
  const rest = stoneWallLight({ slow: 0, flutter: 0, flare: 0 })
  // Edge energy .3² = .09 between the dim .16² and the bright .44² drawing.
  expect(rest.edge).toBeCloseTo((.09 - .0256) / (.1936 - .0256), 6)
  expect(rest).toMatchObject({ a: .4, b: .3 })
})

test('the wall light flickers within bounds that keep the measured contrast (#451)', () => {
  const model = createFirelightModel(seeded(451)), shimmer = createShimmer(seeded(9))
  const edges: number[] = [], glows: number[] = [], embers: number[] = []
  for (let t = 0; t < 120000; t += 1000 / 30) {
    const { edge, a, b } = stoneWallLight(model.sample(t), shimmer.sample(t))
    edges.push(edge); glows.push(a); embers.push(b)
  }
  expect(Math.min(...edges)).toBeGreaterThanOrEqual(0)
  expect(Math.max(...edges)).toBeLessThanOrEqual(1)
  // Flares brighten the edges markedly; the glows stay below the peak used for the contrast table.
  expect(Math.max(...edges) - Math.min(...edges)).toBeGreaterThan(.4)
  expect(Math.max(...glows)).toBeLessThanOrEqual(.49)
  expect(Math.max(...embers)).toBeLessThanOrEqual(.365)
  expect(Math.min(...glows)).toBeGreaterThan(.31)
})

test('the shimmer is fast, bounded, smooth and independent per glow (#451)', () => {
  const a = createShimmer(seeded(3)), b = createShimmer(seeded(3))
  let previous = a.sample(0), direction = 0, reversals = 0, apart = 0
  b.sample(0)
  for (let t = 1000 / 30; t < 20000; t += 1000 / 30) {
    const sample = a.sample(t)
    expect(sample).toEqual(b.sample(t))
    for (const channel of sample) expect(Math.abs(channel)).toBeLessThanOrEqual(.02)
    expect(Math.abs(sample[0] - previous[0])).toBeLessThan(.02)
    const now = Math.sign(sample[0] - previous[0])
    if (now && direction && now !== direction) reversals++
    if (now) direction = now
    if (Math.abs(sample[0] - sample[1]) > .005) apart++
    previous = sample
  }
  // A new level every 60–180ms (about 160 in 20s), many of them turning back: a shimmer, not a drift.
  expect(reversals).toBeGreaterThan(50)
  expect(apart).toBeGreaterThan(200)
})
