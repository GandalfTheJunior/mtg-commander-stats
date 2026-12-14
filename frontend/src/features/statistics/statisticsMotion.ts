import { createContext, useContext, useLayoutEffect, useRef } from 'react'
import { startBoundedFrameClock } from '../../shared/motion/boundedFrameClock'
import { formatRate } from './statisticsData'

/** Shared with the Playground experiment (#173): counters, fills and row movement end together. */
export const motionDuration = 605
const rowEasing = 'cubic-bezier(0.22, 1, 0.36, 1)'
const easeOut = (progress: number) => 1 - (1 - progress) ** 3

/**
 * Marks a row as moving (`data-moving`) for the length of its move. Rows that share one bronze
 * plate (the Mana list, #446) are transparent at rest; while marked they paint an opaque copy of
 * the plate, so crossing rows occlude each other instead of overlapping their text. The CSS
 * variables place that copy: the row's padding box within the plate's, and the plate's size.
 * Measure before the move starts, so the row is at its final place.
 */
function markMoving(row: HTMLElement) {
  const plate = row.parentElement?.closest<HTMLElement>('[data-bronze-plate]')
  if (plate) {
    const outer = plate.getBoundingClientRect()
    const inner = row.getBoundingClientRect()
    row.style.setProperty('--plate-x', `${inner.left + row.clientLeft - outer.left - plate.clientLeft}px`)
    row.style.setProperty('--plate-y', `${inner.top + row.clientTop - outer.top - plate.clientTop}px`)
    row.style.setProperty('--plate-w', `${plate.clientWidth}px`)
    row.style.setProperty('--plate-h', `${plate.clientHeight}px`)
  }
  row.dataset.moving = ''
}

/** What a mounted row showed when the filter changed: fill width, counter and position. */
type Source = { fill?: number; counter?: number; top: number }

/**
 * Report-wide memory of what is on screen. Before a player-count change, `capture`
 * snapshots every mounted row (its painted fill, its displayed counter and its
 * visual position, including running transforms) and starts an animated
 * generation. Rows of the selected data then animate once from that snapshot;
 * rows that were not visible fill from empty and show their exact rate at once.
 * `settle` ends running transitions on their exact values (a sort change);
 * `retire` also starts a generation that does not animate (a retry). Initial
 * loads are generation 0 and never animate.
 */
export type MotionStore = {
  generation: number
  animated: Set<number>
  rows: Map<string, HTMLElement>
  fills: Map<string, number>
  counters: Map<string, number>
  sources: Map<string, Source>
  settled: Map<string, number>
  running: Set<() => void>
  capture: () => void
  settle: () => void
  retire: () => void
}

export function createMotionStore(): MotionStore {
  const store: MotionStore = {
    generation: 0, animated: new Set(), rows: new Map(), fills: new Map(), counters: new Map(), sources: new Map(), settled: new Map(), running: new Set(),
    capture() {
      store.sources = new Map(Array.from(store.rows, ([key, element]) =>
        [key, { fill: store.fills.get(key), counter: store.counters.get(key), top: element.getBoundingClientRect().top }]))
      store.generation += 1
      store.animated.add(store.generation)
    },
    settle() {
      Array.from(store.running).forEach(finish => finish())
    },
    retire() {
      store.settle()
      store.sources = new Map()
      store.generation += 1
    },
  }
  return store
}

export const MotionContext = createContext<MotionStore | null>(null)

// Reduced motion and forced colours both show the final state at once (no bubbles either).
const staticQuery = '(prefers-reduced-motion: reduce), (forced-colors: active)'
const prefersStatic = () => typeof window.matchMedia === 'function' && window.matchMedia(staticQuery).matches
/** Decimal places of a rate (0–2), so an interim counter never shows more or less precision than its endpoints. */
const decimals = (rate: number) => {
  const hundredths = Math.round(rate * 100)
  return hundredths % 100 === 0 ? 0 : hundredths % 10 === 0 ? 1 : 2
}

/**
 * Drives one statistics row: `row` moves by FLIP, `fill` (a width, or with `axis` a height, in percent) and
 * `counter` (aria-hidden text) interpolate independently from what was on screen,
 * with a cubic ease-out over 605ms on the bounded frame clock. Accessible text is
 * rendered separately and is always exact. A null rate has no fill and is
 * forgotten, so it never animates as a measured 0 %.
 */
