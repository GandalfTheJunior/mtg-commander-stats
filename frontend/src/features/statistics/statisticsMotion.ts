import { createContext, useContext, useLayoutEffect, useRef } from 'react'
import { startBoundedFrameClock } from '../../shared/motion/boundedFrameClock'
import { formatRate } from './statisticsData'

/** Shared with the Playground experiment (#173): counters, fills and row movement end together. */
export const motionDuration = 605
const rowEasing = 'cubic-bezier(0.22, 1, 0.36, 1)'
const easeOut = (progress: number) => 1 - (1 - progress) ** 3

/**
 * Report-wide memory of what was last painted. Before a player-count change,
 * `capture` records the rows' visual positions (including running transforms) and
 * starts a new generation. Every row of the selected data then animates once from
 * its last painted value and position; rows new to the filter fill from empty. Initial loads, retries and sort changes are not a new
 * generation and paint their final state at once.
 */
export type MotionStore = {
  generation: number
  rows: Map<string, HTMLElement>
  painted: Map<string, number>
  positions: Map<string, number>
  settled: Map<string, number>
  capture: () => void
}

export function createMotionStore(): MotionStore {
  const store: MotionStore = {
    generation: 0, rows: new Map(), painted: new Map(), positions: new Map(), settled: new Map(),
    capture() {
      store.generation += 1
      store.positions = new Map(Array.from(store.rows, ([key, element]) => [key, element.getBoundingClientRect().top]))
    },
  }
  return store
}

export const MotionContext = createContext<MotionStore | null>(null)

const reducedQuery = '(prefers-reduced-motion: reduce)'
const prefersReduced = () => typeof window.matchMedia === 'function' && window.matchMedia(reducedQuery).matches

/**
 * Drives one statistics row: `row` moves by FLIP, `fill` (a width in percent) and
 * `counter` (aria-hidden text) interpolate with a cubic ease-out over 605ms on the
 * bounded frame clock. Accessible text is rendered separately and is always exact.
 * A null rate has no fill and is forgotten, so it never animates as a measured 0 %.
 */
export function useRateMotion<Row extends HTMLElement = HTMLElement>(key: string, value: number | null) {
  const store = useContext(MotionContext)
  const rowRef = useRef<Row>(null)
  const fillRef = useRef<HTMLElement>(null)
  const counterRef = useRef<HTMLElement>(null)
  const claimed = useRef<number | null>(null)
  // Read during render: `capture` bumps it right before the filter state changes, so
  // rows that stay mounted re-run their transition even when their rate is unchanged.
  const generation = store?.generation ?? 0
  useLayoutEffect(() => {
    const element = rowRef.current
    if (!store || !element) return
    store.rows.set(key, element)
    return () => { if (store.rows.get(key) === element) store.rows.delete(key) }
  }, [store, key])
  useLayoutEffect(() => {
    if (!store) return
    const paint = (rate: number, text: string) => {
      if (fillRef.current) fillRef.current.style.width = `${rate}%`
      if (counterRef.current) counterRef.current.textContent = text
      store.painted.set(key, rate)
    }
    const final = () => {
      if (value === null) store.painted.delete(key)
      else paint(value, formatRate(value))
    }
    // The instance remembers its claim, so React's StrictMode re-run of this effect
    // replays the same transition instead of treating it as already settled.
    const fresh = store.generation > 0 && (claimed.current === store.generation || store.settled.get(key) !== store.generation)
    claimed.current = store.generation
    store.settled.set(key, store.generation)
    const from = store.painted.get(key)
    const top = store.positions.get(key)
    if (!fresh || prefersReduced() || document.hidden) return final()
    const element = rowRef.current
    const delta = element && top !== undefined ? top - element.getBoundingClientRect().top : 0
    let move: Animation | undefined
    if (element && delta && typeof element.animate === 'function') {
      move = element.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], { duration: motionDuration, easing: rowEasing, fill: 'both' })
      move.pause()
      move.currentTime = 0
    }
    // A row without an earlier painted rate fills from empty, but its counter shows
    // the exact target at once rather than counting up from an unmeasured 0 %.
    const start = from ?? 0
    const step = (progress: number) => {
      if (value === null) return store.painted.delete(key)
      const rate = start + (value - start) * progress
      const changing = progress < 1 && from !== undefined && from !== value
      paint(rate, changing ? formatRate(Math.round(rate)) : formatRate(value))
    }
    let stop: (() => void) | undefined
    const finish = () => {
      stop?.()
      stop = undefined
      move?.cancel()
      final()
    }
    step(0)
    stop = startBoundedFrameClock(elapsed => {
      const time = Math.min(motionDuration, elapsed)
      if (move) move.currentTime = time
      step(easeOut(time / motionDuration))
      if (time === motionDuration) { move?.cancel(); stop = undefined }
      return time < motionDuration
    })
    // Reduced motion switched on, or the tab hidden, mid-transition: show the result.
    const media = typeof window.matchMedia === 'function' ? window.matchMedia(reducedQuery) : null
    const changed = () => { if (media?.matches || document.hidden) finish() }
    media?.addEventListener?.('change', changed)
    document.addEventListener('visibilitychange', changed)
    return () => {
      media?.removeEventListener?.('change', changed)
      document.removeEventListener('visibilitychange', changed)
      stop?.()
      move?.cancel()
    }
  }, [store, key, value, generation])
  return { rowRef, fillRef, counterRef }
}
