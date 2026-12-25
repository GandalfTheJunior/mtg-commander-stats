import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { ParchmentSheet } from '@app/shared/ui/ParchmentSheet'
import { ParchmentCard } from '@app/shared/ui/ParchmentCard'
import cards from './cards.json'
import { byId, decks, type Color, type Deck, type Filter } from './data'
/** Card art stays with Scryfall and is loaded at runtime; it is not stored in the repository. */
export const artUrl = (id: string) => (cards as Record<string, { art: string }>)[id].art
export type Nav = {
  go: (route: string) => void
  back: (fallback: string) => void
  filter: Filter
  setFilter: (f: Filter) => void
  toast: (text: string) => void
}
export const NavContext = createContext<Nav>(null!)
export const useNav = () => useContext(NavContext)

/** Statistics surface: the app's parchment sheet with a lighter, calmer reading area. */
export function Panel({
  children,
  label,
  className = '',
}: {
  children: ReactNode
  label?: string
  className?: string
}) {
  return (
    <div className="panel paper">
      <ParchmentSheet>
        <span className="calm" aria-hidden="true" />
        <section className={`body ${className}`} aria-label={label}>
          {children}
        </section>
      </ParchmentSheet>
    </div>
  )
}
/** Everything outside the statistics keeps the approved parchment. */
export const Sheet = ({ children, compact }: { children: ReactNode; compact?: boolean }) => (
  <div className="ink">
    <ParchmentSheet compact={compact}>{children}</ParchmentSheet>
  </div>
)
export const Paper = ({ children }: { children: ReactNode }) => (
  <div className="ink">
    <ParchmentCard>{children}</ParchmentCard>
  </div>
)

export function Ornament() {
  const leaves = <path d="M0 10Q19 9 34 10Q22 4 20 1Q30 1 36 10Q25 19 16 17L28 11Q12 17 7 11Z" />
  return (
    <span className="orn" aria-hidden="true">
      <svg viewBox="0 0 84 20" width="46" height="11" fill="currentColor">
        {leaves}
        <g transform="translate(84 0) scale(-1 1)">{leaves}</g>
        <polygon points="42,2 47,10 42,18 37,10" />
      </svg>
    </span>
  )
}
export function Title({ children, sub, level = 2 }: { children: ReactNode; sub?: ReactNode; level?: 2 | 3 }) {
  const H = `h${level}` as 'h2'
  return (
    <header className="title">
      <H>{children}</H>
      {sub && <p>{sub}</p>}
    </header>
  )
}
export const More = ({ to, children }: { to: string; children: ReactNode }) => {
  const { go } = useNav()
  return (
    <button className="more" onClick={() => go(to)}>
      {children}
      <span aria-hidden="true">›</span>
    </button>
  )
}
export function Back({ to, children }: { to: string; children: ReactNode }) {
  const { back } = useNav()
  return (
    <button className="back" onClick={() => back(to)}>
      <span aria-hidden="true">‹</span>
      {children}
    </button>
  )
}

export function Art({ deck, size = 'm' }: { deck: Deck; size?: 's' | 'm' | 'l' | 'xl' }) {
  return (
    <span className={`art ${size}`} aria-hidden="true">
      {deck.art.map(a => (
        <img key={a} src={artUrl(a)} alt="" />
      ))}
    </span>
  )
}
export const deckOf = (id: string) => byId(decks, id)
export const deckTitle = (d: Deck) => d.commanders.join(' & ')
export const Pip = ({ color, size = 20 }: { color: Color; size?: number }) => (
  <span className={`pip p${color}`} style={{ width: size, height: size, fontSize: size * 0.56 }} aria-hidden="true">
    {color}
  </span>
)
export const colorName: Record<Color, string> = {
  W: 'Weiß',
  U: 'Blau',
  B: 'Schwarz',
  R: 'Rot',
  G: 'Grün',
  C: 'Farblos',
}
export const Pips = ({ deck }: { deck: Deck }) => (
  <span className="pips" role="img" aria-label={`Farben: ${deck.colors.map(c => colorName[c]).join(', ')}`}>
    {deck.colors.map(c => (
      <Pip key={c} color={c} size={18} />
    ))}
  </span>
)
export const Trophy = () => (
  <svg
    className="trophy"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    aria-hidden="true"
  >
    <path d="M7 3h10l-1 8a4 4 0 0 1-8 0L7 3ZM7 5H3v3a4 4 0 0 0 5 4m9-7h4v3a4 4 0 0 1-5 4M12 15v6m-4 0h8" />
  </svg>
)

export function Segments<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string; aria?: string }[]
  onChange: (v: T) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  return (
    <div
      className="seg"
      role="radiogroup"
      aria-label={label}
      ref={box}
      onKeyDown={e => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
        if (!d) return
        e.preventDefault()
        const n = (options.findIndex(o => o.value === value) + d + options.length) % options.length
        onChange(options[n].value)
        ;(box.current!.children[n] as HTMLElement).focus()
      }}
    >
      {options.map(o => (
        <button
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          aria-label={o.aria}
          tabIndex={o.value === value ? 0 : -1}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
export function PlayerCount() {
  const { filter, setFilter } = useNav()
  return (
    <div className="count">
      <span aria-hidden="true">Spieler am Tisch</span>
      <Segments<Filter>
        label="Spieler am Tisch"
        value={filter}
        onChange={setFilter}
        options={([0, 2, 3, 4, 5, 6] as Filter[]).map(n => ({
          value: n,
          label: n ? String(n) : 'Alle',
          aria: n ? `${n} Spieler` : 'Alle Tischgrößen',
        }))}
      />
    </div>
  )
}
export const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('de-DE', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
export const shortDate = (iso: string) => iso.split('-').reverse().join('.')
/** Moves focus to the new screen's heading region on navigation. */
export function useScreenFocus(route: string) {
  const ref = useRef<HTMLElement>(null),
    first = useRef(true)
  useEffect(() => {
    if (first.current) first.current = false
    else ref.current?.focus({ preventScroll: true })
  }, [route])
  return ref
}
