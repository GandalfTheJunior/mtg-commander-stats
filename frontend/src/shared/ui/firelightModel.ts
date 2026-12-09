/**
 * Firelight signal of the Lounge experiment (#156, #162; approved model of PR #136), used in
 * production by the stone wall's firelight (#451) and still by the Playground's `Firelight`.
 */

// Smoothstep: eases both ends, so channels and flares never step on or off.
const smooth = (t: number) => { const p = Math.max(0, Math.min(1, t)); return p * p * (3 - 2 * p) }

export type FireSignal = { slow: number; flutter: number; flare: number }

// One bounded reflection of the room signal for both card highlights and shadow.
// Soft compression preserves flare detail without ever reaching full opacity.
export function cardLightLevel(signal: FireSignal, strong: boolean) {
  const energy = Math.tanh((signal.slow + signal.flutter + signal.flare) / .16)
  return strong ? .58 + .26 * energy : .3 + .14 * energy
}
type Flare = { start: number; amplitude: number; attack: number; decay: number }

// Fast rounded rise, soft longer release; overlapping events never step on/off.
export function flareEnvelope(age: number, attack: number, decay: number) {
  if (age < 0 || age >= attack + decay) return 0
  return age < attack ? smooth(age / attack) : 1 - smooth((age - attack) / decay)
}

// Reference-informed dynamics, not a replay of the 25s clip. Call with increasing
// visible-page elapsed milliseconds; random injection makes regression tests exact.
export function createFirelightModel(rng: () => number = Math.random) {
  const between = (min: number, max: number) => min + rng() * (max - min)
  const drift = (amplitude: number, min: number, max: number) => ({
    from: 0, to: between(-amplitude, amplitude), start: 0,
    duration: between(min, max), amplitude, min, max,
  })
  const baseline = drift(.04, 4500, 12500)
  const details = [drift(.022, 150, 500), drift(.01, 350, 900)]
  let flares: Flare[] = []
  let nextFlare = between(800, 2800)
  const value = (channel: typeof baseline, time: number) => {
    if (time - channel.start >= channel.duration) {
      channel.from = channel.to
      // May continue upward/downward or hold nearby: no forced high/low alternation.
      channel.to = between(-channel.amplitude, channel.amplitude)
      channel.start = time; channel.duration = between(channel.min, channel.max)
    }
    return channel.from + (channel.to - channel.from) * smooth((time - channel.start) / channel.duration)
  }
  return {
    sample(time: number): FireSignal {
      flares = flares.filter(f => time - f.start < f.attack + f.decay)
      if (time >= nextFlare) {
        const rounded = rng() < .2
        if (flares.length < 3) flares.push({ start: time, amplitude: between(.06, .16),
          attack: between(150, 350), decay: rounded ? between(350, 650) : between(550, 1200) })
        // Occasional clusters and longer quiet gaps; no repeating event schedule.
        nextFlare = time + (rng() < .22 ? between(650, 1500) : between(2800, 7500))
      }
      return { slow: value(baseline, time), flutter: details.reduce((sum, c) => sum + value(c, time), 0),
        flare: flares.reduce((sum, f) => sum + f.amplitude * flareEnvelope(time - f.start, f.attack, f.decay), 0) }
    },
  }
}

export function reflectedLevels(signal: FireSignal, strong: boolean) {
  const shared = signal.slow + signal.flutter + signal.flare
  const diffuse = signal.slow + signal.flutter * .6 + signal.flare * .9
  // Preserve positive base glow; soft compression retains peak detail. Strong A
  // stays below .465 * the existing 2.1 CSS gain = .9765, avoiding opacity clipping.
  return strong
    ? { a: .34 + .125 * Math.tanh(shared / .12), b: .28 + .09 * Math.tanh(diffuse / .13) }
    : { a: .4 + .09 * Math.tanh(shared / .12), b: .3 + .065 * Math.tanh(diffuse / .13) }
}

/** Strength of the flames' fast shimmer, in signal units. */
const SHIMMER = .02

/**
 * The flames' fast shimmer on the stone wall (#451): two independent channels that drift to a
 * new random level every 60–180ms, smoothly interpolated, so the two glows flicker slightly
 * against each other on top of the slower firelight signal. Same contract as the model: call
 * with increasing visible-page elapsed milliseconds; random injection makes tests exact.
 */
export function createShimmer(rng: () => number = Math.random) {
  const channels = [0, 1].map(() => ({ from: 0, to: 0, start: 0, duration: 0 }))
  return {
    sample(time: number): readonly [number, number] {
      const [first, second] = channels.map(channel => {
        if (time - channel.start >= channel.duration) {
          channel.from = channel.to
          channel.to = (rng() * 2 - 1) * SHIMMER
          channel.start = time; channel.duration = 60 + rng() * 120
        }
        return channel.from + (channel.to - channel.from) * smooth((time - channel.start) / channel.duration)
      })
      return [first, second]
    },
  }
}

/** The quiet ("Dezent") card light spans .16–.44; its square drives the stone edges. */
export const STONE_FIRE_RANGE = { low: .16 * .16, high: .44 * .44 } as const

/**
 * The quiet firelight on the stone wall (#451): `edge` blends the dim (0) into the bright (1)
 * drawing of the edge highlights and cast edge shadows, `a` and `b` are the opacities of the two
 * warm glows. The first shimmer channel moves the edges and the first glow, the second one the
 * other glow. A zero signal without shimmer gives the resting light of the experiment.
 */
export function stoneWallLight(signal: FireSignal, shimmer: readonly [number, number] = [0, 0]) {
  const near = { ...signal, flutter: signal.flutter + shimmer[0] }
  const card = cardLightLevel(near, false)
  const { low, high } = STONE_FIRE_RANGE
  const edge = Math.min(1, Math.max(0, (card * card - low) / (high - low)))
  return { edge, a: reflectedLevels(near, false).a, b: reflectedLevels({ ...signal, flutter: signal.flutter + shimmer[1] }, false).b }
}
