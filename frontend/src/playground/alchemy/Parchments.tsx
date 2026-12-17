import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { ManaFilter } from '../manaData'

type Hold = { id: number; x: number; y: number; moved: boolean; began: number }
const choices = ['all', '2', '3', '4', '5', '6'] as const

export function Parchments({ filter, choose }: { filter: ManaFilter; choose: (value: ManaFilter) => void }) {
  const target = useRef<HTMLDivElement>(null)
  const hold = useRef<Hold | null>(null)
  const [held, setHeld] = useState<ManaFilter>()
  const [over, setOver] = useState(false)

  function cancel() {
    hold.current = null
    setHeld(undefined)
    setOver(false)
  }
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') cancel()
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('blur', cancel)
    window.addEventListener('resize', cancel)
    document.addEventListener('visibilitychange', cancel)
    return () => {
      window.removeEventListener('keydown', escape)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('resize', cancel)
      document.removeEventListener('visibilitychange', cancel)
    }
  }, [])

  function inside(e: PointerEvent) {
    const rect = target.current!.getBoundingClientRect()
    return Math.hypot(e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2) <= rect.width / 2
  }

  function lift(e: PointerEvent<HTMLButtonElement>, value: ManaFilter) {
    if (hold.current || e.button !== 0 || !e.isPrimary) return
    e.currentTarget.setPointerCapture(e.pointerId)
    e.currentTarget.style.removeProperty('--dx')
    e.currentTarget.style.removeProperty('--dy')
    hold.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, began: e.timeStamp }
    setHeld(value)
  }

  function move(e: PointerEvent<HTMLButtonElement>) {
    const drag = hold.current
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y
    if (Math.hypot(dx, dy) > 7) drag.moved = true
    e.currentTarget.style.setProperty('--dx', dx + 'px')
    e.currentTarget.style.setProperty('--dy', dy + 'px')
    setOver(inside(e))
  }

  return (
    <div className="alc-desk" data-holding={!!held}>
      <div className="alc-target" aria-hidden="true" ref={target} data-over={over}>
        <span>{over ? 'Loslassen' : 'Hier ablegen'}</span>
        <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth=".7">
          <circle cx="50" cy="50" r="48" />
          <circle cx="50" cy="50" r="44" strokeDasharray="1 3" />
          <circle cx="50" cy="50" r="40" />
          <path d="M50 3 91 73H9ZM50 97 91 27H9Z" />
          <circle cx="50" cy="50" r="23" />
        </svg>
      </div>
      <h2>Spielerzahl</h2>
      <div className="alc-papers" role="group" aria-label="Spielerzahl">
        {choices.map((value, i) => (
          <button key={value} aria-label={value === 'all' ? 'Alle Spielerzahlen' : value + ' Spieler'}
            aria-pressed={filter === value} data-held={held === value}
            style={{ '--tilt': [-7, 3, -4, 5, -2, 6][i] + 'deg' } as CSSProperties}
            onPointerDown={e => lift(e, value)}
            onPointerMove={move}
            onPointerUp={e => {
              const drag = hold.current
              if (drag?.id !== e.pointerId) return
              const tap = e.timeStamp - drag.began < 350 && !drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 7
              if (tap || inside(e)) choose(value)
              cancel()
            }}
            onPointerCancel={e => { if (hold.current?.id === e.pointerId) cancel() }}
            onLostPointerCapture={e => { if (hold.current?.id === e.pointerId) cancel() }}
            onContextMenu={e => e.preventDefault()}
            onClick={e => { if (e.detail === 0) { cancel(); choose(value) } }}
          >
            <span className="alc-note">
              <span>{value === 'all' ? 'Alle' : value}</span>
              {filter === value && <i aria-hidden="true">✦</i>}
            </span>
          </button>
        ))}
      </div>
      <p>{held ? 'Zum Abbrechen zurücklegen' : 'Pergament hochziehen oder antippen'}</p>
    </div>
  )
}
