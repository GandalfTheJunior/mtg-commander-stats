import { keyframes } from '@emotion/react'
import { useMediaQuery } from '@mui/material'
import { useLayoutEffect, useRef } from 'react'

const soak = keyframes({
  from: { opacity: 1, filter: 'blur(0)', maskPosition: '0% 0' },
  '43%': { opacity: 0.6, filter: 'blur(.6px)' },
  to: { opacity: 0, filter: 'blur(3px)', maskPosition: '100% 0' },
})
const ink = keyframes({
  from: { opacity: 0, filter: 'blur(1.8px)', maskPosition: '100% 0' },
  '48%': { opacity: 1 },
  to: { opacity: 1, filter: 'blur(0)', maskPosition: '0% 0' },
})
const marks = ':is([data-ink], .MuiListItemButton-root, .MuiDialogContent-root > :not(.MuiList-root))'

// The same rules apply in reverse. Rows that arrive during the turn join the
// reveal, and the end of the flight always releases the whole list together.
export const turningSx = {
  pointerEvents: 'none',
  '& [data-page]': { visibility: 'visible' },
  '& [inert] .MuiDialogContent-root': { borderColor: 'transparent' },
  '& [data-chosen] :is([data-name], [data-medallion])': { visibility: 'hidden' },
  [`& ${marks}`]: {
    maskImage: 'linear-gradient(105deg, black 38%, transparent 58%)', maskSize: '300% 100%',
    '&:nth-of-type(even)': { maskImage: 'linear-gradient(72deg, black 39%, transparent 61%)' },
  },
  [`& [inert] ${marks}`]: { animation: `${soak} 145ms ease-in var(--ink-offset) both` },
  [`& [data-page]:not([inert]) ${marks}`]: {
    animation: `${ink} 155ms ease-out calc(95ms + var(--ink-offset)) both`,
    '&.MuiListItemButton-root': {
      animationDelay: 'calc(155ms + var(--ink-offset))',
      ...Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`&:nth-of-type(${i + 1})`, { animationDelay: `calc(${95 + i * 12}ms + var(--ink-offset))` }])),
    },
  },
  '& [data-page="deck"] :is([data-name], [data-medallion])': { position: 'relative', zIndex: 1 },
} as const

/** #550: both pages remain laid out, including the actual filtered, scrolled member row.
 * Transform the heading itself between the two layouts. No duplicate text or interactive copies. */
export function usePickerTransition(deck: boolean, turnAt: number | undefined, open: boolean, onReturned: () => void) {
  const pages = useRef<HTMLDivElement>(null)
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const previous = useRef(deck)
  useLayoutEffect(() => {
    const changed = previous.current !== deck
    previous.current = deck
    const root = pages.current
    if (!open || !root || turnAt === undefined) return
    if (!changed) {
      if (!deck && reduced) onReturned()
      return
    }
    const row = root.querySelector<HTMLElement>('[data-chosen]')
    const page = root.querySelector<HTMLElement>('[data-page="deck"]')
    if (!row || !page) return
    const title = page.querySelector('h3')!
    const focus = deck ? title : row
    focus.focus({ preventScroll: true })
    if (reduced || !root.animate) {
      if (!deck) onReturned()
      return
    }

    // Start from the activation on the document timeline. Rendering the seat and
    // laying out a large list must not add another delay to the input guard.
    const animations: Animation[] = []
    function play(element: Element, frames: Keyframe[], duration: number, delay = 0) {
      const animation = element.animate(frames, { duration, delay, fill: 'both', easing: 'ease-out' })
      animations.push(animation)
      return animation
    }
    const bounds = root.getBoundingClientRect()
    const badge = row.querySelector('[data-medallion]')!.getBoundingClientRect()
    const end = page.querySelector('[data-medallion]')!.getBoundingClientRect()
    const x = badge.left + badge.width / 2 - bounds.left
    const y = badge.top + badge.height / 2 - bounds.top
    const dx = end.left - badge.left
    const dy = end.top - badge.top
    const flight = (selector: string) => {
      const source = row.querySelector(selector)!
      const target = page.querySelector(selector)!
      const from = source.getBoundingClientRect(), to = target.getBoundingClientRect()
      const scale = parseFloat(getComputedStyle(source).fontSize) / parseFloat(getComputedStyle(target).fontSize)
      const frames = [
        { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})`, color: getComputedStyle(source).color },
        { transform: 'none', color: getComputedStyle(target).color },
      ]
      const animation = target.animate(frames, { duration: 310, direction: deck ? 'normal' : 'reverse', easing: 'cubic-bezier(.27,.02,.15,1)' })
      animations.push(animation)
      return animation
    }
    const moving = flight('[data-medallion]')
    flight('[data-name]')
    root.style.setProperty('--ink-offset', `${turnAt - performance.now()}ms`)
    root.setAttribute('data-turning', '')
    const divider = page.querySelector('[data-divider]')!
    const draw = [{ transform: 'scaleX(0)', opacity: 0 }, { transform: 'scaleX(1)', opacity: 1 }]
    play(divider, deck ? draw : draw.reverse(), deck ? 210 : 145, deck ? 95 : 0)
    if (deck) play(divider.querySelector('circle')!, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], 200, 110)
    const trail = root.querySelector('[data-trail]')!
    const path = trail.querySelector('path')!
    path.setAttribute('d', `M${x} ${y} q${dx * .27 - 14} ${dy * .45} ${dx} ${dy}`)
    play(path, [{ strokeDashoffset: deck ? 1 : -1, opacity: 0 }, { strokeDashoffset: 0, opacity: 1 },
      { strokeDashoffset: deck ? -1 : 1, opacity: 0 }], 303)
    trail.querySelectorAll('circle').forEach((fleck, i) => {
      const t = (i + 1) / 11
      fleck.setAttribute('cx', String(x + dx * t + Math.sin(i * 37) * 13))
      fleck.setAttribute('cy', String(y + dy * t))
      play(fleck, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0, transform: 'translate(6px,-10px)' }], 165, 140 * (deck ? t : 1 - t))
    })
    for (const animation of animations) animation.startTime = turnAt
    const finish = () => {
      root.removeAttribute('data-turning')
      if (!deck) onReturned()
    }
    moving.onfinish = finish
    moving.oncancel = finish
    return () => {
      moving.onfinish = moving.oncancel = null
      animations.forEach(animation => animation.cancel())
      root.removeAttribute('data-turning')
    }
  }, [deck, turnAt, open, reduced, onReturned])
  return pages
}
