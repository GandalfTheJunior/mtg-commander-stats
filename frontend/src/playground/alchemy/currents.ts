// Shimmering currents: mica-like flakes in a viscous liquid, as in a shaken
// vial of water, glycerine and pearlescent pigment. Flakes align with the
// flow and catch the light, so their trails draw the swirls. Divergence-free
// flow comes from an analytic stream function; no dependency, one frame loop.

export interface Basin {
  canvas: HTMLCanvasElement
  tint: string
  /** Vials hold liquid below their level; the cauldron surface is an ellipse. */
  shape: 'vial' | 'cauldron'
}
export interface CurrentsState {
  /** Vial levels in percent, then nothing for the cauldron. */
  levels: number[]
  /** Per basin: 1 while a stream pours in or out, otherwise 0. */
  stir: number[]
  /** Extra agitation of the cauldron (brewing heat or a held parchment). */
  heat: number
}

interface Flake {
  x: number
  y: number
  px: number
  py: number
  phase: number
  kind: number
}
interface Live {
  basin: Basin
  ctx: CanvasRenderingContext2D
  width: number
  height: number
  scale: number
  flakes: Flake[]
  energy: number
  seed: number
  palette: string[]
}

const restEnergy = 0.16
const settle = 3.4 // seconds for a shaken vial to calm down by e
const capacity = { vial: 220, cauldron: 190 }

function mix(hex: string, target: string, amount: number) {
  const a = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const b = [1, 3, 5].map((i) => parseInt(target.slice(i, i + 2), 16))
  return `rgb(${a.map((value, i) => Math.round(value + (b[i] - value) * amount)).join(',')})`
}
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Glints from bright to faint, then pigment that contrasts with the liquid. */
function paletteOf(tint: string) {
  const light = luminance(tint) > 0.62
  return [
    '#fffaf0',
    mix(tint, '#ffffff', 0.72),
    mix(tint, '#ffffff', 0.35),
    light ? mix(tint, '#6b4a1e', 0.55) : mix(tint, '#ffffff', 0.12),
    '#fff3c4',
  ]
}

// Two drifting cell layers plus a large slow vortex: rich, never repeating.
function stream(u: number, v: number, t: number, seed: number, energy: number, aspect: number) {
  const s = seed
  const walls = Math.sin(Math.PI * u)
  const big = Math.sin(Math.PI * v * aspect * 0.5 + 0.31 * t + s) * walls
  const cells =
    Math.sin(Math.PI * (2 * u + 0.17 * Math.sin(0.23 * t + s))) *
    Math.sin(Math.PI * v * aspect * 1.3 - 0.47 * t + 2 * s) *
    walls
  const fine =
    Math.sin(Math.PI * (3 * u + 0.6 * v * aspect) + 0.9 * t + 3 * s) * Math.sin(Math.PI * v * aspect * 2.1 + 0.7 * t) * walls
  return big * (0.5 + 0.6 * energy) + cells * (0.25 + 0.9 * energy) + fine * 0.18 * energy
}

function region(live: Live, level: number) {
  if (live.basin.shape === 'cauldron') return live.height * 0
  return live.height * (1 - Math.min(100, Math.max(0, level)) / 100)
}
function inside(live: Live, x: number, y: number, top: number) {
  if (live.basin.shape === 'vial') return x > 0.5 && x < live.width - 0.5 && y > top && y < live.height
  const dx = (x - live.width / 2) / (live.width / 2)
  const dy = (y - live.height / 2) / (live.height / 2)
  return dx * dx + dy * dy < 0.94
}
function spawn(live: Live, flake: Flake, top: number) {
  for (let tries = 0; tries < 8; tries++) {
    flake.x = Math.random() * live.width
    flake.y = top + Math.random() * (live.height - top)
    if (inside(live, flake.x, flake.y, top)) break
  }
  flake.px = flake.x
  flake.py = flake.y
}

