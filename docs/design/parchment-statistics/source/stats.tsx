import { useState, type ReactNode } from 'react'
import { Bar, Columns, Course, Key, Table, hm, of, pct, places, pct1, points, scaleMax } from './charts'
import {
  byId,
  course,
  deckRows,
  decks,
  duels,
  games,
  manaRows,
  placements,
  playerRows,
  players,
  pname,
  quantile,
  seatRows,
  select,
  times,
  type Color,
  type Filter,
  type Row,
} from './data'
import {
  Art,
  Back,
  Ornament,
  Panel,
  Pip,
  PlayerCount,
  Segments,
  Sheet,
  Pips,
  Title,
  Trophy,
  More,
  colorName,
  deckOf,
  deckTitle,
  shortDate,
  useNav,
} from './ui'

const MIN = 10 // sample size below which a rate is shown apart from the ranking
const enough = (r: Row) => r.games >= MIN
const tableName = (f: Filter) => (f ? `${f} Spieler` : 'alle Tischgrößen')
const Empty = ({ f }: { f: Filter }) => (
  <Panel>
    <Title sub="Wählt eine andere Tischgröße oder erfasst eine Partie in dieser Runde.">
      Noch keine Partien mit {f} Spielern
    </Title>
  </Panel>
)

function PlayerRow({ row, rank, max }: { row: Row; rank: number | null; max: number }) {
  const { go } = useNav()
  return (
    <li>
      <button className="row" onClick={() => go(`spieler-${row.id}`)}>
        <span className="rank">{rank ?? '–'}</span>
        <span className="who">
          <b>
            {pname(row.id)}
            {row.id === 'jonas' && <small> Du</small>}
          </b>
          <span>
            {of(row.wins, row.games)} · {points(row.rate, row.fair)}
          </span>
        </span>
        <strong>{pct(row.rate)}</strong>
        <Bar {...row} max={max} />
      </button>
    </li>
  )
}
function DeckRow({ row, max }: { row: Row; max: number }) {
  const { go } = useNav(),
    d = deckOf(row.id)
  return (
    <li>
      <button className="row deck" onClick={() => go(`deck-${row.id}`)}>
        <Art deck={d} size="s" />
        <span className="who">
          <b>
            {d.commanders.map(c => (
              <span key={c}>{c}</span>
            ))}
          </b>
          <span>
            {d.name} · {pname(d.owner)}
          </span>
        </span>
        <strong>{pct(row.rate)}</strong>
        <Bar {...row} max={max} />
        <span className="foot">
          <Pips deck={d} />
          <span>{of(row.wins, row.games)} gewonnen</span>
        </span>
      </button>
    </li>
  )
}
function ManaRow({ row, max, mode, total }: { row: Row; max: number; mode: string; total: number }) {
  const c = row.id as Color,
    share = (100 * row.games) / total
  return (
    <li>
      <div className="row mana">
        <Pip color={c} size={32} />
        <span className="who">
          <b>{colorName[c]}</b>
          <span>
            {mode === 'rate' ? `${of(row.wins, row.games)} gewonnen` : `in ${row.games} von ${total} gespielten Decks`}
          </span>
        </span>
        <strong>{pct(mode === 'rate' ? row.rate : share)}</strong>
        {mode === 'rate' ? (
          <Bar {...row} max={max} tone={c} />
        ) : (
          <span className="bar" aria-hidden="true">
            <i className="fill mana" style={{ width: `${share}%`, background: `var(--m${c})` }} />
          </span>
        )}
      </div>
    </li>
  )
}
const seatCols = (size: number) =>
  seatRows(size).map(r => ({
    id: r.id,
    label: `Platz ${r.id}`,
    value: r.rate,
    text: pct(r.rate),
    sub: `${r.wins}/${r.games}`,
    tone: r.rate >= r.fair ? ('over' as const) : ('under' as const),
  }))

