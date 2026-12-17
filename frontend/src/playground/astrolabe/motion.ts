import { startLandingClock } from '../landingClock'

export const defaults = { rotation: 220, travel: 180, pause: 40, recoil: 100 }
export type Timing = typeof defaults
const hidden = 54,
  rim = 139
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
function ease(t: number, a: number, b: number) {
  const u = clamp((t - a) / (b - a))
  return u * u * (3 - 2 * u)
}

function resting(size: number) {
  return {
    gear: (size - 4) * 30,
    seats: Array.from({ length: 6 }, (_, i) => ({
      angle: (i * 360) / size,
      radius: i < size ? rim : hidden,
      glow: 0,
    })),
  }
}
type Pose = ReturnType<typeof resting>

// Plan from the actual pose, including a seat that was partway out when interrupted.
function plan(origin: Pose, target: number, timing: Timing) {
  const { rotation, travel, pause, recoil } = timing
  const visible = origin.seats.filter((s) => s.radius > hidden).length
  const start = target >= visible && origin.seats[visible - 1].radius < 134 ? visible - 1 : visible
  const direction = Math.sign(target - start)
  const steps = Math.abs(target - start)
  const beat = rotation + travel + pause
  const duration = steps ? steps * beat : rotation
  const strength = recoil / 100
  const catchAt = rotation + travel * 0.82

  function at(ms: number): Pose {
    if (ms >= duration) return resting(target)
    const step = Math.floor(ms / beat)
    const previous = start + step * direction
    const next = previous + direction
    const from = step === 0 ? origin : resting(previous)
    const local = ms - step * beat
    const u = clamp(local / rotation)
    const t = clamp((local - rotation) / travel)
    // Let the teeth take up slack, drive and settle before the radial stroke.
    const drive = 0.18 * ease(u, 0, 0.19) + 0.57 * ease(u, 0.16, 0.59) + 0.25 * ease(u, 0.59, 0.855)
    const settle = strength * (ease(u, 0.73, 0.855) - ease(u, 0.855, 0.94))
    const wind = u === 1 ? 0 : direction * (6 * Math.sin(drive * Math.PI) + 1.4 * settle)
    const kick = strength * (ease(t, 0.6, 0.82) - ease(t, 0.82, 0.93) - 0.32 * (ease(t, 0.88, 0.95) - ease(t, 0.95, 1)))
    const stroke = 0.28 * ease(t, 0.04, 0.28) + 0.72 * ease(t, 0.34, 0.82)
    const tooth = ((direction * 360) / 84) * 2
    const gear =
      mix(from.gear, (next - 4) * 30 - tooth, drive) + direction * 1.6 * settle + tooth * (stroke + 0.12 * kick)
    const seats = from.seats.map((seat, i) => {
      const leaving = direction < 0 && i === next
      const joining = direction > 0 && i === previous
      // Park the outgoing carriage halfway between the last remaining seat and twelve.
      const to = leaving ? 360 - 180 / next : (i * 360) / next
      const angle = seat.radius === hidden ? to : mix(seat.angle, to, drive) + wind
      let radius = i < next ? mix(seat.radius, rim, drive) : hidden
      let glow = 0
      if (joining || leaving) {
        const release = ease(t, 0, 0.13) - ease(t, 0.13, 0.28)
        radius = leaving ? mix(seat.radius, hidden, stroke) + 3 * release : mix(seat.radius, rim, stroke) + 3.6 * kick
        glow = leaving ? release : ease(t, 0.59, 0.82) - ease(t, 0.82, 1)
      }
      return { angle, radius, glow }
    })
    return { gear, seats }
  }
  return { at, duration, beat, catchAt, steps, start, direction }
}

// A single clock owns transforms and feedback. React owns the requested data only.
export function createDial(root: HTMLElement, size: number, onCatch: () => void) {
  const arms = Array.from(root.querySelectorAll<HTMLElement>('.car'), (car) => ({
    car,
    slider: car.querySelector<HTMLElement>('.carriage')!,
    seat: car.querySelector('button')!,
  }))
  const gears = Array.from(root.querySelectorAll<SVGGElement>('[data-ratio]'))
  const detent = root.querySelector<HTMLElement>('.detent')!
  let current = resting(size)
  let cancel: (() => void) | undefined
  let retarget: ((target: number) => boolean) | undefined
  function paint(pose: Pose, initial = false) {
    pose.seats.forEach(({ angle, radius, glow }, i) => {
      const { car, slider, seat } = arms[i]
      const last = current.seats[i]
      if (initial || last.radius !== radius) {
        car.style.visibility = radius <= hidden ? 'hidden' : 'visible'
        slider.style.transform = 'translateY(' + -radius / 3.6 + '%)'
      }
      if (initial || last.angle !== angle) {
        car.style.transform = 'rotate(' + angle + 'deg)'
        seat.style.transform = 'rotate(' + -angle + 'deg)'
      }
      if (last.glow !== glow) seat.style.setProperty('--lock', String(glow))
      const disabled = i >= size || radius < 134
      if (seat.disabled !== disabled) seat.disabled = disabled
    })
    if (initial || current.gear !== pose.gear) {
      // Each 30° indexing step moves the pointer by the width of one number.
      detent.style.transform = 'translateX(' + (pose.gear / 30 + 2) * 100 + '%)'
      for (const gear of gears) {
        gear.style.transform = 'rotate(' + pose.gear * Number(gear.dataset.ratio) + 'deg)'
      }
    }
    current = pose
  }
  function finish() {
    cancel?.()
    retarget = undefined
    root.classList.remove('moving')
    paint(resting(size))
  }
  paint(current, true)
  return {
    finish,
    go(target: number, timing: Timing, instant: boolean) {
      size = target
      if (instant) return finish()
      paint(current)
      if (retarget?.(target)) return
      cancel?.()
      const origin = current
      let motion = plan(origin, target, timing)
      let stepStart = motion.start
      // Keep the clock and catch count if this step is still on the way to the new target.
      // Restarting from the partial pose would rotate the gears twice and can miss a click.
      retarget = (next) => {
        if (!motion.direction || Math.sign(next - stepStart) !== motion.direction) return false
        motion = plan(origin, next, timing)
        return true
      }
      let catches = 0
      root.classList.add('moving')
      cancel = startLandingClock((ms) => {
        stepStart = motion.start + Math.floor(ms / motion.beat) * motion.direction
        paint(motion.at(ms))
        if (catches < motion.steps && ms >= catches * motion.beat + motion.catchAt) {
          catches++
          onCatch()
        }
        if (ms < motion.duration) return true
        retarget = undefined
        root.classList.remove('moving')
        return false
      })
    },
  }
}