export function createCurrents(basins: Basin[], read: () => CurrentsState) {
  const lives: Live[] = []
  let frame = 0
  let last = 0
  let time = Math.random() * 100
  let running = false
  const observer = new ResizeObserver(() => measure())

  basins.forEach((basin, index) => {
    const ctx = basin.canvas.getContext('2d')
    if (!ctx) return
    const flakes = Array.from({ length: capacity[basin.shape] }, (_, i) => ({
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      phase: Math.random() * Math.PI * 2,
      // 62 % glinting mica, 28 % pigment, 10 % sparkles.
      kind: i % 10 < 6 ? 0 : i % 10 < 9 ? 1 : 2,
    }))
    lives.push({ basin, ctx, width: 0, height: 0, scale: 1, flakes, energy: restEnergy, seed: index * 1.7, palette: paletteOf(basin.tint) })
    observer.observe(basin.canvas)
  })

  function measure() {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const state = read()
    lives.forEach((live, i) => {
      const { clientWidth: width, clientHeight: height } = live.basin.canvas
      if (!width || !height) return
      if (width === live.width && height === live.height) return
      live.width = width
      live.height = height
      live.scale = dpr
      live.basin.canvas.width = Math.round(width * dpr)
      live.basin.canvas.height = Math.round(height * dpr)
      live.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const top = region(live, state.levels[i] ?? 0)
      live.flakes.forEach((flake) => spawn(live, flake, top))
    })
    if (!running) still()
  }

  function velocity(live: Live, x: number, y: number, t: number, energy: number) {
    if (live.basin.shape === 'cauldron') {
      // A whirlpool along the elliptical surface, with cells drifting through it.
      const a = live.width / 2
      const b = live.height / 2
      const spin = 0.22 + 2.4 * energy
      const u = x / live.width
      const v = y / live.height
      const h = 0.01
      const k = live.width * (0.02 + 0.06 * energy)
      const ps = (p: number, q: number) => stream(p, q, t, live.seed, energy, 1)
      const here = ps(u, v)
      return [
        -spin * (y - b) * (a / b) + (k * (ps(u, v + h) - here)) / h,
        spin * (x - a) * (b / a) - ((k * (ps(u + h, v) - here)) / h) * (b / a),
      ]
    }
    const aspect = live.height / live.width
    const u = x / live.width
    const v = y / live.height
    const h = 0.004
    // Speed in CSS px per second: calm drift at rest, lively swirls when shaken.
    const k = live.width * (1.8 + 7 * energy * energy)
    const ps = (a: number, b: number) => stream(a, b, t, live.seed, energy, aspect)
    const here = ps(u, v)
    return [((k * (ps(u, v + h) - here)) / h) * (1 / aspect) * 0.08, ((-k * (ps(u + h, v) - here)) / h) * 0.08]
  }

  function draw(live: Live, dt: number, level: number, moving: boolean) {
    const { ctx, flakes, palette, energy } = live
    const top = region(live, level)
    // Trails fade quickly when shaken, slowly into silky filaments at rest.
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = `rgba(0,0,0,${moving ? (1 - Math.exp(-dt / (1.3 - 0.95 * Math.min(1, energy)))).toFixed(3) : 1})`
    ctx.fillRect(0, 0, live.width, live.height)
    ctx.globalCompositeOperation = 'source-over'
    if (live.height - top < 1) return
    const active = live.basin.shape === 'vial' ? Math.ceil((flakes.length * (live.height - top)) / live.height) : flakes.length
    const buckets: number[][] = [[], [], [], [], []]
    for (let i = 0; i < active; i++) {
      const flake = flakes[i]
      if (!inside(live, flake.x, flake.y, top)) spawn(live, flake, top)
      flake.px = flake.x
      flake.py = flake.y
      const [vx, vy] = velocity(live, flake.x, flake.y, time, energy)
      const step = moving ? dt : 0.18
      flake.x += vx * step + (Math.random() - 0.5) * 0.12
      flake.y += vy * step + (Math.random() - 0.5) * 0.12
      // Leaving the liquid would pile flakes on the walls: reappear elsewhere.
      if (!inside(live, flake.x, flake.y, top)) spawn(live, flake, top)
      if (flake.kind === 0) {
        // A flake catches the light when it turns across the lamp's direction.
        const glint = Math.abs(Math.sin(Math.atan2(vy, vx) * 2 + flake.phase + time * 0.8)) ** 3
        buckets[glint > 0.6 ? 0 : glint > 0.22 ? 1 : 2].push(i)
      } else buckets[flake.kind === 1 ? 3 : 4].push(i)
    }
    const widths = [1, 0.8, 0.7, 1.1, 1.6]
    const alphas = [0.9, 0.55, 0.34, 0.45, 0.9]
    buckets.forEach((members, b) => {
      if (!members.length) return
      ctx.globalAlpha = alphas[b]
      ctx.strokeStyle = palette[b]
      ctx.lineWidth = widths[b]
      ctx.lineCap = 'round'
      ctx.beginPath()
      for (const i of members) {
        const flake = flakes[i]
        if (b === 4) {
          // Sparkles twinkle in place of streaks.
          const twinkle = Math.sin(time * 3.1 + flake.phase * 5)
          if (twinkle < 0.55) continue
          ctx.moveTo(flake.x - 0.01, flake.y)
          ctx.lineTo(flake.x + 0.01, flake.y)
        } else {
          const dx = flake.x - flake.px
          const dy = flake.y - flake.py
          // Without motion, give each flake a short sliver along the flow.
          const back = moving || !inside(live, flake.x - 4 * dx, flake.y - 4 * dy, top) ? 1 : 4
          ctx.moveTo(flake.x - dx * back, flake.y - dy * back)
          ctx.lineTo(flake.x + 0.01, flake.y)
        }
      }
      ctx.stroke()
    })
    ctx.globalAlpha = 1
  }

  // Flakes drift slowly: 30 Hz keeps their streaks continuous at half the cost.
  let owed = 0
  function tick(now: number) {
    frame = 0
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60
    last = now
    owed += dt
    if (owed >= 1 / 40) {
      const step = Math.min(0.07, owed)
      owed = 0
      const state = read()
      lives.forEach((live, i) => {
        const stir = Math.max(state.stir[i] ?? 0, live.basin.shape === 'cauldron' ? state.heat : 0)
        live.energy = Math.max(restEnergy, stir, restEnergy + (live.energy - restEnergy) * Math.exp(-step / settle))
      })
      time += step
      lives.forEach((live, i) => draw(live, step, state.levels[i] ?? 100, true))
    }
    if (running) frame = requestAnimationFrame(tick)
  }

  /** One motionless frame, for reduced motion or a paused loop. */
  function still() {
    const state = read()
    lives.forEach((live, i) => live.width && draw(live, 0, state.levels[i] ?? 100, false))
  }

  return {
    start() {
      if (running || !lives.length) return
      running = true
      last = 0
      frame = requestAnimationFrame(tick)
    },
    stop() {
      running = false
      cancelAnimationFrame(frame)
      frame = 0
      still()
    },
    still,
    /** New liquid colour for a basin, such as the cauldron's blended potion. */
    retint(index: number, tint: string) {
      const live = lives.find((l) => l.basin === basins[index])
      if (live) live.palette = paletteOf(tint)
    },
    dispose() {
      running = false
      cancelAnimationFrame(frame)
      observer.disconnect()
    },
  }
}
