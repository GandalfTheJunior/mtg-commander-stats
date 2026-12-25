import cards from './cards.json'
export type Color = 'W' | 'U' | 'B' | 'R' | 'G' | 'C'
export type Player = { id: string; name: string; role: string }
export type Deck = {
  id: string
  owner: string
  name: string
  art: string[]
  commanders: string[]
  colors: Color[]
  power: number
}
export type Seat = { player: string; deck: string; start: number; place: number | null }
export type Game = {
  id: string
  date: string
  size: number
  seats: Seat[]
  winner: string | null
  minutes: number | null
}
const C = cards as Record<string, { name: string; artist: string; colors: string[]; art: string }>
export const artists = [...new Set(Object.values(C).map(c => c.artist))]
export const players: Player[] = [
  { id: 'jonas', name: 'Jonas', role: 'Du' },
  { id: 'mara', name: 'Mara', role: 'Eigentümerin' },
  { id: 'alex', name: 'Alex', role: 'Mitglied' },
  { id: 'nele', name: 'Nele', role: 'Mitglied' },
  { id: 'sam', name: 'Sam', role: 'Mitglied' },
  { id: 'tarik', name: 'Tarik', role: 'Schnellprofil' },
]
const skill: Record<string, number> = { mara: 1.65, jonas: 1.15, alex: 1, nele: 0.95, sam: 0.72, tarik: 0.8 }
const deck = (owner: string, name: string, art: string[], power: number): Deck => {
  const ci = new Set(art.flatMap(a => C[a].colors))
  const colors = (['W', 'U', 'B', 'R', 'G'] as Color[]).filter(c => ci.has(c))
  return {
    id: art[0],
    owner,
    name,
    art,
    commanders: art.map(a => C[a].name),
    colors: colors.length ? colors : ['C'],
    power,
  }
}
export const decks = [
  deck('mara', 'Superfriends', ['atraxa'], 1.3),
  deck('mara', 'Grabesflut', ['muldrotha'], 1.15),
  deck('mara', 'Blutlinie', ['edgar'], 1.05),
  deck('jonas', 'Goblin-Lawine', ['krenko'], 1.25),
  deck('jonas', 'Partner Control', ['tymna', 'kraum'], 1.05),
  deck('jonas', 'Drachenregen', ['talrand'], 0.8),
  deck('alex', 'Drachenhort', ['urdragon'], 1.2),
  deck('alex', 'Knochengarten', ['meren'], 0.95),
  deck('alex', 'Leere', ['kozilek'], 0.8),
  deck('sam', 'Ninja-Nacht', ['yuriko'], 1.15),
  deck('sam', 'Doppelschlag', ['isshin'], 0.85),
  deck('nele', 'Elfenhof', ['lathril'], 1.2),
  deck('nele', 'Engelschor', ['giada'], 0.8),
  deck('nele', 'Märchenstunde', ['chulane'], 1),
  deck('tarik', 'Landfall', ['omnath'], 1.2),
  deck('tarik', 'Exil-Basar', ['prosper'], 0.9),
  deck('tarik', 'Stampede', ['ghalta'], 0.8),
]
export const byId = <T extends { id: string }>(list: T[], id: string) => list.find(x => x.id === id)!
export const pname = (id: string) => byId(players, id).name

