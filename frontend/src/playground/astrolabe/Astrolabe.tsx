import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { GearPlate, Medal, SelectorGear } from './DialArt'
import { createDial, defaults, type Timing } from './motion'
import { sample } from './samples'
import { useFeedback } from './useFeedback'
import './astrolabe.css'

const initialSize = 2
const sizes = [2, 3, 4, 5, 6]
const winText = (wins: number) => (wins === 1 ? '1 Sieg' : wins + ' Siege')

function Range({
  name,
  value,
  min,
  max,
  unit = 'ms',
  onChange,
}: {
  name: string
  value: number
  min: number
  max: number
  unit?: string
  onChange: (n: number) => void
}) {
  return (
    <label className="adjust">
      {name}
      <span>
        {value} {unit}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={5}
        value={value}
        aria-label={name}
        aria-valuetext={value + ' ' + unit}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </label>
  )
}

function Tuning({
  timing,
  change,
  feedback,
}: {
  timing: Timing
  change: (timing: Timing) => void
  feedback: ReturnType<typeof useFeedback>
}) {
  const controls = [
    ['rotation', 'Drehung', 100, 500],
    ['travel', 'Aus- und Einfahren', 100, 400],
    ['pause', 'Pause', 0, 300],
    ['recoil', 'Rückstoß', 0, 120],
  ] as const
  return (
    <details className="tuning">
      <summary>
        Mechanik einstellen <span>{timing.rotation + timing.travel + timing.pause} ms pro Platz</span>
      </summary>
      {controls.map(([key, name, min, max]) => (
        <Range
          key={key}
          name={name}
          min={min}
          max={max}
          unit={key === 'recoil' ? '%' : 'ms'}
          value={timing[key]}
          onChange={(v) => change({ ...timing, [key]: v })}
        />
      ))}
      {feedback.canPlay ? (
        <>
          <label>
            <input type="checkbox" checked={feedback.sound} onChange={(e) => feedback.toggleSound(e.target.checked)} />{' '}
            Mechanisches Klicken
          </label>
          {feedback.sound && (
            <Range name="Lautstärke" min={0} max={100} unit="%" value={feedback.volume} onChange={feedback.setVolume} />
          )}
        </>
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
          change(defaults)
          feedback.togglePulse(false)
          feedback.toggleSound(false)
          feedback.setVolume(30)
        }}
      >
        Auf Standard zurücksetzen
      </button>
    </details>
  )
}

export function Astrolabe() {
  const [size, setSize] = useState(initialSize)
  const [seat, setSeat] = useState(2)
  const [timing, setTiming] = useState(defaults)
  const feedback = useFeedback()
  const instrument = useRef<HTMLElement>(null)
  const dial = useRef<ReturnType<typeof createDial> | null>(null)
  const onCatch = useEffectEvent(feedback.play)
  const stop = useEffectEvent(feedback.stop)

  useLayoutEffect(() => {
    const controller = createDial(instrument.current!, initialSize, () => onCatch())
    dial.current = controller
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    function settle() {
      if (document.hidden || reduced.matches) {
        controller.finish()
        stop()
      }
    }
    reduced.addEventListener('change', settle)
    document.addEventListener('visibilitychange', settle)
    return () => {
      reduced.removeEventListener('change', settle)
      document.removeEventListener('visibilitychange', settle)
      controller.finish()
    }
  }, [])

  function choose(n: number) {
    if (n === size) return
    feedback.stop()
    setSize(n)
    setSeat(Math.min(n, seat))
    dial.current?.go(n, timing, document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }

  const { games, seats } = sample(size)
  const { wins, rate, winners } = seats[seat - 1]
  const draws = games.filter((w) => w === 0).length
  const top = winners[0]
  let title = 'Hier gab es noch keinen Sieg.'
  if (top)
    title =
      top[1] === winners[1]?.[1]
        ? winners.length + ' Spieler haben hier gewonnen.'
        : top[0] + ' holt ' + (wins === 1 ? 'den einzigen Sieg.' : top[1] + ' der ' + wins + ' Siege.')
  return (
    <main className="astrolabe-page">
      <section ref={instrument} className="astrolabe" aria-label="Astrolabium · Beispieldaten">
        <header className="mast">
          <svg width="26" height="28" viewBox="0 0 28 28" aria-hidden="true" fill="none" stroke="currentColor">
            <circle cx="14" cy="14" r="10.6" />
            <ellipse cx="14" cy="14" rx="5" ry="13" transform="rotate(46 14 14)" />
            <path d="M0 14H28M14 0V28" strokeWidth=".8" />
          </svg>
          <b>Startplätze</b>
          <span>{games.length === 20 ? 'Letzte 20 Partien' : 'Alle ' + games.length + ' Partien'}</span>
        </header>
        <div role="group" aria-label="Spielerzahl" className="choose">
          <span className="selector-label">Spielerzahl</span>
          <div className="gear-train">
            {sizes.map((n) => (
              <button key={n} aria-label={n + ' Spieler'} aria-pressed={n === size} onClick={() => choose(n)}>
                <SelectorGear reverse={n % 2 === 1} />
                <span className="hub">{n}</span>
              </button>
            ))}
            <span className="detent" aria-hidden="true" />
          </div>
        </div>
        <div className="space">
          <div className="face">
            <GearPlate />
            <div className="arms">
              {[1, 2, 3, 4, 5, 6].map((n) => {
                const result = seats[n - 1]
                return (
                  <div key={n} className="car">
                    <div className="carriage">
                      <div className="piston" />
                      <button
                        className={result ? 'seat' : 'seat depart'}
                        aria-pressed={n === seat}
                        aria-label={
                          result
                            ? 'Startplatz ' + n + ', ' + winText(result.wins) + ', ' + result.rate + ' %'
                            : undefined
                        }
                        onClick={() => setSeat(n)}
                      >
                        <span className="enamel">
                          <b>{n}</b>
                          <span className={result?.rate.length > 3 ? 'wide' : ''}>
                            {result && result.rate + '\u202f%'}
                          </span>
                        </span>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="medal" />
            <Medal games={games} seat={seat} />
            <div className="readout" role="status" aria-atomic="true">
              <small>Platz {seat}</small>
              <b>
                {rate}
                <span>&#8239;%</span>
              </b>
              <em>
                {wins} von {games.length} Partien
              </em>
              <span className="sr">
                {size} Spieler, {winText(wins)}, {games.length - wins - draws} Niederlagen, {draws} Remis
              </span>
            </div>
          </div>
        </div>
        <div className="legend">
          <span>
            <i />
            Sieg
          </span>
          <span>
            <i />
            Niederlage
          </span>
          <span>
            <i />
            Remis
          </span>
        </div>
        <details className="brief">
          <summary className="open">
            <span>
              <small>
                ✦ Platz {seat} · {winText(wins)}
              </small>
              {title}
            </span>
            <svg width="17" height="17" aria-hidden="true" viewBox="0 0 20 20">
              <path d="m4 7 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </summary>
          <div className="details">
            {winners.map(([name, total]) => (
              <div key={name}>
                {name}
                <span>{winText(total)}</span>
              </div>
            ))}
            <div>
              Niederlagen<span>{games.length - wins - draws}</span>
            </div>
            <div>
              Remis<span>{draws}</span>
            </div>
          </div>
        </details>
        <Tuning timing={timing} change={setTiming} feedback={feedback} />
        <footer>Beispieldaten · Bewegungstest</footer>
      </section>
    </main>
  )
}
