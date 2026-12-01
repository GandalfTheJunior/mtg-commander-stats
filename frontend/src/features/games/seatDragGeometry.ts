// Pure drag-and-drop helpers for reordering the game editor's player cards (#384).
// The algorithms are copied from the Lounge playground (src/playground: insertionIndex,
// edgeScroll, landingClock, landingGeometry) and generalised to measured slots, so
// unequal card heights and gaps need no assumed spacing. The playground stays untouched.

/** A card's layout box in original list order, relative to the list's top edge. */
export type Slot = { start: number; size: number }

/** Movement in CSS pixels that turns a grip press into a drag; shorter presses are taps. */
export const DRAG_ACTIVATION_PX = 8
const THRESHOLD = .05
const RETREAT_PX = 6

/**
 * Target index for the held card. A neighbour is entered once the pointer penetrates
 * 5 % of that neighbour's original box (equality counts); leaving again needs more than
 * 6 px of retreat, so jitter on reversal cannot flicker. Geometry stays in original order:
 * preview transforms never move a threshold.
 */
export function insertionIndex(slots: Slot[], origin: number, previous: number, pointerY: number) {
  const crosses = (slot: number, movement: number) => {
    const direction = slot < origin ? -1 : 1
    const target = slots[direction < 0 ? slot : slot + 1]
    const edge = target.start + (direction < 0 ? target.size : 0)
    const threshold = edge + direction * target.size * THRESHOLD
    const penetration = direction * (pointerY - threshold)
    return movement === direction ? penetration >= 0 : penetration < -RETREAT_PX
  }
  let index = previous
  while (index < slots.length - 1 && crosses(index, 1)) index++
  while (index > 0 && crosses(index - 1, -1)) index--
  return index
}

/** `order` with `item` moved to `index` (clamped). */
export function insert<T>(order: T[], item: T, index: number) {
  const rest = order.filter(candidate => candidate !== item)
  rest.splice(Math.max(0, Math.min(index, rest.length)), 0, item)
  return rest
}

/**
 * Vertical offset per item that shows `preview` while the DOM keeps `order`. The preview
 * stacks the measured sizes in their new order and keeps the original gap after each position.
 */
export function previewOffsets<T>(slots: Slot[], order: T[], preview: T[]) {
  const offsets = new Map<T, number>()
  if (!slots.length || slots.length !== order.length) return offsets
  const size = new Map(order.map((item, i) => [item, slots[i].size]))
  let y = slots[0].start
  preview.forEach((item, i) => {
    offsets.set(item, y - slots[order.indexOf(item)].start)
    const next = slots[i + 1]
    y += (size.get(item) ?? 0) + (next ? next.start - slots[i].start - slots[i].size : 0)
  })
  return offsets
}

/** Pixels/second: quadratic ramp inside an 80px band at the visible viewport edge, up to 480px/s. */
export function edgeVelocity(y: number, top: number, height: number) {
  const band = Math.min(80, height / 4)
  const ramp = (distance: number) => Math.min(1, Math.max(0, distance / band)) ** 2
  return 480 * (ramp(y - (top + height - band)) - ramp(top + band - y))
}

/**
 * One scroll loop per active drag. The caller synchronously stops it on every exit,
 * including unmount; `remeasure` runs after each scroll step so the preview follows.
 */
export function startEdgeScroll(pointer: () => { y: number; upLimit?: number; downLimit?: number } | null, remeasure: () => void) {
  let frame = 0
  let last: number | null = null
  const tick = (now: number) => {
    const p = pointer()
    if (p) {
      const viewport = window.visualViewport
      const speed = edgeVelocity(p.y, viewport?.offsetTop ?? 0, viewport?.height ?? window.innerHeight)
      const desired = speed * Math.min(last === null ? 0 : now - last, 32) / 1000
      const delta = Math.max(-(p.upLimit ?? Infinity), Math.min(p.downLimit ?? Infinity, desired))
      if (delta) {
        window.scrollBy({ top: delta, behavior: 'instant' })
        remeasure()
      }
    }
    last = now
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}

/**
 * Advances by rendered frames (each capped at 32ms) instead of wall time, so a long WebKit
 * frame cannot skip the landing. `update` returns false to stop.
 */
export function startLandingClock(update: (elapsed: number) => boolean) {
  let frame = 0, previous: number | null = null, elapsed = 0
  const tick = (now: number) => {
    elapsed += previous === null ? 0 : Math.min(32, Math.max(0, now - previous))
    previous = now
    if (update(elapsed)) frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}

export type OverlayPose = {
  left: number; top: number; width: number; height: number
  transform: string; transformOrigin: string; baseX: number; baseY: number
}

/**
 * Reads the displayed overlay before React changes its drag state. `baseX/baseY` is the
 * untransformed box's viewport origin, so a landing can aim at a measured target rect.
 */
export function measureOverlay(node: HTMLElement): OverlayPose {
  const style = getComputedStyle(node), rect = node.getBoundingClientRect()
  const width = parseFloat(style.width) || rect.width, height = parseFloat(style.height) || rect.height
  const [ox, oy] = style.transformOrigin.split(' ').map(Number.parseFloat)
  const originX = Number.isFinite(ox) ? ox : width / 2, originY = Number.isFinite(oy) ? oy : height / 2
  const transform = style.transform === 'none' || !style.transform ? 'matrix(1, 0, 0, 1, 0, 0)' : style.transform
  const matrix = typeof DOMMatrixReadOnly === 'undefined'
    ? { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } : new DOMMatrixReadOnly(transform)
  const corners = [[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => ({
    x: originX + matrix.a * (x - originX) + matrix.c * (y - originY) + matrix.e,
    y: originY + matrix.b * (x - originX) + matrix.d * (y - originY) + matrix.f,
  }))
  return { left: parseFloat(style.left) || 0, top: parseFloat(style.top) || 0, width, height,
    transform, transformOrigin: style.transformOrigin || '50% 50%',
    baseX: rect.left - Math.min(...corners.map(p => p.x)), baseY: rect.top - Math.min(...corners.map(p => p.y)) }
}

/** Native scroll rounds to device pixels: a one-pixel tolerance keeps an edge-scroll stop a valid drop. */
export function withinDropZone(x: number, y: number, bounds: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>) {
  return x >= bounds.left - 1 && x <= bounds.right + 1 && y >= bounds.top - 1 && y <= bounds.bottom + 1
}