// Seeded sample history; every number in the prototype is computed from these games.
let s = 20261
const rnd = () => {
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const draw = <T>(list: T[], weight: (x: T) => number) => {
  let r = rnd() * list.reduce((a, x) => a + weight(x), 0)
  return list.find(x => (r -= weight(x)) <= 0) ?? list[list.length - 1]
}
const presence: Record<string, number> = { mara: 1, jonas: 1.1, alex: 0.9, nele: 0.8, sam: 0.75, tarik: 0.5 }
const DAY = 86400000
export const games: Game[] = []
for (let d = Date.UTC(2026, 2, 6), n = 1; d <= Date.UTC(2026, 11, 18); d += 14 * DAY + (rnd() < 0.3 ? -7 : 0) * DAY) {
  const size = draw([3, 4, 5], x => ({ 3: 0.22, 4: 1, 5: 0.26 })[x]!)
  const table: string[] = []
  while (table.length < size)
    table.push(
      draw(
        players.filter(p => !table.includes(p.id)),
        p => presence[p.id],
      ).id,
    )
  const rounds = size === 5 ? 2 : 3 + (rnd() < 0.4 ? 1 : 0)
  for (let r = 0; r < rounds; r++) {
    const order = [...table]
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    const seats: Seat[] = order.map((p, i) => ({
      player: p,
      deck: draw(
        decks.filter(x => x.owner === p),
        x => [1.4, 0.9, 0.35][decks.filter(y => y.owner === p).indexOf(x)],
      ).id,
      start: i + 1,
      place: null,
    }))
    const w = (x: Seat) =>
      (skill[x.player] * byId(decks, x.deck).power * [1.35, 1.1, 0.95, 0.85, 0.8][x.start - 1]) ** 1.35
    const rest = [...seats]
    let place = 1
    while (rest.length) {
      const x = draw(rest, w)
      x.place = place++
      rest.splice(rest.indexOf(x), 1)
    }
    const winner = seats.find(x => x.place === 1)!.player,
      isDraw = rnd() < 0.025
    if (isDraw)
      seats.forEach(x => {
        x.place = null
      })
    else if (rnd() < 0.07)
      seats.forEach(x => {
        if (x.place !== 1) x.place = null
      })
    const minutes = Math.round(38 + size * 13 + (rnd() + rnd() + rnd() - 1.2) * 34)
    games.push({
      id: `spiel-${n++}`,
      date: new Date(d).toISOString().slice(0, 10),
      size,
      seats,
      winner: isDraw ? null : winner,
      minutes: rnd() < 0.78 ? minutes : null,
    })
  }
}
games.reverse() // newest first

export type Filter = 0 | 2 | 3 | 4 | 5 | 6
export const select = (f: Filter) => (f ? games.filter(g => g.size === f) : games)
export type Row = { id: string; games: number; wins: number; rate: number; fair: number }
/** Win rate beside the fair share: the average of 1/players over the counted games. */
function tally(list: Game[], keys: (g: Game) => { id: string; won: boolean }[]): Row[] {
  const m = new Map<string, { n: number; w: number; f: number }>()
  for (const g of list)
    for (const k of keys(g)) {
      const e = m.get(k.id) ?? { n: 0, w: 0, f: 0 }
      e.n++
      e.w += +k.won
      e.f += 1 / g.size
      m.set(k.id, e)
    }
  return [...m]
    .map(([id, e]) => ({ id, games: e.n, wins: e.w, rate: (100 * e.w) / e.n, fair: (100 * e.f) / e.n }))
    .sort((a, b) => b.rate - a.rate || b.games - a.games)
}
export const playerRows = (f: Filter) =>
  tally(select(f), g => g.seats.map(x => ({ id: x.player, won: x.player === g.winner })))
export const deckRows = (f: Filter) =>
  tally(select(f), g => g.seats.map(x => ({ id: x.deck, won: x.player === g.winner })))
export const seatRows = (size: number) =>
  tally(
    games.filter(g => g.size === size),
    g => g.seats.map(x => ({ id: String(x.start), won: x.player === g.winner })),
  ).sort((a, b) => +a.id - +b.id)
export const manaRows = (f: Filter) =>
  tally(select(f), g =>
    g.seats.flatMap(x => byId(decks, x.deck).colors.map(c => ({ id: c, won: x.player === g.winner }))),
  )
export const quantile = (sorted: number[], q: number) => {
  const i = (sorted.length - 1) * q,
    a = Math.floor(i)
  return sorted[a] + (sorted[Math.ceil(i)] - sorted[a]) * (i - a)
}
export const times = (f: Filter) =>
  select(f)
    .flatMap(g => (g.minutes === null ? [] : [g.minutes]))
    .sort((a, b) => a - b)
/** Running win rate after every game, oldest first. */
export function course(id: string, f: Filter) {
  let n = 0,
    w = 0
  return select(f)
    .toReversed()
    .flatMap(g =>
      g.seats.some(x => x.player === id)
        ? [{ date: g.date, n: ++n, wins: (w += +(g.winner === id)), rate: (100 * w) / n }]
        : [],
    )
}
export function placements(id: string, size: number) {
  const list = games
    .filter(g => g.size === size)
    .map(g => g.seats.find(x => x.player === id))
    .filter(x => !!x)
  const known = list.filter(x => x.place !== null)
  return {
    known: known.length,
    unknown: list.length - known.length,
    counts: Array.from({ length: size }, (_, i) => known.filter(x => x.place === i + 1).length),
  }
}
export const duels = (id: string, f: Filter) =>
  players
    .filter(p => p.id !== id)
    .map(p => {
      const shared = select(f).filter(g => g.seats.some(x => x.player === id) && g.seats.some(x => x.player === p.id))
      return {
        id: p.id,
        games: shared.length,
        mine: shared.filter(g => g.winner === id).length,
        theirs: shared.filter(g => g.winner === p.id).length,
      }
    })
    .filter(x => x.games)
    .sort((a, b) => b.games - a.games)