export function useRateMotion<Row extends HTMLElement = HTMLElement>(key: string, value: number | null, axis: 'width' | 'height' = 'width') {
  const store = useContext(MotionContext)
  const rowRef = useRef<Row>(null)
  const fillRef = useRef<HTMLElement>(null)
  const counterRef = useRef<HTMLElement>(null)
  const claimed = useRef<number | null>(null)
  // Read during render: `capture` and `retire` bump it right before the state changes,
  // so rows that stay mounted re-run even when their rate is unchanged.
  const generation = store?.generation ?? 0
  useLayoutEffect(() => {
    const element = rowRef.current
    if (!store || !element) return
    store.rows.set(key, element)
    return () => { if (store.rows.get(key) === element) store.rows.delete(key) }
  }, [store, key])
  useLayoutEffect(() => {
    if (!store) return
    const paint = (fill: number, counter: number) => {
      if (fillRef.current) fillRef.current.style[axis] = `${fill}%`
      if (counterRef.current) counterRef.current.textContent = formatRate(counter)
      store.fills.set(key, fill)
      store.counters.set(key, counter)
    }
    const final = () => {
      if (value === null) { store.fills.delete(key); store.counters.delete(key) }
      else paint(value, value)
    }
    // The instance remembers its claim, so React's StrictMode re-run of this effect
    // replays the same transition instead of treating it as already settled.
    const fresh = store.animated.has(store.generation) && (claimed.current === store.generation || store.settled.get(key) !== store.generation)
    claimed.current = store.generation
    store.settled.set(key, store.generation)
    const source = store.sources.get(key)
    if (!fresh || value === null || prefersStatic() || document.hidden) return final()
    const target = value
    const element = rowRef.current
    const delta = element && source ? source.top - element.getBoundingClientRect().top : 0
    let move: Animation | undefined
    if (element && delta && typeof element.animate === 'function') {
      markMoving(element)
      move = element.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], { duration: motionDuration, easing: rowEasing, fill: 'both' })
      move.pause()
      move.currentTime = 0
    }
    // Fill and counter each continue from what was displayed. A row that was not
    // visible fills from empty, but its counter shows the exact target at once
    // rather than counting up from an unmeasured 0 %.
    // Interim counters keep the endpoints' precision (58,33 % → 90 % counts in hundredths),
    // so the first frame shows the displayed value and the counter never overshoots.
    const fillFrom = source?.fill ?? 0
    const counterFrom = source?.counter
    const scale = 10 ** Math.max(decimals(target), counterFrom === undefined ? 0 : decimals(counterFrom))
    const step = (progress: number) => {
      const counter = counterFrom === undefined || progress >= 1 ? target
        : Math.round((counterFrom + (target - counterFrom) * progress) * scale) / scale
      paint(fillFrom + (target - fillFrom) * progress, counter)
    }
    let stop: (() => void) | undefined
    const land = () => {
      move?.cancel()
      if (move && element) delete element.dataset.moving
    }
    const finish = () => {
      stop?.()
      stop = undefined
      land()
      store.running.delete(finish)
      final()
    }
    store.running.add(finish)
    step(0)
    stop = startBoundedFrameClock(elapsed => {
      const time = Math.min(motionDuration, elapsed)
      if (move) move.currentTime = time
      step(easeOut(time / motionDuration))
      if (time === motionDuration) { land(); stop = undefined; store.running.delete(finish) }
      return time < motionDuration
    })
    // Reduced motion or forced colours switched on, or the tab hidden, mid-transition: show the result.
    const media = typeof window.matchMedia === 'function' ? window.matchMedia(staticQuery) : null
    const changed = () => { if (media?.matches || document.hidden) finish() }
    media?.addEventListener?.('change', changed)
    document.addEventListener('visibilitychange', changed)
    return () => {
      media?.removeEventListener?.('change', changed)
      document.removeEventListener('visibilitychange', changed)
      store.running.delete(finish)
      stop?.()
      land()
    }
  }, [store, key, value, generation, axis])
  return { rowRef, fillRef, counterRef }
}
