import { useRef, useState, type CSSProperties } from 'react'
import { manaColors, manaDataset, manaNames, manaPercent, type ManaFilter } from '../manaData'
import { Flask } from './Flask'
import { Parchments } from './Parchments'
import { useBrewing } from './useBrewing'
import './alchemy.css'

export function Alchemy() {
  const [{ filter, batch }, setSelection] = useState<{ filter: ManaFilter; batch: number }>({ filter: 'all', batch: 0 })
  const cabinet = useBrewing(filter, batch)
  const info = useRef<HTMLDialogElement>(null)
  const rows = manaDataset(filter)

  return (
    <main className="alchemy">
      <section className="alc-study" aria-label="Alchemie · Beispieldaten">
        <div className="alc-dust" aria-hidden="true">
          {Array.from({ length: 28 }, (_, i) =>
            <i key={i} style={{ left: (i * 43 % 96 + 2) + '%', top: (i * 13 % 65 + 6) + '%', '--phase': -i * .53 + 's' } as CSSProperties} />
          )}
        </div>
        <header>
          <svg className="alc-moon" viewBox="0 0 170 40" aria-hidden="true">
            <path fill="currentColor" d="M92 3a15 15 0 1 0 8 21A16 16 0 1 1 92 3M92 9l2 5 5 2-5 1-2 6-1-6-5-1 5-2Z"/>
            <g fill="none" stroke="currentColor">
              <path d="M1 22Q32 17 58 22Q32 21 1 22M112 22Q139 17 169 22Q140 21 112 22"/>
              <path d="M50 22l6-3 2-6 2 6 6 3-6 2-2 6-2-6ZM104 22l6-3 2-6 2 6 6 3-6 2-2 6-2-6Z"/>
            </g>
          </svg>
          <h1>Manafarben</h1>
          <p role="status">Siegrate <span>✦</span> {filter === 'all' ? 'Alle Spielerzahlen' : filter + ' Spieler'}</p>
        </header>
        <div className="alc-cabinet" ref={cabinet}>
          <ul aria-label="Siegrate nach Farbidentität">
            {manaColors.map(color => {
              const { wins, games, winRatePercent } = rows.find(row => row.color === color)!
              return (
                <li key={color} data-mana={color}>
                  <Flask color={color} />
                  <span className="alc-name">{manaNames[color]}</span>
                  <strong>{winRatePercent === null ? '—' : manaPercent(winRatePercent)}</strong>
                  <small>{games ? wins + ' von ' + games : 'Keine Daten'}</small>
                </li>
              )
            })}
          </ul>
          <canvas aria-hidden="true" />
        </div>
        <Parchments filter={filter} choose={next => setSelection({ filter: next, batch: batch + 1 })} />
        <button className="alc-info" onClick={() => info.current?.showModal()}>
          <span aria-hidden="true">i</span> Beispieldaten &amp; Zählweise
        </button>
        <dialog ref={info} aria-labelledby="alc-explanation">
          <h2 id="alc-explanation">So zählt die Siegrate</h2>
          <p>Der Füllstand zeigt, wie oft Decks mit dieser Farbe gewonnen haben. „7 von 20“ bedeutet 7 Siege bei 20 Deckauftritten.</p>
          <p>Ein mehrfarbiges Deck zählt bei jeder seiner Farben mit. Farblos zählt nur für Decks ohne Farbe.</p>
          <p>0 % bedeutet keinen Sieg. Ein Strich bedeutet, dass es keine Auftritte gab. Alle Werte sind Beispieldaten.</p>
          <button onClick={() => info.current?.close()}>Schließen</button>
        </dialog>
      </section>
    </main>
  )
}
