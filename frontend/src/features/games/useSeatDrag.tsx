import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  DRAG_ACTIVATION_PX, insert, insertionIndex, measureOverlay, previewOffsets, startEdgeScroll, startLandingClock, withinDropZone,
  type OverlayPose, type Slot,
} from './seatDragGeometry'

// Pointer reordering for the game editor's player cards (#384), adopted from the Lounge
// playground's sortable table: a lifted overlay follows the finger, the other cards preview
// their new places by transform, and the order commits once on a valid drop with a short
// landing. The DOM order never changes during a drag.

const SETTLE = { duration: 260, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'both' as const }
const PREVIEW_TRANSITION = 'transform 240ms cubic-bezier(.2,.75,.25,1)'
const LIFTED = '0 12px 23px rgb(0 0 0 / .4)'
const RESTING = '0 0 0 rgb(0 0 0 / 0)'

type Gesture<K> = {
  key: K; pointer: number; grip: HTMLElement; order: K[]
  originX: number; originY: number; px: number; py: number
  active: boolean; slots: Slot[]; preview: K[]; valid: boolean
}
type Box = { left: number; top: number; width: number; height: number }
/** What React renders for an active drag; pointer coordinates stay in the gesture ref. */
type View<K> = { key: K; order: K[]; slots: Slot[]; preview: K[]; valid: boolean; box: Box }
type Settling<K> = { key: K; order: K[]; before: Map<K, DOMRect>; release: OverlayPose; viewportWidth: number }

/** Slot style for `attachSlot`/`placeholder`: while a card is held, its slot stays as a dashed placeholder that previews the drop position. */
export const seatSlotSx = {
  minWidth: 0, borderRadius: '5px 8px 5px 7px',
  '&[data-seat-placeholder]': { outline: '1px dashed', outlineColor: 'secondary.main', bgcolor: 'rgb(219 185 119 / .07)' },
  '&[data-seat-placeholder] > *': { opacity: 0 },
} as const

export type SeatDragOptions<K> = {
  /** Current keys in rendered order. */
  order: K[]
  busy: boolean
  reduced: boolean
  /** Called once per valid drop that changes the order; the caller announces the new position. */
  onCommit: (next: K[], key: K) => void
  /** Live-region message for picking up and cancelling. */
  announce: (message: string) => void
}

export type SeatGripHandlers = {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void
  onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => void
}

const same = <K,>(a: K[], b: K[]) => a.length === b.length && a.every((item, i) => item === b[i])
// The actual (possibly mid-transition) preview shift, so re-measuring during a drag reads layout boxes.
function translateY(node: HTMLElement) {
  const transform = getComputedStyle(node).transform
  if (!transform || transform === 'none' || typeof DOMMatrixReadOnly === 'undefined') return 0
  return new DOMMatrixReadOnly(transform).m42
}

// The overlay is a static snapshot of the held card, so it shows the same parchment (grain,
// torn edge, three-part roll) without a second React tree, duplicate ids or focusable controls.
function snapshot(source: Element, target: HTMLElement) {
  const copy = source.cloneNode(true) as HTMLElement
  for (const node of [copy, ...copy.querySelectorAll<HTMLElement>('[id], [data-seat-key]')]) {
    node.removeAttribute('id')
    node.removeAttribute('data-seat-key')
  }
  // Selection state is a property, not an attribute: copy what the original shows.
  const selects = source.querySelectorAll('select'), copies = copy.querySelectorAll('select')
  selects.forEach((select, i) => { if (copies[i]) copies[i].selectedIndex = select.selectedIndex })
  target.replaceChildren(copy)
}