/** Statistics landing: every panel states its finding and answers it with one fitting chart. */
export function Landing() {
  const { go } = useNav(),
    rows = playerRows(0),
    top = rows[0],
    max = scaleMax(rows.map(r => r.rate))
  const deck = deckRows(0).filter(enough),
    best = deckOf(deck[0].id),
    dmax = scaleMax(deck.slice(0, 3).map(r => r.rate))
  const seats = seatRows(4),
    t = times(0),
    mana = manaRows(0).filter(enough)
  const mmax = scaleMax(mana.map(r => r.rate))
  return (
    <div className="grid">
      <Panel label="Spieler" className="wide2">
        <Title
          sub={`${of(top.wins, top.games)} Partien gewonnen, ${points(top.rate, top.fair).replace('+', '')} über dem fairen Anteil`}
        >
          {pname(top.id)} führt mit {pct(top.rate)}
        </Title>
        <ol className="rows">
          {rows.map((r, i) => (
            <PlayerRow key={r.id} row={r} rank={i + 1} max={max} />
          ))}
        </ol>
        <Key />
        <More to="spieler">Rangliste und Tischgrößen</More>
      </Panel>
      <Panel label="Decks">
        <button className="hero" onClick={() => go(`deck-${best.id}`)}>
          <Art deck={best} size="xl" />
          <span>
            <small>Stärkstes Deck</small>
            <b>{deckTitle(best)}</b>
            <span>
              {best.name} · {pname(best.owner)}
            </span>
          </span>
          <strong>{pct(deck[0].rate)}</strong>
        </button>
        <ol className="rows">
          {deck.slice(1, 3).map(r => (
            <DeckRow key={r.id} row={r} max={dmax} />
          ))}
        </ol>
        <p className="hint">Nur Decks ab {MIN} Partien</p>
        <More to="decks">Alle {decks.length} Decks vergleichen</More>
      </Panel>
      <Panel label="Startplätze">
        <Title sub={`Vierertische, ${seats[0].games} Partien`}>
          {places(tied(seats))} {tied(seats).length > 1 ? 'gewinnen' : 'gewinnt'} am häufigsten
        </Title>
        <Columns
          label="Siegrate nach Startplatz"
          cols={seatCols(4)}
          fair={25}
          max={scaleMax(seats.map(r => r.rate))}
          height={130}
        />
        <p className="key">
          <span>
            <i className="sw tick flat" />
            fairer Anteil 25 %
          </span>
        </p>
        <More to="startplatz">Startplätze ansehen</More>
      </Panel>
      <Panel label="Spieldauer">
        <Title sub={`Mittlere Partie, gemessen bei ${of(t.length, games.length)}`}>{hm(quantile(t, 0.5))}</Title>
        <Hours f={0} height={92} />
        <p className="key">
          <span>
            <i className="sw over" />
            hier liegt die mittlere Partie
          </span>
        </p>
        <More to="dauer">Spieldauer ansehen</More>
      </Panel>
      <Panel label="Manafarben">
        <Title sub="Siegrate der Decks, die diese Farbe enthalten">
          {colorName[mana[0].id as Color]} liegt {mana[0].rate - mana[1].rate < 4 ? 'knapp ' : ''}vorn
        </Title>
        <ul className="rows slim">
          {mana.map(r => (
            <ManaRow key={r.id} row={r} max={mmax} mode="rate" total={1} />
          ))}
        </ul>
        <Key mana />
        <More to="mana">Manafarben ansehen</More>
      </Panel>
    </div>
  )
}

