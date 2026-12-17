import { useLayoutEffect, useRef } from 'react'
import { startLandingClock } from '../landingClock'
import { manaColors, manaDataset, type ManaFilter } from '../manaData'

import { sparks } from './sparks'

const duration = 1320
const clamp = (x: number) => Math.min(1, Math.max(0, x))

// The bowl runs from y=40 to 126. Use the same linear scale on every flask.
function mixture(flask: SVGSVGElement) {
  const [body, surface, eddy] = flask.querySelectorAll('.alc-liquid path')
  const bubbles = flask.querySelectorAll('.alc-fizz circle')
  return (percent: number, time: number, energy: number) => {
    const y = 126 - percent * .86
    const wave = Math.sin(time / 53) * energy * 19 + 2
    const swell = Math.min(126 - y, 3 + energy * 4)
    const crest = `M14 ${y} C38 ${y - wave} 78 ${y + wave} 106 ${y}`
    body.setAttribute('d', crest + 'V129H14Z')
    surface.setAttribute('d', crest + `Q60 ${y + swell * 2} 14 ${y}Z`)
    eddy.setAttribute('d', `M17 ${y + 6} Q50 ${y + 16 + wave} 104 ${y + 5}`)
    bubbles.forEach((bubble, i) => {
      const progress = (i * .27 + time / (420 + (i % 5) * 70)) % 1
      const rise = progress * (126 - y + energy * 35)
      const drift = Math.sin(6 * progress + i) * energy * 11
      bubble.setAttribute('transform', `translate(${drift} ${-rise})`)
      bubble.setAttribute('opacity', String(Math.sin(Math.PI * progress) * (.55 + .45 * energy)))
    })
    flask.dataset.empty = String(percent <= 0)
    flask.style.setProperty('--energy', String(energy))
  }
}

export function useBrewing(filter: ManaFilter, batch: number) {
  const cabinet = useRef<HTMLDivElement>(null)
  const current = useRef<number[]>([])
  useLayoutEffect(() => {
    const root = cabinet.current!
    const rows = manaDataset(filter)
    const paint = Array.from(root.querySelectorAll<SVGSVGElement>('.alc-flask'), mixture)
    const targets = manaColors.map(color => rows.find(row => row.color === color)!.winRatePercent ?? 0)
    const start = current.current.slice()
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    function settle() {
      root.dataset.brewing = 'false'
      current.current = targets
      paint.forEach((update, i) => update(targets[i], 0, 0))
    }
    if (!batch || reduced.matches || document.hidden) {
      settle()
      return
    }

    const trace = sparks(root)
    root.dataset.brewing = 'true'
    const stop = startLandingClock(elapsed => {
      if (elapsed >= duration) {
        settle()
        return false
      }
      trace?.(elapsed)
      paint.forEach((update, i) => {
        // A short surge, then a damped wave as each mixture settles.
        const t = clamp((elapsed - (5 - i) * 42) / (duration - 210))
        const energy = Math.sin(Math.PI * t) ** 2
        const level = start[i] + (targets[i] - start[i]) * t * t * (3 - 2 * t)
        current.current[i] = Math.min(100, level + 19 * energy)
        update(current.current[i], elapsed + i * 87, energy)
      })
      return true
    })
    function check() {
      if (document.hidden || reduced.matches) {
        stop()
        settle()
      }
    }
    document.addEventListener('visibilitychange', check)
    reduced.addEventListener('change', check)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', check)
      reduced.removeEventListener('change', check)
    }
  }, [filter, batch])
  return cabinet
}