export function useSeatDrag<K>({ order, busy, reduced, onCommit, announce }: SeatDragOptions<K>) {
  const list = useRef<HTMLElement | null>(null)
  const slots = useRef(new Map<K, HTMLElement>())
  const gesture = useRef<Gesture<K> | null>(null)
  const [view, setView] = useState<View<K> | null>(null)
  const overlay = useRef<HTMLDivElement | null>(null)
  const [settling, setSettling] = useState<Settling<K> | null>(null)
  const settlingRef = useRef<Settling<K> | null>(null)
  const animations = useRef<Animation[]>([])
  const landing = useRef<Animation | null>(null)
  const stopLandingClock = useRef<(() => void) | null>(null)
  const landingTime = useRef({ elapsed: 0, start: 0, duration: SETTLE.duration, endpoint: null as Animation | null })
  const stopScroll = useRef<(() => void) | null>(null)
  const latest = useRef({ order, reduced, onCommit, announce })
  useLayoutEffect(() => { latest.current = { order, reduced, onCommit, announce } })

  const measure = useCallback((keys: K[]): Slot[] => {
    const top = list.current?.getBoundingClientRect().top ?? 0
    return keys.map(key => {
      const node = slots.current.get(key)
      if (!node) return { start: 0, size: 0 }
      const rect = node.getBoundingClientRect()
      return { start: rect.top - top - translateY(node), size: rect.height }
    })
  }, [])

  const stopAnimations = useCallback(() => {
    stopLandingClock.current?.(); stopLandingClock.current = null
    if (landing.current) { landing.current.onfinish = null; landing.current.cancel(); landing.current = null }
    for (const animation of animations.current) { animation.onfinish = null; animation.cancel() }
    animations.current = []
    settlingRef.current = null
  }, [])
  // Hold the filled endpoint until React reveals the real card; the effect cleanup cancels it.
  const finishSettling = useCallback(() => { settlingRef.current = null; setSettling(null) }, [])

  const animateLanding = useCallback((initial: boolean) => {
    const pending = settlingRef.current, node = overlay.current
    if (!pending || !node) return
    const target = slots.current.get(pending.key)?.getBoundingClientRect()
    if (!target) { finishSettling(); return }
    // Rebase from the currently displayed pose when scrolling retargets an unfinished landing.
    const pose = initial ? pending.release : measureOverlay(node)
    const shadow = initial ? LIFTED : getComputedStyle(node).boxShadow || LIFTED
    node.style.transform = pose.transform
    node.style.boxShadow = shadow
    if (landing.current) { landing.current.onfinish = null; landing.current.cancel() }
    const time = landingTime.current
    if (initial) time.elapsed = 0
    time.start = time.elapsed
    time.duration = initial ? SETTLE.duration : Math.max(80, SETTLE.duration - time.elapsed)
    time.endpoint = null
    const animation = node.animate([
      { transform: pose.transform, boxShadow: shadow },
      { transform: `translate(${target.left - pose.baseX}px, ${target.top - pose.baseY}px) rotate(0deg)`, boxShadow: RESTING },
    ], { ...SETTLE, duration: time.duration })
    animation.pause(); animation.currentTime = 0
    landing.current = animation
    animation.onfinish = () => { if (settlingRef.current === pending) finishSettling() }
  }, [finishSettling])

  // Starts once per drop. It depends on `settling` only: the host passes a fresh `order` array on every render,
  // and a re-render during the landing must neither restart the glide nor start a second clock.
  useLayoutEffect(() => {
    if (!settling) { stopAnimations(); return }
    if (latest.current.reduced || !same(settling.order, latest.current.order) || !overlay.current?.animate) { finishSettling(); return }
    if (!slots.current.get(settling.key)) { finishSettling(); return }
    // Invert the measured pre-commit visuals before paint, after React reordered the keyed slots.
    for (const [key, node] of slots.current) {
      if (key === settling.key) continue
      const before = settling.before.get(key), after = node.getBoundingClientRect()
      if (!before) continue
      const x = before.left - after.left, y = before.top - after.top
      if (Math.abs(x) + Math.abs(y) > .5) {
        const animation = node.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'translate(0px, 0px)' }], SETTLE)
        animation.pause(); animation.currentTime = 0
        animations.current.push(animation)
      }
    }
    animateLanding(true)
    stopLandingClock.current = startLandingClock(elapsed => {
      const animation = landing.current, time = landingTime.current
      if (!animation || !settlingRef.current) return false
      // Paint the endpoint before handing ownership back to React.
      if (time.endpoint === animation) { finishSettling(); return false }
      time.elapsed = elapsed
      for (const effect of animations.current) effect.currentTime = Math.min(elapsed, SETTLE.duration)
      const progress = Math.min(time.duration, elapsed - time.start)
      animation.currentTime = progress
      if (progress === time.duration) time.endpoint = animation
      return true
    })
    return () => { stopLandingClock.current?.(); stopLandingClock.current = null }
  }, [settling, finishSettling, animateLanding, stopAnimations])

  const placeOverlay = useCallback(() => {
    const g = gesture.current, node = overlay.current
    if (!g?.active || !node || settlingRef.current) return
    node.style.transform = `translate(${g.px - g.originX}px, ${g.py - g.originY}px)${latest.current.reduced ? '' : ' rotate(-1deg)'}`
  }, [])

  const show = useCallback((g: Gesture<K>, box?: Box) => {
    setView(current => {
      const nextBox = box ?? current?.box
      if (!nextBox) return current
      if (current && current.key === g.key && current.valid === g.valid && current.box === nextBox && same(current.preview, g.preview) &&
        current.slots.length === g.slots.length && current.slots.every((slot, i) => slot.start === g.slots[i].start && slot.size === g.slots[i].size)) return current
      return { key: g.key, order: g.order, slots: g.slots, preview: g.preview, valid: g.valid, box: nextBox }
    })
  }, [])

  const refresh = useCallback(() => {
    const g = gesture.current
    if (!g?.active || !list.current) return
    const bounds = list.current.getBoundingClientRect()
    const valid = withinDropZone(g.px, g.py, bounds)
    const index = insertionIndex(g.slots, g.order.indexOf(g.key), g.preview.indexOf(g.key), g.py - bounds.top)
    g.valid = valid
    g.preview = valid ? insert(g.order, g.key, index) : g.order
    placeOverlay()
    show(g)
  }, [placeOverlay, show])

  const cancel = useCallback(() => {
    const g = gesture.current
    stopScroll.current?.(); stopScroll.current = null
    gesture.current = null
    setView(null)
    if (g?.active) latest.current.announce('Verschieben abgebrochen. Reihenfolge unverändert.')
  }, [])

  // Re-measure whenever a card changes size (expand/collapse animation, wrapping): thresholds,
  // previews and the overlay snapshot never keep stale geometry during a drag.
  const observer = useRef<ResizeObserver | null>(null)
  const resized = useCallback(() => {
    const g = gesture.current
    if (!g?.active) return
    g.slots = measure(g.order)
    const held = slots.current.get(g.key)
    if (held && overlay.current && !settlingRef.current) {
      const height = held.getBoundingClientRect().height
      // offsetHeight ignores the overlay's tilt; a changed card height refreshes the snapshot.
      if (Math.abs(height - overlay.current.offsetHeight) > 1) {
        overlay.current.style.height = `${height}px`
        if (held.firstElementChild) snapshot(held.firstElementChild, overlay.current)
      }
    }
    refresh()
  }, [measure, refresh])
  const observe = useCallback((node: HTMLElement) => {
    if (typeof ResizeObserver === 'undefined') return
    observer.current ??= new ResizeObserver(() => resized())
    observer.current.observe(node)
  }, [resized])
  useEffect(() => () => { observer.current?.disconnect(); observer.current = null }, [])

  // Stable callback ref per key, so React does not detach and re-observe slots on every render.
  const [slotRefs] = useState(() => new Map<K, (node: HTMLElement | null) => void>())
  const listRef = useCallback((node: HTMLElement | null) => { list.current = node }, [])
  const slotRef = (key: K) => {
    let ref = slotRefs.get(key)
    if (!ref) {
      ref = node => {
        const previous = slots.current.get(key)
        if (previous && previous !== node) observer.current?.unobserve(previous)
        if (node) { slots.current.set(key, node); observe(node) } else slots.current.delete(key)
      }
      slotRefs.set(key, ref)
    }
    return ref
  }

  const attachOverlay = useCallback((node: HTMLDivElement | null) => {
    overlay.current = node
    const key = gesture.current?.key ?? settlingRef.current?.key
    const source = key === undefined ? undefined : slots.current.get(key)?.firstElementChild
    if (node && source) { snapshot(source, node); placeOverlay() }
  }, [placeOverlay])

  // Window-level exits: Escape, blur, hidden page, resize/rotation and unmount cancel a drag.
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && gesture.current) cancel() }
    const retire = () => { if (gesture.current) cancel(); finishSettling() }
    const resize = () => {
      if (gesture.current) cancel()
      const pending = settlingRef.current
      if (!pending) return
      if (window.innerWidth !== pending.viewportWidth) finishSettling()
      else animateLanding(false)
    }
    const scroll = () => {
      if (settlingRef.current) animateLanding(false)
      refresh()
    }
    const viewportScroll = () => { if (settlingRef.current) animateLanding(false) }
    // A mouse drag from the grip would otherwise also select text, and the browser's selection autoscroll fights the edge scroll.
    const select = (event: Event) => { if (gesture.current) event.preventDefault() }
    document.addEventListener('selectstart', select)
    window.addEventListener('keydown', key)
    window.addEventListener('blur', retire)
    document.addEventListener('visibilitychange', retire)
    window.addEventListener('resize', resize)
    window.visualViewport?.addEventListener('resize', resize)
    window.visualViewport?.addEventListener('scroll', viewportScroll)
    window.addEventListener('scroll', scroll, true)
    return () => {
      stopScroll.current?.(); stopScroll.current = null
      stopAnimations()
      gesture.current = null
      document.removeEventListener('selectstart', select)
      window.removeEventListener('keydown', key)
      window.removeEventListener('blur', retire)
      document.removeEventListener('visibilitychange', retire)
      window.removeEventListener('resize', resize)
      window.visualViewport?.removeEventListener('resize', resize)
      window.visualViewport?.removeEventListener('scroll', viewportScroll)
      window.removeEventListener('scroll', scroll, true)
    }
  }, [cancel, finishSettling, stopAnimations, animateLanding, refresh])

  // Saving, or any other change to the list (a removed or added player), ends the gesture. A different order
  // than the dropped one, or reduced motion switched on, ends a running landing on the committed layout.
  const orderKey = order.join('\u0000')
  useEffect(() => {
    const g = gesture.current
    if (g && (busy || !same(g.order, latest.current.order))) cancel()
  }, [busy, orderKey, cancel])
  useLayoutEffect(() => {
    const pending = settlingRef.current
    if (pending && (reduced || !same(pending.order, latest.current.order))) finishSettling()
  }, [reduced, orderKey, finishSettling])

  const grip = (key: K): SeatGripHandlers => ({
    onPointerDown: event => {
      if (busy || event.button !== 0 || gesture.current) return
      finishSettling()
      event.currentTarget.setPointerCapture?.(event.pointerId)
      gesture.current = { key, pointer: event.pointerId, grip: event.currentTarget, order, originX: event.clientX, originY: event.clientY,
        px: event.clientX, py: event.clientY, active: false, slots: [], preview: order, valid: true }
    },
    onPointerMove: event => {
      const g = gesture.current
      if (!g || g.pointer !== event.pointerId) return
      g.px = event.clientX; g.py = event.clientY
      if (!g.active) {
        if (Math.hypot(g.px - g.originX, g.py - g.originY) < DRAG_ACTIVATION_PX) return
        const held = slots.current.get(g.key)
        if (!held) return
        // Measure at pick-up, never from an earlier render: a card may still be animating its height.
        g.active = true
        g.slots = measure(g.order)
        const rect = held.getBoundingClientRect()
        show(g, { left: rect.left, top: rect.top, width: rect.width, height: rect.height })
        latest.current.announce('Karte aufgenommen. Escape bricht ab.')
        stopScroll.current = startEdgeScroll(() => {
          const current = gesture.current, bounds = list.current?.getBoundingClientRect()
          return current?.active && bounds && current.px >= bounds.left && current.px <= bounds.right
            ? { y: current.py, upLimit: Math.max(0, current.py - bounds.top), downLimit: Math.max(0, bounds.bottom - current.py) } : null
        }, refresh)
      }
      refresh()
    },
    onPointerUp: event => {
      const g = gesture.current
      if (!g || g.pointer !== event.pointerId) return
      // Freeze the last rendered overlay pose before the final pointer position updates the preview.
      const release = g.active && overlay.current ? measureOverlay(overlay.current) : null
      g.px = event.clientX; g.py = event.clientY
      refresh()
      stopScroll.current?.(); stopScroll.current = null
      if (!g.active) { gesture.current = null; return }
      if (!g.valid) { cancel(); return }
      const { reduced: still, onCommit } = latest.current
      const changed = !same(g.preview, g.order)
      if (!still && release && overlay.current?.animate) {
        const next: Settling<K> = { key: g.key, order: g.preview, release, viewportWidth: window.innerWidth,
          before: new Map(Array.from(slots.current, ([id, node]) => [id, node.getBoundingClientRect()])) }
        settlingRef.current = next
        setSettling(next)
      }
      gesture.current = null
      setView(null)
      // Keep keyboard focus on the moved card's grip; React keeps it across the keyed reorder.
      g.grip.focus({ preventScroll: true })
      if (changed) onCommit(g.preview, g.key)
    },
    onPointerCancel: event => { if (gesture.current?.pointer === event.pointerId) cancel() },
    onLostPointerCapture: event => { if (gesture.current?.pointer === event.pointerId) cancel() },
  })

  const offsets = view ? previewOffsets(view.slots, view.order, view.preview) : null
  const slotStyle = (key: K): CSSProperties => ({
    transform: offsets ? `translateY(${offsets.get(key) ?? 0}px)` : undefined,
    transition: offsets && !reduced ? PREVIEW_TRANSITION : 'none',
  })
  const placeholder = (key: K) => view?.key === key || settling?.key === key

  const pose = settling?.release
  const box = pose ?? view?.box
  const overlayNode: ReactNode = box && (view || settling) ? createPortal(<div ref={attachOverlay} aria-hidden="true" inert data-seat-overlay=""
    style={{ position: 'fixed', left: box.left, top: box.top, width: box.width, height: box.height, margin: 0, zIndex: 1200, pointerEvents: 'none',
      borderRadius: '5px 8px 5px 7px', boxShadow: LIFTED, transformOrigin: pose?.transformOrigin, willChange: 'transform' }} />, document.body) : null

  return { attachList: listRef, attachSlot: slotRef, slotStyle, placeholder, grip, overlay: overlayNode }
}