function Report({
  title,
  children,
  note,
  table,
  filter = true,
  empty = false,
}: {
  title: string
  children: ReactNode
  note?: ReactNode
  table?: ReactNode
  filter?: boolean
  empty?: boolean
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart'),
    { filter: f } = useNav()
  return (
    <>
      <Sheet compact>
        <div className="rephead">
          <Back to="statistik">Statistik</Back>
          <h1>{title}</h1>
          <Ornament />
          {filter && <PlayerCount />}
        </div>
      </Sheet>
      {empty ? (
        <Empty f={f} />
      ) : (
        <Panel>
          {view === 'chart' ? children : table}
          {note && <p className="hint">{note}</p>}
          {table && (
            <button
              className="more flat"
              aria-pressed={view === 'table'}
              onClick={() => setView(view === 'chart' ? 'table' : 'chart')}
            >
              {view === 'chart' ? 'Als Tabelle zeigen' : 'Als Diagramm zeigen'}
            </button>
          )}
        </Panel>
      )}
    </>
  )
}
const fairNote =
  'Der fairste Vergleich: So oft würde man gewinnen, wenn alle am Tisch gleich stark wären. Bei vier Spielern sind das 25 %.'
const rateTable = (rows: Row[], name: (r: Row) => string, first: string) => (
  <Table
    head={[first, 'Siege', 'Partien', 'Siegrate', 'Fair']}
    rows={rows.map(r => [name(r), r.wins, r.games, pct1(r.rate), pct1(r.fair)])}
  />
)

export function PlayersReport() {
  const { filter: f } = useNav(),
    [sort, setSort] = useState<'rate' | 'games' | 'name'>('rate')
  const rows = playerRows(f),
    max = scaleMax(rows.map(r => r.rate)),
    full = rows.filter(enough),
    few = rows.filter(r => !enough(r))
  const order = (l: Row[]) =>
    sort === 'rate'
      ? l
      : [...l].sort((a, b) => (sort === 'games' ? b.games - a.games : pname(a.id).localeCompare(pname(b.id))))
  return (
    <Report
      title="Rangliste"
      empty={!rows.length}
      note={fairNote.replace('Der fairste Vergleich', 'Fairer Anteil')}
      table={rateTable(order(rows), r => pname(r.id), 'Spieler')}
    >
      <Title sub={`${select(f).length} Partien, ${tableName(f)}`}>
        {full.length > 1
          ? `${pname(full[0].id)} gewinnt ${pct(full[0].rate)} der Partien`
          : 'Noch zu wenige Partien für eine Rangliste'}
      </Title>
      <Segments
        label="Sortieren"
        value={sort}
        onChange={setSort}
        options={[
          { value: 'rate', label: 'Siegrate' },
          { value: 'games', label: 'Partien' },
          { value: 'name', label: 'Name' },
        ]}
      />
      <ol className="rows">
        {order(full).map(r => (
          <PlayerRow key={r.id} row={r} rank={full.indexOf(r) + 1} max={max} />
        ))}
      </ol>
      {few.length > 0 && (
        <>
          <h3 className="sub">Unter {MIN} Partien, noch ohne Rang</h3>
          <ul className="rows few">
            {order(few).map(r => (
              <PlayerRow key={r.id} row={r} rank={null} max={max} />
            ))}
          </ul>
        </>
      )}
      <Key />
    </Report>
  )
}
export function DecksReport() {
  const { filter: f } = useNav(),
    [owner, setOwner] = useState('')
  const rows = deckRows(f).filter(r => !owner || deckOf(r.id).owner === owner),
    max = scaleMax(rows.map(r => r.rate)),
    full = rows.filter(enough),
    few = rows.filter(r => !enough(r))
  return (
    <Report
      title="Decks"
      empty={!deckRows(f).length}
      table={rateTable(rows, r => deckTitle(deckOf(r.id)), 'Commander')}
    >
      <Title sub={`${rows.length} Decks, ${tableName(f)}`}>
        {full.length > 1
          ? `${deckOf(full[0].id).name} ist das stärkste Deck`
          : 'Noch zu wenige Partien für einen Vergleich'}
      </Title>
      <label className="pick" htmlFor="owner">
        Decks von
        <select id="owner" value={owner} onChange={e => setOwner(e.target.value)}>
          <option value="">allen</option>
          {players.map(p => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <ol className="rows">
        {full.map(r => (
          <DeckRow key={r.id} row={r} max={max} />
        ))}
      </ol>
      {few.length > 0 && (
        <>
          <h3 className="sub">Unter {MIN} Partien, noch nicht aussagekräftig</h3>
          <ul className="rows few">
            {few.map(r => (
              <DeckRow key={r.id} row={r} max={max} />
            ))}
          </ul>
        </>
      )}
      <Key />
    </Report>
  )
}
const tied = (rows: { id: string; rate: number }[]) => {
  const top = Math.max(...rows.map(r => r.rate))
  return rows.filter(r => r.rate === top).map(r => r.id)
}
export function SeatsReport() {
  const { filter: f } = useNav(),
    sizes = (f ? [f] : [4, 3, 5]).filter(n => games.some(g => g.size === n)),
    max = scaleMax(sizes.flatMap(n => seatRows(n).map(r => r.rate)))
  return (
    <Report
      title="Startplätze"
      empty={!sizes.length}
      note="Platz 1 beginnt die Partie. Jede Tischgröße zählt für sich."
      table={sizes.map(n => (
        <div key={n}>
          <h3 className="sub">{n} Spieler</h3>
          {rateTable(seatRows(n), r => `Platz ${r.id}`, 'Startplatz')}
        </div>
      ))}
    >
      {sizes.map((n, i) => {
        const rows = seatRows(n),
          b = tied(rows),
          ok = rows[0].games >= MIN
        return (
          <div className="part" key={n}>
            <Title level={i ? 3 : 2} sub={`${n} Spieler, ${rows[0].games} Partien, fairer Anteil ${pct(100 / n)}`}>
              {ok ? `${places(b)} ${b.length > 1 ? 'gewinnen' : 'gewinnt'} am häufigsten` : 'Noch zu wenige Partien'}
            </Title>
            <Columns
              label={`Siegrate bei ${n} Spielern`}
              cols={seatCols(n)}
              fair={100 / n}
              max={max}
              height={i ? 120 : 170}
            />
          </div>
        )
      })}
      <p className="key">
        <span>
          <i className="sw over" />
          über fair
        </span>
        <span>
          <i className="sw under" />
          unter fair
        </span>
        <span>
          <i className="sw tick flat" />
          fairer Anteil
        </span>
      </p>
    </Report>
  )
}
export function ManaReport() {
  const { filter: f } = useNav(),
    [mode, setMode] = useState<'rate' | 'share'>('rate'),
    rows = manaRows(f),
    full = rows.filter(enough),
    few = rows.filter(r => !enough(r))
  const total = select(f).reduce((a, g) => a + g.size, 0),
    list = mode === 'rate' ? full : [...rows].sort((a, b) => b.games - a.games),
    max = scaleMax(rows.map(r => r.rate))
  const lead = list[0] && colorName[list[0].id as Color]
  return (
    <Report
      title="Manafarben"
      empty={!rows.length}
      note="Mehrfarbige Decks zählen bei jeder ihrer Farben mit."
      table={
        <Table
          head={['Farbe', 'Siege', 'Auftritte', 'Siegrate']}
          rows={rows.map(r => [colorName[r.id as Color], r.wins, r.games, pct1(r.rate)])}
        />
      }
    >
      <Title sub={`${total} gespielte Decks, ${tableName(f)}`}>
        {!lead
          ? 'Noch zu wenige Partien'
          : mode === 'rate'
            ? `${lead} gewinnt am häufigsten`
            : `${lead} wird am meisten gespielt`}
      </Title>
      <Segments
        label="Ansicht"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'rate', label: 'Siegrate' },
          { value: 'share', label: 'Häufigkeit' },
        ]}
      />
      <ul className="rows">
        {list.map(r => (
          <ManaRow key={r.id} row={r} max={max} mode={mode} total={total} />
        ))}
      </ul>
      {mode === 'rate' && few.length > 0 && (
        <>
          <h3 className="sub">Unter {MIN} Auftritten, noch nicht aussagekräftig</h3>
          <ul className="rows few">
            {few.map(r => (
              <ManaRow key={r.id} row={r} max={max} mode={mode} total={total} />
            ))}
          </ul>
        </>
      )}
      {mode === 'rate' && <Key mana />}
    </Report>
  )
}

