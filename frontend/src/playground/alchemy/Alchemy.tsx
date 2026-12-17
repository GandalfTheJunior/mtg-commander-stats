import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { ManaStatistics } from '../../features/statistics/api'
import { ParchmentCard } from '../../shared/ui/ParchmentCard'
import { appTheme } from '../../theme/theme'
import { useFeedback } from '../astrolabe/useFeedback'
import { startLandingClock } from '../landingClock'
import { manaColors, manaDataset, manaNames, manaPercent, type ManaFilter } from '../manaData'
import { brewDurations, brewFrame, defaultDuration, leaders, levelsOf, phases, potionColor, type BrewFrame } from './brew'
import { mouth, scene, streamPath, vialX } from './geometry'
import { FlaskIcon, LabBack, LabFront, RuneCircle } from './LabArt'
import { createCurrents, type CurrentsState } from './currents'
import { createBloop } from './sound'
import './alchemy.css'

type Color = ManaStatistics['color']
const filters: ManaFilter[] = ['all', '2', '3', '4', '5', '6']
const filterLabel = (filter: ManaFilter) => (filter === 'all' ? 'Alle Spielerzahlen' : filter + ' Spieler')
// A loosely scattered desk: rotation (deg) and vertical offset (px) per sheet.
const scatter = [
  [-3.5, 2],
  [2.5, -3],
  [-1.5, 1],
  [3, -2],
  [-2.5, 3],
  [1.8, 0],
]
const rest = (index: number) => `rotate(${scatter[index][0]}deg) translateY(${scatter[index][1]}px)`
// Black ink would vanish on the dark lab; its liquid keeps a violet sheen.
const liquid = (color: Color) => (color === 'B' ? '#6a5577' : appTheme.palette.mana[color])
const clampTilt = (x: number) => Math.max(-14, Math.min(14, x))
const motionOff = () => document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches
const winText = (wins: number) => (wins === 1 ? '1 Sieg' : wins + ' Siege')
const rate = (row: ManaStatistics) => (row.games ? manaPercent(row.winRatePercent!) : '—')
// Vial labels sit close together: a narrow no-break space keeps 33,33 % compact.
const label = (row: ManaStatistics) => rate(row).replace(' %', '\u202f%')
const units = (n: number) => `calc(var(--u) * ${n})`
const swirl = `conic-gradient(${[...manaColors, 'W' as const].map(liquid).join(', ')})`

interface Drag {
  filter: ManaFilter
  index: number
  pointer: number
  sheet: HTMLElement
  startX: number
  startY: number
  lastX: number
  x: number
  y: number
  tilt: number
  lifted: boolean
  over: boolean
}

function Range({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <label className="adjust">
      Brauzeit
      <span>{value} ms</span>
      <input
        type="range"
        min={brewDurations.min}
        max={brewDurations.max}
        step={100}
        value={value}
        aria-label="Brauzeit"
        aria-valuetext={value + ' ms'}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </label>
  )
}

