import { useState } from 'react'
import { hm } from './charts'
import { WaxSealButton } from '@app/shared/ui/WaxSealButton'
import { artists, deckRows, decks, games, playerRows, players, pname, type Game } from './data'
import {
  Art,
  Back,
  Ornament,
  Paper,
  Pips,
  Sheet,
  Title,
  Trophy,
  More,
  artUrl,
  deckOf,
  deckTitle,
  longDate,
  shortDate,
  useNav,
} from './ui'
import { of, pct } from './charts'
import {
  DeckPage,
  DecksReport,
  Landing,
  ManaReport,
  PlayersReport,
  Profile,
  SeatsReport,
  Standings,
  TimeReport,
} from './stats'

const tabs = [
  ['uebersicht', 'Übersicht'],
  ['spiele', 'Spiele'],
  ['statistik', 'Statistik'],
  ['mitglieder', 'Mitglieder'],
]
const Branch = () => (
  <svg className="branch" viewBox="0 0 58 32" width="50" height="24" fill="currentColor" aria-hidden="true">
    <path d="M0 16Q19 13 32 16T58 16Q39 23 25 18T0 16" />
    <path d="M54 15C40 14 43 2 28 3C37 10 34 15 54 15M35 14C28 4 24 11 15 7Q20 15 35 14" />
    <path d="M51 19C38 20 40 31 25 29Q31 20 51 19M31 20Q20 19 13 25Q25 26 31 20" />
  </svg>
)
export function GroupHead({ tab }: { tab: string }) {
  const { go, toast } = useNav()
  return (
    <Sheet compact>
      <div className="group">
        <button className="back" onClick={() => toast('Die Playgroup-Liste gehört nicht zu diesem Entwurf.')}>
          <span aria-hidden="true">‹</span>Playgroups
        </button>
        <span className="record">
          <WaxSealButton
            symbol="recordGame"
            label="Spiel erfassen"
            size={40}
            onClick={() => toast('Spiel erfassen bleibt, wie es ist.')}
          />
          <span aria-hidden="true">Spiel erfassen</span>
        </span>
        <h1>
          <Branch />
          <span>Freitagsrunde</span>
          <Branch />
        </h1>
        <nav aria-label="Playgroup">
          {tabs.map(([id, label]) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
              {label}
            </button>
          ))}
        </nav>
      </div>
    </Sheet>
  )
}
const winnerDeck = (g: Game) => {
  const x = g.seats.find(y => y.player === g.winner)
  return x && deckOf(x.deck)
}
function GameLine({ g }: { g: Game }) {
  const { go } = useNav(),
    d = winnerDeck(g)
  return (
    <li>
      <button className="game" onClick={() => go(g.id)}>
        {d ? <Art deck={d} /> : <span className="art m none">–</span>}
        <span className="who">
          <b>{g.winner ? pname(g.winner) : 'Unentschieden'}</b>
          {d && <span>{deckTitle(d)}</span>}
          <span>
            {g.size} Spieler{g.minutes !== null && ` · ${hm(g.minutes)}`}
          </span>
        </span>
        <span className="chev" aria-hidden="true">
          ›
        </span>
      </button>
    </li>
  )
}
const evenings = (list: Game[]) => [...Map.groupBy(list, g => g.date)]
function Evening({ date, list }: { date: string; list: Game[] }) {
  return (
    <Paper>
      <section className="evening" aria-label={longDate(date)}>
        <header>
          <h2>{longDate(date)}</h2>
          <span>
            {list.length} {list.length === 1 ? 'Partie' : 'Partien'}
          </span>
        </header>
        <ol>
          {list.map(g => (
            <GameLine key={g.id} g={g} />
          ))}
        </ol>
      </section>
    </Paper>
  )
}
function Overview() {
  const { go } = useNav(),
    [date, last] = evenings(games)[0],
    wins = Object.entries(
      last.reduce<Record<string, number>>((a, g) => (g.winner ? { ...a, [g.winner]: (a[g.winner] ?? 0) + 1 } : a), {}),
    ).sort((a, b) => b[1] - a[1])
  const tie = wins.length > 1 && wins[0][1] === wins[1][1],
    time = last.reduce((a, g) => a + (g.minutes ?? 0), 0)
  return (
    <>
      <GroupHead tab="uebersicht" />
      <div className="grid">
        <Sheet>
          <div className="last">
            <Title
              sub={`${longDate(date)} · ${last.length} Partien${last.every(g => g.minutes !== null) ? ` · ${hm(time)}` : ''}`}
            >
              {tie ? 'Ein Abend ohne klaren Sieger' : `${pname(wins[0][0])} gewann den letzten Abend`}
            </Title>
            <ul className="strip">
              {last.toReversed().map(g => {
                const d = winnerDeck(g)
                return (
                  <li key={g.id}>
                    <button onClick={() => go(g.id)}>
                      {d ? <img src={artUrl(d.art[0])} alt="" /> : <span className="none">–</span>}
                      <b>{g.winner ? pname(g.winner) : 'Unentschieden'}</b>
                      <span>{d?.name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </Sheet>
        <Standings />
      </div>
      <Sheet compact>
        <div className="sechead">
          <h2>Frühere Abende</h2>
          <Ornament />
        </div>
      </Sheet>
      <div className="grid">
        {evenings(games)
          .slice(1, 3)
          .map(([d, l]) => (
            <Evening key={d} date={d} list={l} />
          ))}
      </div>
      <Sheet compact>
        <div className="ink">
          <More to="spiele">Alle {games.length} Partien</More>
        </div>
      </Sheet>
    </>
  )
}
function History() {
  const [who, setWho] = useState(''),
    [n, setN] = useState(5),
    list = who ? games.filter(g => g.winner === who) : games,
    ev = evenings(list)
  return (
    <>
      <GroupHead tab="spiele" />
      <Sheet>
        <div className="sechead">
          <h2>Spielehistorie</h2>
          <Ornament />
          <p>{who ? `${list.length} Siege von ${pname(who)}` : `${games.length} Partien an ${ev.length} Abenden`}</p>
          <div className="chips" role="group" aria-label="Nach Sieger filtern">
            <button aria-pressed={!who} onClick={() => setWho('')}>
              Alle
            </button>
            {players.map(p => (
              <button key={p.id} aria-pressed={who === p.id} onClick={() => setWho(p.id)}>
                {p.name}
              </button>
            ))}
          </div>
        </div>
      </Sheet>
      <div className="grid">
        {ev.slice(0, n).map(([d, l]) => (
          <Evening key={d} date={d} list={l} />
        ))}
      </div>
      {n < ev.length && (
        <Sheet compact>
          <button className="more" onClick={() => setN(n + 6)}>
            Ältere Abende zeigen<span aria-hidden="true">⌄</span>
          </button>
        </Sheet>
      )}
    </>
  )
}
function Details({ g }: { g: Game }) {
  const { go } = useNav(),
    order = [...g.seats].sort((a, b) => (a.place ?? 9) - (b.place ?? 9) || a.start - b.start),
    d = winnerDeck(g)
  return (
    <>
      <Sheet compact>
        <div className="rephead">
          <Back to="spiele">Spielehistorie</Back>
          <h1>{g.winner ? `${pname(g.winner)} gewinnt` : 'Unentschieden'}</h1>
          <Ornament />
          <p>
            {longDate(g.date)}
            {g.minutes !== null && ` · ${hm(g.minutes)}`}
          </p>
        </div>
      </Sheet>
      <div className="grid">
        <Sheet>
          <h2 className="mid">Sitzordnung</h2>
          <div
            className="table"
            role="img"
            aria-label={`Startreihenfolge: ${[...g.seats].map(x => `${x.start} ${pname(x.player)}`).join(', ')}`}
          >
            <span className="wood" />
            {g.seats.map((x, i) => {
              const a = -Math.PI / 2 + (2 * Math.PI * i) / g.size
              return (
                <span
                  key={x.player}
                  className={`seat ${x.player === g.winner ? 'won' : ''}`}
                  style={{ left: `${50 + 36 * Math.cos(a)}%`, top: `${46 + 34 * Math.sin(a)}%` }}
                >
                  <span>
                    <img src={artUrl(deckOf(x.deck).art[0])} alt="" />
                    <em>{x.start}</em>
                  </span>
                  <b>{pname(x.player)}</b>
                </span>
              )
            })}
          </div>
          <p className="hint mid">Die Zahl ist der Startplatz, es geht im Uhrzeigersinn.</p>
        </Sheet>
        <Paper>
          <ol className="finish">
            {order.map(x => {
              const k = deckOf(x.deck),
                won = x.player === g.winner
              return (
                <li key={x.player} className={won ? 'won' : ''}>
                  <button onClick={() => go(`deck-${k.id}`)}>
                    <span className="place">{won ? <Trophy /> : x.place ? `${x.place}.` : '–'}</span>
                    <Art deck={k} size={won ? 'l' : 'm'} />
                    <span className="who">
                      <b>{pname(x.player)}</b>
                      <span>{deckTitle(k)}</span>
                      <span>{k.name}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
          {g.winner && order.some(x => x.place === null) && (
            <p className="hint pad">Die übrigen Platzierungen wurden nicht erfasst.</p>
          )}
        </Paper>
      </div>
      {!d && (
        <Sheet compact>
          <p className="hint mid">Bei einem Unentschieden gibt es keine Platzierungen.</p>
        </Sheet>
      )}
    </>
  )
}
function Members() {
  const { go } = useNav()
  return (
    <>
      <GroupHead tab="mitglieder" />
      <Sheet compact>
        <div className="sechead">
          <h2>Mitglieder</h2>
          <Ornament />
        </div>
      </Sheet>
      <div className="grid">
        {players.map(p => {
          const r = playerRows(0).find(x => x.id === p.id)!,
            own = deckRows(0)
              .filter(x => deckOf(x.id).owner === p.id)
              .sort((a, b) => b.games - a.games)
          return (
            <Paper key={p.id}>
              <button className="member" onClick={() => go(`spieler-${p.id}`)}>
                <span className="who">
                  <b>{p.name}</b>
                  <span>
                    {p.role} · {r.games} Partien
                  </span>
                </span>
                <span className="fan" aria-hidden="true">
                  {own.slice(0, 3).map(x => (
                    <img key={x.id} src={artUrl(x.id)} alt="" />
                  ))}
                </span>
                <span className="chev" aria-hidden="true">
                  ›
                </span>
              </button>
            </Paper>
          )
        })}
      </div>
    </>
  )
}
function MyDecks() {
  const { go } = useNav(),
    own = decks.filter(d => d.owner === 'jonas')
  return (
    <>
      <Sheet compact>
        <div className="sechead">
          <h1>Meine Decks</h1>
          <Ornament />
          <p>{own.length} Decks, Siegrate über alle Partien</p>
        </div>
      </Sheet>
      <div className="grid">
        {own.map(d => {
          const r = deckRows(0).find(x => x.id === d.id)
          return (
            <Paper key={d.id}>
              <button className="mydeck" onClick={() => go(`deck-${d.id}`)}>
                <Art deck={d} size="xl" />
                <span className="who">
                  <b>{deckTitle(d)}</b>
                  <span>{d.name}</span>
                  <Pips deck={d} />
                </span>
                {r && (
                  <span className="score">
                    <strong>{pct(r.rate)}</strong>
                    <span>{of(r.wins, r.games)}</span>
                  </span>
                )}
              </button>
            </Paper>
          )
        })}
      </div>
    </>
  )
}
export function Screen({ route }: { route: string }) {
  const [kind, id] = [route.split('-')[0], route.slice(route.indexOf('-') + 1)],
    game = games.find(g => g.id === route)
  const view = game ? (
    <Details g={game} />
  ) : route === 'uebersicht' ? (
    <Overview />
  ) : route === 'spiele' ? (
    <History />
  ) : route === 'mitglieder' ? (
    <Members />
  ) : route === 'meine' ? (
    <MyDecks />
  ) : route === 'spieler' ? (
    <PlayersReport />
  ) : route === 'decks' ? (
    <DecksReport />
  ) : route === 'startplatz' ? (
    <SeatsReport />
  ) : route === 'mana' ? (
    <ManaReport />
  ) : route === 'dauer' ? (
    <TimeReport />
  ) : kind === 'spieler' && players.some(p => p.id === id) ? (
    <Profile id={id} />
  ) : kind === 'deck' && decks.some(d => d.id === id) ? (
    <DeckPage id={id} />
  ) : (
    <>
      <GroupHead tab="statistik" />
      <Landing />
    </>
  )
  return (
    <>
      {view}
      <p className="credit">
        Beispieldaten. Illustrationen: {artists.join(', ')} · © Wizards of the Coast, über Scryfall
      </p>
    </>
  )
}
export { shortDate }
