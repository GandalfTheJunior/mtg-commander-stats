import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Color } from './data'
export const pct = (v: number) => `${Math.round(v)}\u00a0%`
/** Names the leading seat or placement, or all of them on a tie. */
export const places = (ids: (string | number)[]) =>
  `Platz ${ids.length > 1 ? `${ids.slice(0, -1).join(', ')} und ${ids.at(-1)}` : ids[0]}`
export const pct1 = (v: number) =>
  `${v.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}\u00a0%`
export const of = (w: number, g: number) => `${w} von ${g}`
export const points = (rate: number, fair: number) => {
  const d = Math.round(rate) - Math.round(fair)
  return d === 0 ? 'genau fair' : `${d > 0 ? '+' : '−'}${Math.abs(d)} Punkte`
}
export const hm = (m: number) => {
  const t = Math.round(m),
    h = Math.floor(t / 60)
  return h ? `${h}\u00a0Std.\u00a0${t % 60}\u00a0Min.` : `${t}\u00a0Min.`
}
export const scaleMax = (values: number[]) => Math.max(30, Math.ceil((Math.max(0, ...values) + 1) / 10) * 10)

/** Win-rate bar on a shared zero-based scale, with a tick at the fair share. */
export function Bar({ rate, fair, max, tone }: { rate: number; fair: number; max: number; tone?: Color }) {
  return (
    <span className="bar" aria-hidden="true">
      <i
        className={`fill ${tone ? 'mana' : rate >= fair ? 'over' : 'under'}`}
        style={{ width: `${(100 * rate) / max}%`, ...(tone && { background: `var(--m${tone})` }) }}
      />
      <b className="tick" style={{ left: `${(100 * fair) / max}%` }} />
    </span>
  )
}
export const Key = ({ mana = false }: { mana?: boolean }) => (
  <p className="key">
    {!mana && (
      <>
        <span>
          <i className="sw over" />
          über fair
        </span>
        <span>
          <i className="sw under" />
          unter fair
        </span>
      </>
    )}
    <span>
      <i className="sw tick" />
      fairer Anteil
    </span>
  </p>
)

export type Col = { id: string; label: string; value: number; text: string; sub: string; tone?: 'over' | 'under' }
/** Upright columns; the optional line marks the fair share. */
export function Columns({
  cols,
  fair,
  max,
  height = 150,
  label,
}: {
  cols: Col[]
  fair?: number
  max: number
  height?: number
  label: string
}) {
  return (
    <div
      className="cols"
      role="img"
      aria-label={`${label}: ${cols.map(c => `${c.label} ${c.text}, ${c.sub}`).join('; ')}`}
    >
      <div className="colplot" style={{ height }}>
        {cols.map(c => (
          <div className="col" key={c.id}>
            <i className={`fill ${c.tone ?? 'over'}`} style={{ height: `${(100 * c.value) / max}%` }}>
              {fair === undefined && <em>{c.text}</em>}
            </i>
          </div>
        ))}
        {fair !== undefined && <b className="fairline" style={{ bottom: `${(100 * fair) / max}%` }} />}
      </div>
      <div className="colnames">
        {cols.map(c => (
          <span key={c.id}>
            <b>{c.label}</b>
            {fair !== undefined && <strong>{c.text}</strong>}
            {c.sub}
          </span>
        ))}
      </div>
    </div>
  )
}

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null),
    [w, set] = useState(320)
  useLayoutEffect(() => {
    const el = ref.current!
    const ro = new ResizeObserver(() => set(el.clientWidth))
    ro.observe(el)
    set(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}
export type Line = { id: string; name: string; main: boolean; points: { x: number; y: number; note: string }[] }
/** Running win rate over time: one player in the accent, the group as context. Drag or use arrow keys to read a value. */
export function Course({
  lines,
  fair,
  max,
  months,
}: {
  lines: Line[]
  fair: number
  max: number
  months: { x: number; label: string }[]
}) {
  const [ref, w] = useWidth<HTMLDivElement>(),
    H = 190,
    L = 40,
    R = 10,
    T = 12,
    B = 26
  const main = lines.find(l => l.main)!,
    last = main.points.length - 1
  const [pick, setPick] = useState<number | null>(null),
    i = Math.min(pick ?? last, last),
    p = main.points[i]
  const x = (v: number) => L + v * (w - L - R),
    y = (v: number) => T + (1 - v / max) * (H - T - B)
  const path = (l: Line) => l.points.map((q, n) => `${n ? 'L' : 'M'}${x(q.x).toFixed(1)} ${y(q.y).toFixed(1)}`).join('')
  const near = (clientX: number, box: DOMRect) => {
    const v = (clientX - box.left - L) / (w - L - R)
    setPick(main.points.reduce((b, q, n) => (Math.abs(q.x - v) < Math.abs(main.points[b].x - v) ? n : b), 0))
  }
  if (!p) return null
  return (
    <div className="course">
      <p className="readout" aria-live="polite">
        <strong>{pct(p.y)}</strong> {p.note}
      </p>
      <div
        ref={ref}
        className="plot"
        tabIndex={0}
        role="slider"
        aria-label={`Verlauf der Siegrate von ${main.name}`}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={i}
        aria-valuetext={`${pct(p.y)}, ${p.note}`}
        onPointerDown={e => near(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerMove={e => near(e.clientX, e.currentTarget.getBoundingClientRect())}
        onKeyDown={e => {
          const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
          if (d) {
            e.preventDefault()
            setPick(Math.max(0, Math.min(last, i + d)))
          }
        }}
      >
        <svg width={w} height={H} aria-hidden="true">
          {[0, max / 2, max].map(v => (
            <g key={v}>
              <line x1={L} x2={w - R} y1={y(v)} y2={y(v)} className="grid" />
              <text x={L - 6} y={y(v) + 4} textAnchor="end">
                {v} %
              </text>
            </g>
          ))}
          {months.map(m => (
            <text key={m.label} x={x(m.x)} y={H - 6} textAnchor="middle">
              {m.label}
            </text>
          ))}
          {lines
            .filter(l => !l.main)
            .map(l => (
              <path key={l.id} d={path(l)} className="other" />
            ))}
          <line x1={L} x2={w - R} y1={y(fair)} y2={y(fair)} className="fair" />
          <path d={path(main)} className="main" />
          <line x1={x(p.x)} x2={x(p.x)} y1={T} y2={H - B} className="cross" />
          <circle cx={x(p.x)} cy={y(p.y)} r={5.5} className="dot" />
        </svg>
      </div>
      <p className="key">
        <span>
          <i className="sw line over" />
          {main.name}
        </span>
        {lines.length > 1 && (
          <span>
            <i className="sw line under" />
            übrige Runde
          </span>
        )}
        <span>
          <i className="sw tick flat" />
          fairer Anteil
        </span>
      </p>
    </div>
  )
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            {head.map(h => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) =>
                j ? (
                  <td key={j}>{c}</td>
                ) : (
                  <th key={j} scope="row">
                    {c}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
