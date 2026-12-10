import { useLayoutEffect, useRef } from 'react'
import Box from '@mui/material/Box'
import { alpha } from '@mui/material/styles'
import inkUnderline from './ink-underline.svg'

/** The shadow slides as long as MUI's own tab indicator did (`transitions.duration.standard`). */
export const SLIDE_MS = 300
export const DRAW_MS = 400
/** Extra wait before drawing anyway when the slide's end event never arrives. */
export const LOST_SLIDE_MS = 700
/** How far the shadow fades out beyond the word on each side, within the tab's own cell. */
const SHADOW_SPREAD_X = 22
const SHADOW_SPREAD_Y = 12
/** Marks the label text inside each tab, so shadow and underline follow the word rather than the cell. */
const INK_LABEL = 'data-ink-label'

const hidden = 'inset(0 100% 0 0)'
const drawn = 'inset(0 0 0 0)'
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** Places the shadow around and the underline under the selected tab's word, relative to `root`. */
function placeIndicator(root: HTMLElement, shade: HTMLElement, stroke: HTMLElement, slide: boolean) {
  const tab = root.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
  const label = tab?.querySelector<HTMLElement>(`[${INK_LABEL}]`)
  if (!tab || !label) return
  const base = root.getBoundingClientRect()
  const cell = tab.getBoundingClientRect()
  const word = label.getBoundingClientRect()
  // The shadow never reaches past its own tab cell, so it stays clear of the neighboring labels.
  const left = Math.max(cell.left, word.left - SHADOW_SPREAD_X)
  const right = Math.min(cell.right, word.right + SHADOW_SPREAD_X)
  shade.style.transition = slide ? `left ${SLIDE_MS}ms ease-in-out, width ${SLIDE_MS}ms ease-in-out` : 'none'
  Object.assign(shade.style, {
    left: `${left - base.left}px`, width: `${right - left}px`,
    top: `${word.top - base.top - SHADOW_SPREAD_Y}px`, height: `${word.height + 2 * SHADOW_SPREAD_Y}px`,
  })
  Object.assign(stroke.style, { left: `${word.left - base.left}px`, width: `${word.width}px`, top: `${word.bottom - base.top + 1}px` })
}

/**
 * Selected-tab decoration of the playgroup tabs (#461): a soft ink shadow around the word that slides
 * to the new tab, then a quill underline that draws from left to right under the word. Purely
 * decorative; the tabs keep their own semantics and focus outline. Render it next to the MUI `Tabs`
 * inside a positioned parent that isolates its stacking, and wrap each label's text in a `data-ink-label` span.
 */
export function InkTabIndicator({ value }: { value: string }) {
  const shadow = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLDivElement>(null)
  const shownValue = useRef<string | null>(null)
  const timers = useRef<number[]>([])

  useLayoutEffect(() => {
    const shade = shadow.current
    const stroke = line.current
    const root = shade?.parentElement
    if (!root || !shade || !stroke) return
    const place = (slide: boolean) => placeIndicator(root, shade, stroke, slide)
    const clear = () => { timers.current.forEach(timer => window.clearTimeout(timer)); timers.current = [] }
    const show = (phase: 'hidden' | 'drawing' | 'drawn') => {
      stroke.dataset.phase = phase
      stroke.style.transition = phase === 'drawing' ? `clip-path ${DRAW_MS}ms ease-out` : 'none'
      stroke.style.clipPath = phase === 'hidden' ? hidden : drawn
    }

    const previous = shownValue.current
    shownValue.current = value
    clear()
    let sliding = false
    let frame = 0
    const draw = () => {
      clear()
      shade.removeEventListener('transitionrun', started)
      shade.removeEventListener('transitionend', arrived)
      show('drawing')
      timers.current.push(window.setTimeout(() => show('drawn'), DRAW_MS))
    }
    // The stroke waits for this slide's own end, not a timer: a busy browser can start the slide late.
    // An end event that belongs to an earlier, retargeted slide arrives before this slide has run, and
    // Chromium can end a slide early with no time elapsed and then run it again: only a full slide counts.
    function started(event: TransitionEvent) { if (event.propertyName === 'left') sliding = true }
    function arrived(event: TransitionEvent) {
      if (event.propertyName === 'left' && sliding && event.elapsedTime * 1000 >= SLIDE_MS - 1) draw()
    }
    if (previous === null || reducedMotion()) {
      // First render and reduced motion: everything in place at once, nothing animates.
      place(false)
      show('drawn')
    } else if (previous !== value) {
      // The old underline goes at once; the shadow slides on from wherever it is, then the new stroke draws.
      show('hidden')
      shade.addEventListener('transitionrun', started)
      shade.addEventListener('transitionend', arrived)
      // The slide starts in the next frame, after the new tab's own rendering: started within that busy task,
      // the transition would already be mostly over by the time the page is painted again.
      frame = window.requestAnimationFrame(() => {
        place(true)
        // Fallback when no slide can run, as without a rendered shadow under forced colors, or its end is lost.
        timers.current.push(window.setTimeout(draw, shade.getClientRects().length === 0 ? SLIDE_MS : SLIDE_MS + LOST_SLIDE_MS))
      })
    }
    return () => {
      window.cancelAnimationFrame(frame)
      clear()
      shade.removeEventListener('transitionrun', started)
      shade.removeEventListener('transitionend', arrived)
    }
  }, [value])

  // Layout changes (viewport width, late fonts) move the decoration without replaying the animation.
  useLayoutEffect(() => {
    const root = shadow.current?.parentElement
    if (!root || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (shadow.current && line.current) placeIndicator(root, shadow.current, line.current, false)
    })
    observer.observe(root)
    root.querySelectorAll(`[${INK_LABEL}]`).forEach(label => observer.observe(label))
    return () => observer.disconnect()
  }, [])

  return <>
    <Box ref={shadow} aria-hidden data-ink-shadow="" sx={theme => ({
      position: 'absolute', zIndex: -1, pointerEvents: 'none',
      // Soft, edgeless ink pressed into the paper around the word.
      background: `radial-gradient(closest-side, ${alpha(theme.palette.parchment.ink, 0.24)}, ${alpha(theme.palette.parchment.ink, 0.15)} 45%, ${alpha(theme.palette.parchment.ink, 0.05)} 75%, transparent)`,
      '@media (prefers-reduced-motion: reduce)': { transition: 'none !important' },
      '@media (forced-colors: active)': { display: 'none' },
    })} />
    <Box ref={line} aria-hidden data-ink-underline="" sx={theme => ({
      position: 'absolute', height: 6, pointerEvents: 'none',
      bgcolor: theme.palette.parchment.ink,
      mask: `url("${inkUnderline}") center / 100% 100% no-repeat`,
      '@media (prefers-reduced-motion: reduce)': { transition: 'none !important' },
      '@media (forced-colors: active)': {
        mask: 'none', height: 2, bgcolor: 'CanvasText', clipPath: 'none !important', transition: 'none !important',
      },
    })} />
  </>
}
