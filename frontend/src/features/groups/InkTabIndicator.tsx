import { useLayoutEffect, useRef } from 'react'
import Box from '@mui/material/Box'
import { alpha } from '@mui/material/styles'
import inkUnderline from './ink-underline.svg'

/** The shadow slides as long as MUI's own tab indicator did (`transitions.duration.standard`). */
export const SLIDE_MS = 300
export const DRAW_MS = 400
/** How far the shadow fades out beyond the word on each side, within the item's own cell. */
const SHADOW_SPREAD_X = 22
const SHADOW_SPREAD_Y = 12
/** Marks the label text inside each item, so shadow and underline follow the word rather than the cell. */
const INK_LABEL = 'data-ink-label'
/** The playgroup tabs mark their selection with `aria-selected`. */
const SELECTED_TAB = '[role="tab"][aria-selected="true"]'

const hidden = 'inset(0 100% 0 0)'
const drawn = 'inset(0 0 0 0)'
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const ignore = () => undefined

/**
 * Places the shadow around and the underline under the selected item's word, relative to `root`.
 * A label that wraps is measured as one inline box: the shadow covers all its lines and the underline
 * runs under the last line, as wide as the widest one.
 */
function placeIndicator(root: HTMLElement, shade: HTMLElement, stroke: HTMLElement, selected: string) {
  const item = root.querySelector<HTMLElement>(selected)
  const label = item?.querySelector<HTMLElement>(`[${INK_LABEL}]`)
  if (!item || !label) return
  const base = root.getBoundingClientRect()
  const cell = item.getBoundingClientRect()
  const word = label.getBoundingClientRect()
  // The shadow never reaches past its own cell, on any side, so it stays clear of the neighboring labels.
  const left = Math.max(cell.left, word.left - SHADOW_SPREAD_X)
  const right = Math.min(cell.right, word.right + SHADOW_SPREAD_X)
  const top = Math.max(cell.top, word.top - SHADOW_SPREAD_Y)
  const bottom = Math.min(cell.bottom, word.bottom + SHADOW_SPREAD_Y)
  Object.assign(shade.style, {
    left: `${left - base.left}px`, width: `${right - left}px`,
    top: `${top - base.top}px`, height: `${bottom - top}px`,
  })
  Object.assign(stroke.style, { left: `${word.left - base.left}px`, width: `${word.width}px`, top: `${word.bottom - base.top + 1}px` })
}

/**
 * Selection decoration of the playgroup tabs (#461) and the member filters (#466): a soft ink shadow
 * around the word that slides to the new selection, then a quill underline that draws from left to
 * right under the word. Purely decorative; the controls keep their own semantics and focus outline.
 * Render it next to the controls inside a positioned parent that isolates its stacking, and wrap each
 * label's text in a `data-ink-label` span. `value` names the current selection and `selected` is the
 * selector of the selected item, by default a selected tab.
 *
 * Both motions are Web Animations with explicit keyframes: they start in the first frame after the
 * new tab has rendered, and the draw follows the slide's `finished`, so neither depends on how a
 * browser batches style changes or reports CSS transition events.
 */
export function InkTabIndicator({ value, selected = SELECTED_TAB }: { value: string, selected?: string }) {
  const shadow = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLDivElement>(null)
  const shownValue = useRef<string | null>(null)
  const motion = useRef<{ slide?: Animation, draw?: Animation }>({})

  useLayoutEffect(() => {
    const shade = shadow.current
    const stroke = line.current
    const root = shade?.parentElement
    if (!root || !shade || !stroke) return
    const show = (phase: 'hidden' | 'drawing' | 'drawn') => {
      stroke.dataset.phase = phase
      stroke.style.clipPath = phase === 'hidden' ? hidden : drawn
    }
    const previous = shownValue.current
    shownValue.current = value
    if (previous === value) return
    // Where the shadow is right now, mid-slide included, before the previous motion stops.
    const from = getComputedStyle(shade)
    const start = { left: from.left, top: from.top, width: from.width }
    motion.current.slide?.cancel()
    motion.current.draw?.cancel()
    motion.current = {}
    placeIndicator(root, shade, stroke, selected)
    if (previous === null || reducedMotion() || typeof shade.animate !== 'function') {
      // First render and reduced motion: everything in place at once, nothing animates.
      show('drawn')
      return
    }
    // The old underline goes at once; the shadow slides on from wherever it was, then the new stroke draws.
    show('hidden')
    const slide = shade.animate([start, { left: shade.style.left, top: shade.style.top, width: shade.style.width }], { duration: SLIDE_MS, easing: 'ease-in-out' })
    motion.current.slide = slide
    // A cancelled slide (a newer tab change) rejects `finished`, so only the latest slide draws.
    slide.finished.then(() => {
      show('drawing')
      const draw = stroke.animate([{ clipPath: hidden }, { clipPath: drawn }], { duration: DRAW_MS, easing: 'ease-out' })
      motion.current.draw = draw
      draw.finished.then(() => show('drawn'), ignore)
    }, ignore)
  }, [value, selected])

  // Unmounting stops any motion still running.
  useLayoutEffect(() => () => { motion.current.slide?.cancel(); motion.current.draw?.cancel() }, [])

  // Layout changes (viewport width, late fonts) move the decoration without replaying the animation;
  // a running slide completes at once so that its stale end point does not linger.
  useLayoutEffect(() => {
    const root = shadow.current?.parentElement
    if (!root || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (!shadow.current || !line.current) return
      motion.current.slide?.finish()
      placeIndicator(root, shadow.current, line.current, selected)
    })
    observer.observe(root)
    // An inline label reports no size of its own, so its cell is observed as well.
    root.querySelectorAll(`[${INK_LABEL}]`).forEach(label => {
      observer.observe(label)
      if (label.parentElement && label.parentElement !== root) observer.observe(label.parentElement)
    })
    return () => observer.disconnect()
  }, [selected])

  return <>
    <Box ref={shadow} aria-hidden data-ink-shadow="" sx={theme => ({
      position: 'absolute', zIndex: -1, pointerEvents: 'none',
      // Soft, edgeless ink pressed into the paper around the word.
      background: `radial-gradient(closest-side, ${alpha(theme.palette.parchment.ink, 0.24)}, ${alpha(theme.palette.parchment.ink, 0.15)} 45%, ${alpha(theme.palette.parchment.ink, 0.05)} 75%, transparent)`,
      '@media (forced-colors: active)': { display: 'none' },
    })} />
    <Box ref={line} aria-hidden data-ink-underline="" sx={theme => ({
      position: 'absolute', height: 6, pointerEvents: 'none',
      bgcolor: theme.palette.parchment.ink,
      mask: `url("${inkUnderline}") center / 100% 100% no-repeat`,
      '@media (forced-colors: active)': {
        // An important declaration outranks the draw animation: the system-color line stays solid.
        mask: 'none', height: 2, bgcolor: 'CanvasText', clipPath: 'none !important',
      },
    })} />
  </>
}