function Hours({
  f,
  height,
  pick,
  onPick,
}: {
  f: Filter
  height: number
  pick?: number
  onPick?: (b: number) => void
}) {
  const t = times(f),
    W = 15,
    from = Math.floor(t[0] / W) * W,
    bins = Array.from({ length: Math.floor((t[t.length - 1] - from) / W) + 1 }, (_, i) => from + i * W)
  const n = bins.map(b => t.filter(m => m >= b && m < b + W).length),
    top = Math.max(...n),
    mid = quantile(t, 0.5)
  const text = (b: number, i: number) =>
    `${n[i]} ${n[i] === 1 ? 'Partie' : 'Partien'} zwischen ${hm(b)} und ${hm(b + W)}`
  return (
    <div className="hours">
      <div
        className="hplot"
        style={{ height }}
        role={onPick ? 'group' : 'img'}
        aria-label={onPick ? 'Verteilung der Spieldauer' : `Verteilung der Spieldauer: ${bins.map(text).join('; ')}`}
      >
        {bins.map((b, i) => {
          const cls = mid >= b && mid < b + W ? 'over' : 'under',
            bar = <i className={`fill ${cls}`} style={{ height: `${(100 * n[i]) / top}%` }} />
          return onPick ? (
            <button
              key={b}
              aria-label={text(b, i)}
              aria-pressed={pick === b}
              onClick={() => onPick(b)}
              onPointerEnter={() => onPick(b)}
              onFocus={() => onPick(b)}
            >
              {bar}
            </button>
          ) : (
            <span key={b}>{bar}</span>
          )
        })}
      </div>
      <div className="haxis" aria-hidden="true">
        {[...bins, from + bins.length * W].map(
          (b, i, all) =>
            b % 30 === 0 &&
            i < all.length - 1 && (
              <span key={b} style={{ left: `${(100 * i) / (all.length - 1)}%` }}>
                {Math.floor(b / 60)}:{String(b % 60).padStart(2, '0')}
              </span>
            ),
        )}
      </div>
      {onPick && (
        <p className="readout" aria-live="polite">
          {pick !== undefined && bins.includes(pick)
            ? text(pick, bins.indexOf(pick))
            : 'Säule antippen für die genaue Anzahl'}
        </p>
      )}
    </div>
  )
}
export function TimeReport() {
  const { filter: f, setFilter } = useNav(),
    [pick, setPick] = useState<number>(),
    t = times(f),
    all = select(f).length
  const sizes = ([3, 4, 5] as Filter[]).map(n => ({ n, t: times(n) })).filter(x => x.t.length),
    low = Math.min(...sizes.map(x => quantile(x.t, 0.25))) - 12,
    max = Math.max(...sizes.map(x => quantile(x.t, 0.75))) + 12,
    pos = (v: number) => (100 * (v - low)) / (max - low)
  return (
    <Report
      title="Spieldauer"
      empty={!t.length}
      note={`Gemessen bei ${of(t.length, all)} Partien. Partien ohne Messung fehlen hier.`}
      table={
        <Table
          head={['Tisch', 'Gemessen', 'Mittlere', 'Kürzeste', 'Längste']}
          rows={sizes.map(x => [
            `${x.n} Spieler`,
            x.t.length,
            hm(quantile(x.t, 0.5)),
            hm(x.t[0]),
            hm(x.t[x.t.length - 1]),
          ])}
        />
      }
    >
      {t.length > 0 && (
        <>
          <div className="big">
            <span>Mittlere Partie</span>
            <strong>{hm(quantile(t, 0.5))}</strong>
            <p>
              Die Hälfte dauert {hm(quantile(t, 0.25))} bis {hm(quantile(t, 0.75)).replace(/\.$/, '')}.
            </p>
          </div>
          <Hours f={f} height={150} pick={pick} onPick={setPick} />
          <h3 className="sub">
            {sizes.every((x, i) => !i || quantile(x.t, 0.5) > quantile(sizes[i - 1].t, 0.5))
              ? 'Je größer der Tisch, desto länger'
              : 'Nach Tischgröße'}
          </h3>
          <ul className="spans">
            {sizes.map(x => {
              const [a, m, b] = [0.25, 0.5, 0.75].map(q => quantile(x.t, q))
              return (
                <li key={x.n}>
                  <button onClick={() => setFilter(f === x.n ? 0 : x.n)} aria-pressed={f === x.n}>
                    <b>{x.n} Spieler</b>
                    <strong>{hm(m)}</strong>
                    <span className="span" aria-hidden="true">
                      <i
                        className={!f || f === x.n ? 'over' : 'under'}
                        style={{ left: `${pos(a)}%`, width: `${pos(b) - pos(a)}%` }}
                      />
                      <b style={{ left: `${pos(m)}%` }} />
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="hint">Balken: mittlere Hälfte der Partien. Strich: mittlere Partie.</p>
        </>
      )}
    </Report>
  )
}

const t0 = Date.parse(games[games.length - 1].date),
  t1 = Date.parse(games[0].date),
  at = (d: string) => (Date.parse(d) - t0) / (t1 - t0)
const months = ['2026-04-01', '2026-06-01', '2026-08-01', '2026-10-01', '2026-12-01'].map(d => ({
  x: at(d),
  label: new Date(d).toLocaleDateString('de-DE', { month: 'short', timeZone: 'UTC' }),
}))
export function Profile({ id }: { id: string }) {
  const { go } = useNav(),
    [size, setSize] = useState(4),
    all = playerRows(0),
    row = all.find(r => r.id === id)!,
    rank = all.indexOf(row) + 1
  const own = deckRows(0).filter(r => deckOf(r.id).owner === id),
    dmax = scaleMax(own.map(r => r.rate)),
    pl = placements(id, size),
    fights = duels(id, 0)
  const lines = players.map(p => ({
    id: p.id,
    name: p.name,
    main: p.id === id,
    points: course(p.id, 0)
      .filter((q, n, l) => q.n >= 8 && q.date !== l[n + 1]?.date)
      .map(q => ({ x: at(q.date), y: q.rate, note: `nach ${q.n} Partien, ${shortDate(q.date)}` })),
  }))
  const top = Math.max(...pl.counts),
    lead = pl.counts.flatMap((c, n) => (c === top ? [n + 1] : [])),
    i = players.findIndex(p => p.id === id),
    other = (d: number) => players[(i + d + players.length) % players.length]
  return (
    <>
      <Sheet compact>
        <div className="rephead">
          <Back to="spieler">Rangliste</Back>
          <div className="switch">
            <button aria-label={`Vorheriger Spieler: ${other(-1).name}`} onClick={() => go(`spieler-${other(-1).id}`)}>
              ‹
            </button>
            <h1>{pname(id)}</h1>
            <button aria-label={`Nächster Spieler: ${other(1).name}`} onClick={() => go(`spieler-${other(1).id}`)}>
              ›
            </button>
          </div>
          <Ornament />
        </div>
      </Sheet>
      <div className="grid">
        <Panel label="Siegrate" className="wide2">
          <div className="stats">
            <div className="big">
              <span>Siegrate</span>
              <strong>{pct(row.rate)}</strong>
              <p>{of(row.wins, row.games)} Partien gewonnen</p>
            </div>
            <dl>
              <div>
                <dt>Rang</dt>
                <dd>
                  {rank}. von {players.length}
                </dd>
              </div>
              <div>
                <dt>Fairer Anteil</dt>
                <dd>{pct(row.fair)}</dd>
              </div>
              <div>
                <dt>Abstand</dt>
                <dd>{points(row.rate, row.fair)}</dd>
              </div>
            </dl>
          </div>
          <h2 className="sub">Verlauf</h2>
          <Course
            key={id}
            lines={lines}
            fair={row.fair}
            max={scaleMax(lines.flatMap(l => l.points.map(q => q.y)))}
            months={months}
          />
        </Panel>
        <Panel label="Platzierungen">
          <Title sub={`${pl.known} Partien mit Platzierung${pl.unknown ? `, ${pl.unknown} ohne` : ''}`}>
            {pl.known >= MIN ? `Landet am häufigsten auf ${places(lead)}` : 'Noch zu wenige Partien'}
          </Title>
          <Segments
            label="Tischgröße"
            value={size}
            onChange={setSize}
            options={[3, 4, 5].map(n => ({ value: n, label: `${n} Spieler` }))}
          />
          {pl.known ? (
            <Columns
              label="Platzierungen"
              max={Math.max(...pl.counts) * 1.2}
              height={130}
              cols={pl.counts.map((c, n) => ({
                id: String(n),
                label: `${n + 1}.`,
                value: c,
                text: String(c),
                sub: pct((100 * c) / pl.known),
                tone: c === top ? 'over' : 'under',
              }))}
            />
          ) : (
            <p className="hint">Keine Partien an dieser Tischgröße.</p>
          )}
        </Panel>
        <Panel label="Direkter Vergleich">
          <Title sub={`Siege in gemeinsamen Partien, ${pname(id)} links`}>Direkter Vergleich</Title>
          <ul className="duels">
            {fights.map(d => (
              <li key={d.id}>
                <span className="sr">
                  {pname(id)} {d.mine}, {pname(d.id)} {d.theirs} Siege, {d.games} gemeinsame Partien
                </span>
                <span aria-hidden="true">
                  <b>{d.mine}</b>
                  <i className={d.mine >= d.theirs ? 'over' : 'under'} style={{ flexGrow: d.mine || 0.3 }} />
                  <i className={d.mine > d.theirs ? 'under' : 'over'} style={{ flexGrow: d.theirs || 0.3 }} />
                  <b>{d.theirs}</b>
                  <span>{pname(d.id)}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="hint">Kräftig: wer öfter gewonnen hat. Partien, die Dritte gewinnen, zählen nicht.</p>
        </Panel>
        <Panel label="Decks" className="wide2">
          <Title sub="Siegrate je Deck">Decks von {pname(id)}</Title>
          <ol className="rows">
            {own.filter(enough).map(r => (
              <DeckRow key={r.id} row={r} max={dmax} />
            ))}
          </ol>
          {own.some(r => !enough(r)) && (
            <>
              <h3 className="sub">Unter {MIN} Partien, noch nicht aussagekräftig</h3>
              <ul className="rows few">
                {own
                  .filter(r => !enough(r))
                  .map(r => (
                    <DeckRow key={r.id} row={r} max={dmax} />
                  ))}
              </ul>
            </>
          )}
          <Key />
        </Panel>
      </div>
    </>
  )
}
export function DeckPage({ id }: { id: string }) {
  const { go } = useNav(),
    d = byId(decks, id),
    row = deckRows(0).find(r => r.id === id),
    list = games.flatMap(g => {
      const x = g.seats.find(y => y.deck === id)
      return x ? [{ g, x }] : []
    })
  return (
    <>
      <Sheet compact>
        <div className="rephead">
          <Back to="decks">Decks</Back>
          <h1>{d.name}</h1>
          <Ornament />
        </div>
      </Sheet>
      <div className="grid">
        <Panel label="Deck" className="wide2">
          <div className="deckhero">
            <Art deck={d} size="xl" />
            <div>
              <h2>{deckTitle(d)}</h2>
              <p>
                {pname(d.owner)} <Pips deck={d} />
              </p>
            </div>
          </div>
          {row ? (
            <div className="stats">
              <div className="big">
                <span>Siegrate</span>
                <strong>{pct(row.rate)}</strong>
                <p>{of(row.wins, row.games)} Partien gewonnen</p>
              </div>
              <dl>
                <div>
                  <dt>Fairer Anteil</dt>
                  <dd>{pct(row.fair)}</dd>
                </div>
                <div>
                  <dt>Abstand</dt>
                  <dd>{points(row.rate, row.fair)}</dd>
                </div>
                <div>
                  <dt>Zuletzt</dt>
                  <dd>{shortDate(list[0].g.date)}</dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="hint">Noch nicht gespielt.</p>
          )}
          {row && !enough(row) && (
            <p className="hint">Erst {row.games} Partien. Die Siegrate kann sich noch stark ändern.</p>
          )}
        </Panel>
        <Panel label="Letzte Partien" className="wide2">
          <Title sub="Neueste zuerst, die Zahl ist die Platzierung">Letzte Partien</Title>
          <ul className="form">
            {list.slice(0, 12).map(({ g, x }) => (
              <li key={g.id}>
                <button
                  className={x.place === 1 ? 'won' : ''}
                  onClick={() => go(g.id)}
                  aria-label={`${shortDate(g.date)}: ${x.place ? `Platz ${x.place} von ${g.size}` : g.winner ? 'Platzierung unbekannt' : 'Unentschieden'}`}
                >
                  {x.place === 1 ? <Trophy /> : x.place ? `${x.place}.` : '–'}
                  <small>
                    {g.date.slice(8)}.{g.date.slice(5, 7)}.
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  )
}
/** Compact standings for the group overview. */
export function Standings() {
  const rows = playerRows(0),
    max = scaleMax(rows.map(r => r.rate))
  return (
    <Panel label="Stand der Runde">
      <Title sub={`${games.length} Partien insgesamt`}>{pname(rows[0].id)} führt die Runde an</Title>
      <ol className="rows">
        {rows.slice(0, 3).map((r, i) => (
          <PlayerRow key={r.id} row={r} rank={i + 1} max={max} />
        ))}
      </ol>
      <Key />
      <More to="statistik">Zur Statistik</More>
    </Panel>
  )
}
