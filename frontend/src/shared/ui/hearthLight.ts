/**
 * Firelight of the off-screen fireplace that lights the stone wall (#451).
 *
 * The dynamics follow the PO's reference recordings (2026-12-10), measured on a linear-light
 * scale:
 * - the fire's total light drives the room: about ±20% around its mean with peaks up to about
 *   three times the dimmest moments, swells of 0.5–2 Hz, some flicker at 2–5 Hz and about
 *   seven flares per 10 seconds that rise and fall in about 0.2 seconds;
 * - light glancing off surfaces (here the stone edges) flickers faster, mostly at 2–5 Hz with
 *   flares of about 0.1 seconds, and neighbouring regions move largely out of step.
 *
 * Call `sample` with increasing elapsed milliseconds; an injected random source makes tests
 * exact. Every channel eases between random levels, so nothing steps on or off.
 */

// Smoothstep: eases both ends of every move.
const smooth = (t: number) => { const p = Math.max(0, Math.min(1, t)); return p * p * (3 - 2 * p) }

/** Number of wall regions whose edges flicker out of step. */
export const EDGE_REGIONS = 2

export type HearthLight = {
  /** Blend of each region's edges from dim (0) to bright (1) edge light. */
  edges: number[]
  /** Opacities of the warm glow at the lower right and of the ember glow at the bottom. */
  glow: number
  ember: number
  /** Small drift of the glows, in percent of the window, as the flames move. */
  shiftX: number
  shiftY: number
}

/** The light of a steady fire: no flare, no flicker. Used at rest and under reduced motion. */
export const RESTING_HEARTH: HearthLight = { edges: Array(EDGE_REGIONS).fill(.42), glow: .42, ember: .34, shiftX: 0, shiftY: 0 }

type Drift = { from: number; to: number; start: number; duration: number; amplitude: number; min: number; max: number }
type Flare = { start: number; amplitude: number; attack: number; decay: number }

function flareLevel(flares: Flare[], time: number) {
  let sum = 0
  for (const { start, amplitude, attack, decay } of flares) {
    const age = time - start
    if (age < 0 || age >= attack + decay) continue
    sum += amplitude * (age < attack ? smooth(age / attack) : 1 - smooth((age - attack) / decay))
  }
  return sum
}

export function createHearthLight(rng: () => number = Math.random) {
  const between = (min: number, max: number) => min + rng() * (max - min)
  const drift = (amplitude: number, min: number, max: number): Drift =>
    ({ from: 0, to: between(-amplitude, amplitude), start: 0, duration: between(min, max), amplitude, min, max })
  const value = (channel: Drift, time: number) => {
    if (time - channel.start >= channel.duration) {
      channel.from = channel.to
      channel.to = between(-channel.amplitude, channel.amplitude)
      channel.start = time; channel.duration = between(channel.min, channel.max)
    }
    return channel.from + (channel.to - channel.from) * smooth((time - channel.start) / channel.duration)
  }
  // A flare source fires at irregular intervals, sometimes in quick clusters.
  const flareSource = (gap: [number, number], cluster: [number, number], strength: [number, number], attack: [number, number], decay: [number, number]) => {
    let flares: Flare[] = []
    let next = between(...gap) * rng()
    return (time: number) => {
      flares = flares.filter(f => time - f.start < f.attack + f.decay)
      if (time >= next) {
        // Mostly small flares, now and then a big one.
        const size = rng()
        flares.push({ start: time, amplitude: strength[0] + (strength[1] - strength[0]) * size * size,
          attack: between(...attack), decay: between(...decay) })
        next = time + (rng() < .25 ? between(...cluster) : between(...gap))
      }
      return flareLevel(flares, time)
    }
  }

  // The fire's total light.
  const slow = drift(.07, 4000, 11000)
  const swells = [drift(.19, 450, 1300), drift(.1, 700, 2000)]
  const flicker = drift(.11, 70, 220)
  const fireFlares = flareSource([900, 2400], [250, 600], [.2, .9], [150, 320], [150, 380])
  // Each edge region: faster flicker and short flares of its own.
  const edgeFlicker = Array.from({ length: EDGE_REGIONS }, () => drift(.24, 50, 150))
  const edgeFlares = Array.from({ length: EDGE_REGIONS }, () => flareSource([700, 2000], [150, 400], [.15, .5], [40, 120], [60, 190]))
  // Each glow wavers on its own a little, and both drift as the flames move.
  const glowFlicker = [drift(.07, 70, 220), drift(.07, 70, 220)]
  const shift = [drift(1.5, 250, 900), drift(1, 250, 900)]

  return {
    sample(time: number): HearthLight {
      const fire = Math.max(.35, 1 + value(slow, time) + value(swells[0], time) + value(swells[1], time)
        + value(flicker, time) + fireFlares(time))
      const edges = edgeFlicker.map((channel, r) =>
        Math.min(1, Math.max(0, RESTING_HEARTH.edges[r] + .35 * (fire - 1) + value(channel, time) + edgeFlares[r](time))))
      return {
        edges,
        glow: Math.min(1, RESTING_HEARTH.glow * fire * (1 + value(glowFlicker[0], time))),
        ember: Math.min(1, RESTING_HEARTH.ember * fire * (1 + value(glowFlicker[1], time))),
        shiftX: value(shift[0], time),
        shiftY: value(shift[1], time),
      }
    },
  }
}