export function Alchemy() {
  const [filter, setFilter] = useState<ManaFilter>('all')
  const [selected, setSelected] = useState<Color>(() => leaders(manaDataset('all'))[0] ?? 'W')
  const [brewing, setBrewing] = useState(false)
  const [brewId, setBrewId] = useState(0)
  const [holding, setHolding] = useState<ManaFilter | null>(null)
  const [over, setOver] = useState(false)
  const [duration, setDuration] = useState(defaultDuration)
  const feedback = useFeedback(createBloop)
  const lab = useRef<HTMLDivElement>(null)
  const vials = useRef<HTMLElement[]>([])
  const counters = useRef<HTMLElement[]>([])
  const streams = useRef<SVGGElement[]>([])
  const sheets = useRef<HTMLElement[]>([])
  const painted = useRef<number[]>(levelsOf(manaDataset('all')))
  const stopClock = useRef<(() => void) | undefined>(undefined)
  const drag = useRef<Drag | null>(null)
  const swallowClick = useRef(false)
  const vialCanvases = useRef<HTMLCanvasElement[]>([])
  const potionCanvas = useRef<HTMLCanvasElement>(null)
  const flow = useRef<CurrentsState>({ levels: [...painted.current, 100], stir: [0, 0, 0, 0, 0, 0, 0], heat: 0 })
  const agitation = useRef(0)
  const currents = useRef<ReturnType<typeof createCurrents> | null>(null)
  const rows = manaDataset(filter)
  const top = leaders(rows)

  function paint(frame: BrewFrame | null, target: ManaStatistics[], start = painted.current) {
    const levels = frame ? frame.levels : levelsOf(target)
    manaColors.forEach((color, i) => {
      const row = target.find((r) => r.color === color)!
      vials.current[i]?.style.setProperty('--level', levels[i].toFixed(2))
      const counter = counters.current[i]
      if (counter) {
        const settled = !frame || frame.done
        counter.textContent =
          settled || (!row.games && frame.drain === 1) ? label(row) : Math.round(levels[i]) + '\u202f%'
        // An emptied vial mid-brew is not a measured zero: its number fades instead.
        const scale = Math.max(1, start[i], row.winRatePercent ?? 0)
        counter.style.opacity = settled ? '' : (0.22 + (0.78 * levels[i]) / scale).toFixed(2)
      }
      const stream = streams.current[i]
      const progress = frame?.streams[i] ?? 0
      if (stream) {
        stream.style.opacity = progress ? '1' : '0'
        // pathLength 100 with one 26-unit dash: travel forwards to fill, backwards to drain.
        stream.style.setProperty('--offset', String(progress > 0 ? 26 - 126 * progress : -100 - 126 * progress))
        stream.style.setProperty('--head', progress > 0 ? '24' : '0')
      }
    })
    const heat = frame ? Math.max(frame.heat, 0.6 * frame.dissolve * (1 - frame.drain)) : 0
    lab.current?.style.setProperty('--heat', heat.toFixed(3))
    painted.current = levels
    // Pouring streams shake their vial; the cauldron churns with the brew.
    flow.current = {
      levels: [...levels, 100],
      stir: [...levels.map((_, i) => (frame?.streams[i] ? 1 : 0)), 0],
      heat: Math.max(heat, frame && !frame.done && frame.drain > 0 ? 0.5 : 0, agitation.current),
    }
    if (!frame) currents.current?.still()
  }

  const settle = useEffectEvent(() => {
    if (drag.current?.lifted && motionOff()) putBack(drag.current, false)
    if (!stopClock.current || !motionOff()) return
    stopClock.current()
    stopClock.current = undefined
    sheets.current.forEach((sheet) => sheet.getAnimations?.().forEach((animation) => animation.finish()))
    paint(null, manaDataset(filter))
    setBrewing(false)
    feedback.stop()
  })

  useLayoutEffect(() => {
    paint(null, manaDataset('all'))
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => settle()
    reduced.addEventListener('change', onChange)
    document.addEventListener('visibilitychange', onChange)
    return () => {
      reduced.removeEventListener('change', onChange)
      document.removeEventListener('visibilitychange', onChange)
      stopClock.current?.()
      stopClock.current = undefined
    }
    // Mount only: later paints come from brews.
  }, [])

  // A sheet returning to the desk drops its flight and rematerialises via CSS.
  useLayoutEffect(() => {
    sheets.current.forEach((sheet, i) => {
      if (filters[i] === filter || drag.current?.sheet === sheet) return
      sheet.getAnimations?.().forEach((animation) => {
        if (!('animationName' in animation)) animation.cancel()
      })
      sheet.style.transform = ''
    })
  }, [filter])

  // Shimmering flakes in every vial and on the cauldron's surface.
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined' || !potionCanvas.current) return
    const canvases = [...vialCanvases.current, potionCanvas.current]
    const shimmer = createCurrents(
      canvases.map((canvas, i) => ({
        canvas,
        tint: i < 6 ? liquid(manaColors[i]) : potionColor(manaDataset('all')),
        shape: i < 6 ? 'vial' : 'cauldron',
      })),
      () => flow.current,
    )
    currents.current = shimmer
    let visible = true
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => (visible && !motionOff() ? shimmer.start() : shimmer.stop())
    // Nobody watches flakes that are scrolled away or in a background tab.
    const seen = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      update()
    })
    seen?.observe(lab.current!)
    reduced.addEventListener('change', update)
    document.addEventListener('visibilitychange', update)
    update()
    return () => {
      seen?.disconnect()
      reduced.removeEventListener('change', update)
      document.removeEventListener('visibilitychange', update)
      shimmer.dispose()
      currents.current = null
    }
  }, [])
  useEffect(() => {
    currents.current?.retint(6, potionColor(manaDataset(filter)))
  }, [filter])
  useEffect(() => {
    agitation.current = over ? 0.6 : holding ? 0.3 : 0
    if (!stopClock.current) flow.current = { ...flow.current, heat: agitation.current }
  }, [holding, over])

  const dropHeld = useEffectEvent(() => {
    if (drag.current) putBack(drag.current, !motionOff())
  })
  useEffect(() => {
    const onBlur = () => dropHeld()
    window.addEventListener('blur', onBlur)
    return () => window.removeEventListener('blur', onBlur)
  }, [])

  function mouthPoint() {
    const box = lab.current!.getBoundingClientRect()
    const u = box.width / scene.width
    return { x: box.left + mouth.x * u, y: box.top + (mouth.y - 4) * u, u }
  }
  function overCauldron(x: number, y: number) {
    const m = mouthPoint()
    // Generous ellipse around the mouth: easy to hit with a thumb.
    return ((x - m.x) / (118 * m.u)) ** 2 + ((y - m.y) / (92 * m.u)) ** 2 <= 1
  }

  function brew(next: ManaFilter, sheet: HTMLElement | undefined, from: string, offset = { x: 0, y: 0 }) {
    if (next === filter) return
    const target = manaDataset(next)
    const start = [...painted.current]
    const to = levelsOf(target)
    stopClock.current?.()
    stopClock.current = undefined
    setFilter(next)
    setBrewId((id) => id + 1)
    if (sheet) sheet.style.transform = ''
    feedback.stop()
    if (motionOff()) {
      paint(null, target)
      setBrewing(false)
      return
    }
    if (sheet?.animate) {
      const slot = sheet.parentElement!.getBoundingClientRect()
      const m = mouthPoint()
      const dx = m.x - (slot.left + slot.width / 2)
      const dy = m.y - (slot.top + slot.height / 2)
      sheet.getAnimations().forEach((animation) => animation.cancel())
      sheet.animate(
        [
          { transform: from, opacity: 1 },
          {
            transform: `translate(${(offset.x + dx) / 2}px, ${Math.min(offset.y, dy) - 44}px) rotate(-8deg) scale(.95)`,
            opacity: 1,
            offset: 0.5,
          },
          { transform: `translate(${dx}px, ${dy}px) rotate(160deg) scale(.1)`, opacity: 0 },
        ],
        { duration: duration * phases.dissolve[1], easing: 'cubic-bezier(.4,0,.75,1)', fill: 'forwards' },
      )
    }
    setBrewing(true)
    feedback.play()
    stopClock.current = startLandingClock((elapsed) => {
      const frame = brewFrame(elapsed, duration, start, to)
      paint(frame, target, start)
      if (frame.done) {
        stopClock.current = undefined
        setBrewing(false)
        feedback.play()
      }
      return !frame.done
    })
  }

  function putBack(d: Drag, animate: boolean) {
    drag.current = null
    setHolding(null)
    setOver(false)
    const from = d.sheet.style.transform
    d.sheet.style.transform = ''
    if (animate && d.lifted && d.sheet.animate)
      d.sheet.animate([{ transform: from }, { transform: rest(d.index) }], {
        duration: 300,
        easing: 'cubic-bezier(.2,.9,.3,1.12)',
      })
  }

  function down(e: ReactPointerEvent<HTMLButtonElement>, index: number) {
    swallowClick.current = false
    if (e.button !== 0 || filters[index] === filter || drag.current) return
    const sheet = sheets.current[index]
    e.currentTarget.setPointerCapture?.(e.pointerId)
    sheet.getAnimations?.().forEach((animation) => animation.finish())
    drag.current = {
      filter: filters[index],
      index,
      pointer: e.pointerId,
      sheet,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      x: 0,
      y: 0,
      tilt: scatter[index][0],
      lifted: false,
      over: false,
    }
  }
  function move(e: ReactPointerEvent) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.lifted) {
      // A short activation distance keeps taps as taps.
      if (Math.hypot(dx, dy) < 6) return
      d.lifted = true
      setHolding(d.filter)
    }
    // Paper sways with the hand's sideways speed, then rights itself.
    d.tilt = d.tilt * 0.8 + clampTilt((e.clientX - d.lastX) * 1.4) * 0.2
    d.lastX = e.clientX
    const isOver = overCauldron(e.clientX, e.clientY)
    if (isOver !== d.over) {
      d.over = isOver
      setOver(isOver)
    }
    d.x = dx
    d.y = dy
    if (isOver) {
      // A gentle pull towards the mouth while the circle accepts the sheet.
      const slot = d.sheet.parentElement!.getBoundingClientRect()
      const m = mouthPoint()
      d.x += (m.x - (slot.left + slot.width / 2 + dx)) * 0.22
      d.y += (m.y - (slot.top + slot.height / 2 + dy)) * 0.22
    }
    d.sheet.style.transform = `translate(${d.x}px, ${d.y}px) rotate(${d.tilt.toFixed(2)}deg) scale(1.12)`
  }
  function up(e: ReactPointerEvent) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    if (!d.lifted) {
      drag.current = null
      return
    }
    swallowClick.current = true
    if (d.over) {
      drag.current = null
      setHolding(null)
      setOver(false)
      brew(d.filter, d.sheet, d.sheet.style.transform, { x: d.x, y: d.y })
    } else putBack(d, !motionOff())
  }
  function cancel(e: ReactPointerEvent) {
    if (drag.current?.pointer === e.pointerId) putBack(drag.current, !motionOff())
  }

  const selectedRow = rows.find((row) => row.color === selected)!
  const leading = top.includes(selected)
  return (
    <main className="alchemy-page">
      <section
        className="alchemy"
        aria-label="Alchemie · Beispieldaten"
        style={{ '--brew': duration + 'ms' } as CSSProperties}
        data-brewing={brewing}
        data-holding={holding !== null}
        data-over={over}
      >
        <header className="mast">
          <FlaskIcon />
          <b>Manafarben</b>
          <span>{filterLabel(filter)}</span>
        </header>
        <div className="lab" ref={lab}>
          <LabBack />
          <div
            className="potion"
            aria-hidden="true"
            style={
              {
                '--potion': potionColor(rows),
                left: units(mouth.x - mouth.rx + 9),
                top: units(mouth.y - mouth.ry + 3),
                width: units((mouth.rx - 9) * 2),
                height: units((mouth.ry - 2) * 2),
              } as CSSProperties
            }
          >
            <div className="swirl" style={{ background: swirl }} />
            <canvas className="currents" ref={potionCanvas} />
            {[0, 1, 2, 3].map((i) => (
              <i key={i} className="pop" style={{ left: 18 + i * 19 + '%', '--i': i } as CSSProperties} />
            ))}
          </div>
          <div className="steam" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <i key={i} style={{ '--i': i } as CSSProperties} />
            ))}
            {[0, 1, 2, 3, 4].map((i) => (
              <b key={i} style={{ '--i': i } as CSSProperties} />
            ))}
          </div>
          <div role="group" aria-label="Phiolen" className="vials">
            {manaColors.map((color, i) => {
              const row = rows.find((r) => r.color === color)!
              return (
                <button
                  key={color}
                  className="vial"
                  data-color={color}
                  data-missing={!row.games}
                  aria-pressed={selected === color}
                  aria-label={
                    manaNames[color] +
                    ': ' +
                    (row.games ? rate(row) + ', ' + winText(row.wins) + ' in ' + row.games + ' Spielen' : 'keine Daten')
                  }
                  style={{ left: units(vialX[i] - 28.8), '--liquid': liquid(color) } as CSSProperties}
                  onClick={() => setSelected(color)}
                >
                  <span className="tube" ref={(el) => void (vials.current[i] = el!)}>
                    <span className="fill">
                      <span className="liquid">
                        <canvas className="currents" ref={(el) => void (vialCanvases.current[i] = el!)} />
                      </span>
                    </span>
                    <span className="cork" />
                  </span>
                  {!brewing && top.includes(color) && <span className="leader">✦</span>}
                  <span className="seal" style={{ '--mana': appTheme.palette.mana[color] } as CSSProperties}>
                    {color}
                  </span>
                  <span className="pct" aria-hidden="true" ref={(el) => void (counters.current[i] = el!)}>
                    {label(row)}
                  </span>
                </button>
              )
            })}
          </div>
          <svg className="lab-art streams" aria-hidden="true" viewBox={`0 0 ${scene.width} ${scene.height}`}>
            {manaColors.map((color, i) => (
              <g key={color} ref={(el) => void (streams.current[i] = el!)} style={{ opacity: 0 }}>
                <path d={streamPath(vialX[i])} pathLength={100} stroke={liquid(color)} className="halo" />
                <path d={streamPath(vialX[i])} pathLength={100} stroke={liquid(color)} />
                <path d={streamPath(vialX[i])} pathLength={100} className="head" />
              </g>
            ))}
          </svg>
          <LabFront />
          <div className="tag" aria-hidden="true" key={'tag' + brewId}>
            <ParchmentCard component="span" className="paper">
              <span>{filter === 'all' ? 'Alle' : filter + ' Spieler'}</span>
            </ParchmentCard>
          </div>
          <div className="zone" aria-hidden="true">
            <div className="pillar" />
            <div className="ring">
              <RuneCircle />
            </div>
          </div>
          {brewing && (
            <div className="burst" key={brewId} aria-hidden="true">
              {Array.from({ length: 14 }, (_, i) => (
                <i
                  key={i}
                  style={
                    {
                      '--a': i * 25.7 + (i % 3) * 7 + 'deg',
                      '--d': 34 + ((i * 37) % 30),
                      '--c': liquid(manaColors[i % 6]),
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          )}
        </div>
        <div className="desk">
          <p className="hint" id="alchemy-hint">
            {holding
              ? over
                ? 'Loslassen – der Kessel übernimmt'
                : 'Über den Kessel halten oder zurücklegen'
              : 'Ziehe ein Pergament in den Kessel'}
          </p>
          <div role="group" aria-label="Pergamente" className="sheets">
            {filters.map((value, i) => (
              <button
                key={value}
                className="parchment"
                aria-pressed={value === filter}
                aria-label={value === filter ? filterLabel(value) + ', im Kessel' : filterLabel(value) + ' brauen'}
                aria-describedby="alchemy-hint"
                data-held={holding === value}
                style={
                  {
                    '--rest': rest(i),
                    '--wash': appTheme.palette.parchment.wash,
                    '--wash-pressed': appTheme.palette.parchment.washPressed,
                    '--ink-secondary': appTheme.palette.parchment.inkSecondary,
                  } as CSSProperties
                }
                onPointerDown={(e) => down(e, i)}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={cancel}
                onLostPointerCapture={cancel}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && drag.current) putBack(drag.current, !motionOff())
                }}
                onClick={() => {
                  if (swallowClick.current) {
                    swallowClick.current = false
                    return
                  }
                  brew(value, sheets.current[i], rest(i))
                }}
              >
                <span className="sheet" ref={(el) => void (sheets.current[i] = el!)}>
                  <span className="shadow" />
                  {/* The approved compact parchment sheet of the list cards (#415), without the rolled edge. */}
                  <ParchmentCard component="span" className="paper">
                    <i className="wash" />
                    <b>{value === 'all' ? 'Alle' : value}</b>
                    <small>{value === 'all' ? 'Partien' : 'Spieler'}</small>
                  </ParchmentCard>
                </span>
              </button>
            ))}
          </div>
        </div>
        <details className="brief">
          <summary>
            <span>
              <small>
                ✦ {filterLabel(filter)} · {manaNames[selected]}
              </small>
              {selectedRow.games
                ? manaNames[selected] + ' · ' + rate(selectedRow) + (leading ? ' – stärkste Farbe' : '')
                : 'Keine Partien mit ' + manaNames[selected]}
              <em>
                {selectedRow.games
                  ? winText(selectedRow.wins) + ' in ' + selectedRow.games + ' Spielen'
                  : 'Diese Phiole bleibt verkorkt.'}
              </em>
            </span>
            <svg width="17" height="17" aria-hidden="true" viewBox="0 0 20 20">
              <path d="m4 7 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </summary>
          <ol className="recipe" aria-label="Rezeptur nach Siegrate">
            {rows.map((row) => (
              <li key={row.color}>
                <i style={{ '--mana': appTheme.palette.mana[row.color] } as CSSProperties} aria-hidden="true" />
                {manaNames[row.color]}
                <span>
                  <b>{row.games ? rate(row) : 'Keine Daten'}</b>
                  {row.games > 0 && winText(row.wins) + ' in ' + row.games + ' Spielen'}
                </span>
              </li>
            ))}
          </ol>
          <p className="note">
            Mehrfarbige Decks zählen bei jeder ihrer Farben mit, daher ergeben die Prozente zusammen nicht 100 %.
          </p>
        </details>
        <p role="status" className="sr">
          {filterLabel(filter)}: Trank gebraut.{' '}
          {top.length ? top.map((c) => manaNames[c]).join(' und ') + ' führt mit ' + rate(rows.find((r) => r.color === top[0])!) + '.' : ''}
        </p>
        <details className="tuning">
          <summary>
            Alchemie einstellen <span>{duration} ms</span>
          </summary>
          <Range value={duration} onChange={setDuration} />
          {feedback.canPlay ? (
            <label>
              <input type="checkbox" checked={feedback.sound} onChange={(e) => feedback.toggleSound(e.target.checked)} />{' '}
              Blubbern beim Einlegen
            </label>
          ) : (
            <p>Ton ist in diesem Browser nicht verfügbar.</p>
          )}
          {feedback.canPulse ? (
            <label>
              <input type="checkbox" checked={feedback.pulse} onChange={(e) => feedback.togglePulse(e.target.checked)} />{' '}
              Kurzer Vibrationsimpuls
            </label>
          ) : (
            <p>Vibration ist in diesem Browser nicht verfügbar.</p>
          )}
          <button
            onClick={() => {
              setDuration(defaultDuration)
              feedback.toggleSound(false)
              feedback.togglePulse(false)
            }}
          >
            Auf Standard zurücksetzen
          </button>
        </details>
        <footer>Beispieldaten · Bewegungstest</footer>
      </section>
    </main>
  )
}
