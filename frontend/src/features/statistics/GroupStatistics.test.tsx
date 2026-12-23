import { savedCommander } from '../../test/commanderFixtures'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../app/App'
import type { GroupStatistics } from './api'
import { renderApp, goTo } from '../../test/renderApp'
import { deferred, gameApi, group, response, uid } from '../../test/gameFixtures'
import { statistics, emptyStatistics } from '../../test/statisticsFixtures'
import { groupUrl } from '../groups/groupNavigation'
import { listEntries } from '../../test/groupListFixtures'

const apiPath = `/api/groups/${group.id}/statistics`
const landing = groupUrl(group.id, 'statistics')
const allFilters = [apiPath, ...[2, 3, 4, 5, 6].map(size => `${apiPath}?playerCount=${size}`)]
const chooser = `${landing}/reports`
const reportUrl = (report: string) => `${chooser}/${report}`
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

const history = { navigate: (() => undefined) as ReturnType<typeof useNavigate>, path: '', state: null as unknown }
function HistoryProbe() {
  const navigate = useNavigate(), location = useLocation()
  useEffect(() => {
    history.navigate = navigate
    history.path = `${location.pathname}${location.search}`
    history.state = location.state
  })
  return null
}
const back = () => act(async () => { await history.navigate(-1) })

function setup(data: GroupStatistics = richStatistics()) {
  const api = gameApi()
  api.state.statistics = data
  const base = api.fetchMock
  const other = { ...group, id: uid(11), name: 'Sunday games' }
  const session = { user: { id: uid(1), username: 'Owner' } as { id: string; username: string } | null,
    logout: async () => { session.user = null; return new Response(null, { status: 204 }) } }
  // Replies for one filtered read; reports read all six filters when they open.
  const filtered = new Map<number, () => Promise<Response> | Response>()
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/me') return response(session.user ?? {}, session.user ? 200 : 401)
    if (url === '/api/decks') return response([])
    if (url === '/api/groups') return response(listEntries(group, other))
    if (url === `/api/groups/${other.id}`) return response(other)
    if (url.startsWith(`/api/groups/${other.id}/statistics`)) {
      const size = url.split('playerCount=')[1]
      return response(emptyStatistics(size ? Number(size) : undefined))
    }
    if (url === '/api/session' && init?.method === 'DELETE') return session.logout()
    if (url === '/api/session' && init?.method === 'POST') {
      session.user = { id: uid(1), username: 'Owner' }
      return response(session.user)
    }
    const filter = url.startsWith(`${apiPath}?playerCount=`) ? Number(url.split('=')[1]) : null
    if (filter !== null && filtered.has(filter)) return filtered.get(filter)!()
    if (url.startsWith(`${apiPath}?playerCount=`)) {
      // The fixture answers a filtered read with only the selected table-size section.
      const size = Number(url.split('=')[1]), reply = await base(apiPath, init)
      const body = await reply.clone().json() as GroupStatistics
      return Array.isArray(body.startPositions) && body.startPositions.length === 5
        ? response({ ...body, startPositions: body.startPositions.filter(section => section.playerCount === size) }) : reply
    }
    return base(url, init)
  })
  vi.stubGlobal('fetch', fetchMock)
  const statsCalls = () => fetchMock.mock.calls.map(([url]) => url).filter(url => url.startsWith(apiPath))
  return { ...api, fetchMock, statsCalls, session, other, filtered }
}
function show(path = landing) {
  return renderApp(<><App /><HistoryProbe /></>, path)
}
function mobile() {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addListener() {}, removeListener() {},
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true } }))
}
const seats = (n: number, games: number[], wins: number[]) => Array.from({ length: n }, (_, i) => ({ startPosition: i + 1, games: games[i] ?? 0, wins: wins[i] ?? 0,
  winRatePercent: (games[i] ?? 0) === 0 ? null : Math.round(10000 * (wins[i] ?? 0) / games[i]) / 100 }))

function richStatistics(): GroupStatistics {
  const data = statistics()
  data.players = [
    { userId: uid(5), username: 'Mara', games: 18, wins: 9, winRatePercent: 50 },
    { userId: uid(6), username: 'Alex', games: 24, wins: 10, winRatePercent: 41.67 },
    { userId: uid(7), username: 'Alex', games: 14, wins: 5, winRatePercent: 35.71 },
    { userId: uid(8), username: 'Deleted profile', deleted: true, deletedNumber: 2, games: 18, wins: 2, winRatePercent: 11.11 },
    { userId: uid(9), username: 'Sam', games: 1, wins: 1, winRatePercent: 100 },
  ]
  data.decks = [
    { ...data.decks[1], deckId: uid(102), name: 'Friedhof', ownerUsername: 'Sam', commanders: [savedCommander('Muldrotha, the Gravetide')], archived: true, games: 12, wins: 3, winRatePercent: 25 },
    { ...data.decks[0], deckId: uid(101), name: 'Superfriends', ownerUsername: 'Mara', commanders: [savedCommander('Atraxa, Praetors\' Voice')], games: 6, wins: 4, winRatePercent: 66.67 },
    { ...data.decks[0], deckId: uid(103), name: 'Partner Control', ownerUsername: 'Deleted profile', ownerDeleted: true, ownerDeletedNumber: 2,
      commanders: [savedCommander('Tymna the Weaver'), { ...savedCommander('Kraum, Ludevic\'s Opus'), position: 2, oracleId: uid(402), scryfallCardId: uid(302), selectionRef: { scryfallCardId: uid(302) } }], games: 4, wins: 2, winRatePercent: 50 },
    { ...data.decks[0], deckId: uid(104), name: 'One shot', ownerUsername: 'Alex', commanders: [savedCommander('Yuriko')], games: 1, wins: 1, winRatePercent: 100 },
  ]
  data.startPositions = [
    { playerCount: 2, seats: seats(2, [0, 0], []) },
    { playerCount: 3, seats: seats(3, [12, 12, 12], [5, 4, 3]) },
    { playerCount: 4, seats: seats(4, [12, 12, 12, 0], [3, 2, 1]) },
    { playerCount: 5, seats: seats(5, [], []) },
    { playerCount: 6, seats: seats(6, [], []) },
  ]
  data.manaColors = [
    { color: 'W', games: 12, wins: 7, winRatePercent: 58.33 }, { color: 'U', games: 21, wins: 11, winRatePercent: 52.38 },
    { color: 'B', games: 18, wins: 6, winRatePercent: 33.33 }, { color: 'R', games: 0, wins: 0, winRatePercent: null },
    { color: 'G', games: 16, wins: 7, winRatePercent: 43.75 }, { color: 'C', games: 4, wins: 0, winRatePercent: 0 },
  ]
  return data
}
/** Text as assistive technology reads it: decorative seals and animated counters are aria-hidden. */
function spoken(element: Element) {
  const copy = element.cloneNode(true) as Element
  copy.querySelectorAll('[aria-hidden="true"]').forEach(hidden => hidden.remove())
  return copy.textContent
}
const teaser = (title: string) => screen.getByRole('link', { name: title })
const radio = (name: string) => within(screen.getByRole('group', { name: 'Spielerzahl' })).getByRole('radio', { name })
const cardTitles = (list: string) => within(screen.getByRole('list', { name: list })).getAllByRole('heading', { level: 4 }).map(heading => heading.textContent)

test.each([
  { view: 'landing', path: landing, phone: false },
  { view: 'desktop report', path: reportUrl('decks'), phone: false },
  { view: 'phone report', path: reportUrl('decks'), phone: true },
])('shows Companion artwork and the accessible C-ring line in the $view', async ({ path, phone }) => {
  if (phone) mobile()
  const data = richStatistics()
  const name = 'Lurrus of the Dream-Den'
  const artCropUrl = 'https://cards.scryfall.io/lurrus.jpg'
  data.decks[2].companion = { ...savedCommander(name, ['W', 'B']), artCropUrl }
  setup(data)
  show(path)
  const prefix = await screen.findByText('Companion:', {}, { timeout: 5000 })
  const row = prefix.closest('li, tr')!
  expect(row).toHaveTextContent('Tymna the Weaver')
  expect(prefix.parentElement).toHaveTextContent('Companion: ' + name)
  expect(prefix.parentElement?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  expect(row.querySelector('img[alt="Illustration für Lurrus of the Dream-Den"]')).toHaveAttribute('src', artCropUrl)
})

test('landing shows three fixed unfiltered teasers with their exact selections and destinations', async () => {
  const api = setup()
  show()
  expect(await screen.findByRole('heading', { name: 'Statistiken', level: 3 })).toBeInTheDocument()
  await screen.findByRole('list', { name: 'Spieler mit den meisten Partien' })
  expect(screen.getAllByRole('heading', { level: 4 }).map(heading => heading.textContent))
    .toEqual(['Gesamtsiegquote pro Spieler', 'Gesamtsiegquote pro Deck', 'Siegrate nach Startplatz'])
  expect(teaser('Gesamtsiegquote pro Spieler')).toHaveAttribute('href', reportUrl('players'))
  expect(teaser('Gesamtsiegquote pro Deck')).toHaveAttribute('href', reportUrl('decks'))
  expect(teaser('Siegrate nach Startplatz')).toHaveAttribute('href', reportUrl('starting-seats'))
  expect(screen.getByRole('link', { name: 'Alle Statistiken anzeigen' })).toHaveAttribute('href', chooser)
  // #437: heading, subtitle and the chooser link share one parchment sheet; the teasers stay off it.
  const sheet = screen.getByRole('heading', { name: 'Statistiken', level: 3 }).closest('[data-parchment-sheet]')
  expect(sheet).not.toBeNull()
  expect(sheet).toContainElement(screen.getByText('Drei feste Einblicke in eure Playgroup'))
  expect(sheet).toContainElement(screen.getByRole('link', { name: 'Alle Statistiken anzeigen' }))
  expect(sheet).not.toContainElement(teaser('Gesamtsiegquote pro Spieler'))
  expect(screen.queryByRole('button', { name: /aktualisieren/ })).not.toBeInTheDocument()
  // Most games, then display name: the deleted profile sorts by its localized label after Mara.
  const players = within(screen.getByRole('list', { name: 'Spieler mit den meisten Partien' })).getAllByRole('listitem')
  expect(players.map(spoken)).toEqual([
    'Alex41,67 %24 Spiele · 10 Siege', 'Gelöschtes Profil 211,11 %18 Spiele · 2 Siege', 'Mara50 %18 Spiele · 9 Siege'])
  // Highest rate with no sample threshold, partner Commanders on separate lines and archived marker.
  const decks = within(screen.getByRole('list', { name: 'Decks mit der höchsten Siegrate' })).getAllByRole('listitem')
  expect(decks.map(spoken)).toEqual([
    'YurikoDeck: One shot · Alex1 Spiel · 1 Sieg100 %',
    'Atraxa, Praetors\' VoiceDeck: Superfriends · Mara6 Spiele · 4 Siege66,67 %',
    'Tymna the WeaverKraum, Ludevic\'s OpusDeck: Partner Control · Gelöschtes Profil 24 Spiele · 2 Siege50 %'])
  // 3 and 4 players both have 12 observed games: prefer the larger table, never pooled.
  const seatsTeaser = teaser('Siegrate nach Startplatz')
  expect(within(seatsTeaser).getByText('4 Spieler · 12 Partien')).toBeInTheDocument()
  expect(within(within(seatsTeaser).getByRole('list')).getAllByRole('listitem').map(spoken)).toEqual([
    'Startplatz 125 %12 Spiele · 3 Siege', 'Startplatz 216,67 %12 Spiele · 2 Siege', 'Startplatz 38,33 %12 Spiele · 1 Sieg', 'Startplatz 4Keine Beobachtung0 Spiele · 0 Siege'])
  // Teasers use the same channels and seals as the reports (#411).
  expect(within(teaser('Gesamtsiegquote pro Spieler')).getAllByRole('listitem').every(row => row.querySelector('[data-rate-channel]') && row.querySelector('[data-seal]'))).toBe(true)
  expect(decks.every(row => row.querySelector('[data-rate-channel]') && row.querySelector('[data-deck-seals]'))).toBe(true)
  expect(api.statsCalls()).toEqual([apiPath])
})

test('landing keeps all three linked teasers with truthful empty states and no invented rows', async () => {
  setup(emptyStatistics())
  show()
  await screen.findByText('Noch keine Spielerstatistiken.')
  expect(screen.getByText('Noch keine Deckstatistiken.')).toBeInTheDocument()
  expect(screen.getByText('Noch keine Startplätze aufgezeichnet.')).toBeInTheDocument()
  expect(screen.getAllByRole('link', { name: /Gesamtsiegquote|Siegrate/ })).toHaveLength(3)
  expect(screen.queryByText(/%/)).not.toBeInTheDocument()
})

test('loading is announced, failures offer a distinct retry and never show stale numbers', async () => {
  const api = setup(), pending = deferred()
  api.next(apiPath, () => pending.promise)
  show()
  await screen.findByText('Statistiken werden geladen…')
  expect(screen.getAllByRole('link', { name: /Gesamtsiegquote|Siegrate/ })).toHaveLength(3)
  await act(async () => pending.resolve(response({}, 503)))
  expect(await screen.findByRole('alert')).toHaveTextContent('Die Statistiken konnten nicht geladen werden.')
  expect(screen.queryByText(/%/)).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
  await screen.findByText('Statistiken geladen.')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(api.statsCalls()).toHaveLength(2)
})

test('chooser starts collapsed, expands independently and lists exactly the five reports', async () => {
  const api = setup()
  show()
  fireEvent.click(await screen.findByRole('link', { name: 'Alle Statistiken anzeigen' }))
  expect(await screen.findByRole('heading', { name: 'Alle Statistiken' })).toBeInTheDocument()
  const section = within(screen.getByRole('region', { name: 'Alle Statistiken' }))
  const toggles = section.getAllByRole('button', { expanded: false })
  expect(toggles.map(button => button.textContent)).toEqual(['Spieler', 'Decks', 'Gruppe'])
  expect(screen.queryByRole('link', { name: /Gesamtsiegquote|Siegrate/ })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Spieler' }))
  fireEvent.click(screen.getByRole('button', { name: 'Gruppe' }))
  expect(screen.getByRole('button', { name: 'Spieler' })).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('button', { name: 'Decks' })).toHaveAttribute('aria-expanded', 'false')
  expect(screen.getAllByRole('link', { name: /Gesamtsiegquote|Siegrate/ }).map(link => link.getAttribute('href')))
    .toEqual([reportUrl('players'), reportUrl('starting-seats'), reportUrl('mana-colors')])
  fireEvent.click(screen.getByRole('button', { name: 'Decks' }))
  expect(screen.getAllByRole('link', { name: /Gesamtsiegquote|Siegrate/ })).toHaveLength(4)
  expect(screen.getByRole('link', { name: 'Spieldauer' })).toHaveAttribute('href', reportUrl('game-duration'))
  expect(within(screen.getByRole('list', { name: 'Gruppe' })).getAllByRole('link').map(link => link.textContent?.replace('›', '')))
    .toEqual(['Siegrate nach Startplatz', 'Siegrate nach Manafarbe', 'Spieldauer'])
  expect(screen.getByRole('link', { name: 'Zurück zu Statistiken' })).toHaveAttribute('href', landing)
  expect(api.statsCalls()).toHaveLength(1) // The chooser itself reads no statistics.
})

test.each(['visible Back', 'browser Back'] as const)('%s from a chooser report restores expanded categories; fresh chooser entry is collapsed', async exit => {
  setup()
  show(chooser)
  fireEvent.click(await screen.findByRole('button', { name: 'Gruppe' }))
  fireEvent.click(screen.getByRole('link', { name: 'Siegrate nach Manafarbe' }))
  await screen.findByRole('heading', { name: 'Siegrate nach Manafarbe', level: 3 })
  if (exit === 'visible Back') fireEvent.click(screen.getByRole('link', { name: 'Zurück zu Statistiken' }))
  else await back()
  expect(await screen.findByRole('button', { name: 'Gruppe' })).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('button', { name: 'Spieler' })).toHaveAttribute('aria-expanded', 'false')
  expect(history.path).toBe(chooser)
  fireEvent.click(screen.getByRole('link', { name: 'Zurück zu Statistiken' }))
  fireEvent.click(await screen.findByRole('link', { name: 'Alle Statistiken anzeigen' }))
  expect(await screen.findByRole('button', { name: 'Gruppe' })).toHaveAttribute('aria-expanded', 'false')
})

test('filter is shared between chooser reports, reset by teaser entry, and never written to the URL', async () => {
  const api = setup()
  show(chooser)
  fireEvent.click(await screen.findByRole('button', { name: 'Spieler' }))
  fireEvent.click(screen.getByRole('link', { name: 'Gesamtsiegquote pro Spieler' }))
  await screen.findByRole('table', { name: 'Spielerstatistiken' })
  expect(radio('Alle')).toBeChecked()
  fireEvent.click(radio('4'))
  expect(radio('4')).toBeChecked()
  // The report read all six filters on entry; the change itself sends nothing.
  expect(api.statsCalls()).toEqual(allFilters)
  expect(history.path).toBe(reportUrl('players'))
  fireEvent.click(screen.getByRole('link', { name: 'Zurück zu Statistiken' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Decks' }))
  fireEvent.click(screen.getByRole('link', { name: 'Gesamtsiegquote pro Deck' }))
  await screen.findByRole('table', { name: 'Deckstatistiken' })
  expect(radio('4')).toBeChecked()
  // The remembered filter is read first, then the other five.
  await waitFor(() => expect(api.statsCalls().slice(-6)).toEqual([`${apiPath}?playerCount=4`, ...allFilters.filter(url => !url.endsWith('=4'))]))
  // Deliberate Statistics tab selection lands on the unfiltered teaser page.
  fireEvent.click(screen.getByRole('tab', { name: 'Statistics' }))
  await screen.findByRole('link', { name: 'Alle Statistiken anzeigen' })
  expect(history.path).toBe(landing)
  await screen.findByText('Statistiken geladen.')
  expect(api.statsCalls().at(-1)).toBe(apiPath)
  fireEvent.click(teaser('Gesamtsiegquote pro Deck'))
  await screen.findByRole('table', { name: 'Deckstatistiken' })
  expect(radio('Alle')).toBeChecked()
  expect(api.statsCalls().slice(-6)).toEqual(allFilters)
  expect(screen.getByRole('link', { name: 'Zurück zu Statistiken' })).toHaveAttribute('href', landing)
})

test('a fresh direct report URL starts with Alle and the default sort and returns to the landing page', async () => {
  const api = setup()
  show(reportUrl('players'))
  const table = await screen.findByRole('table', { name: 'Spielerstatistiken' })
  expect(radio('Alle')).toBeChecked()
  // "Siege / Spiele" is one header with two sort buttons (#496); the active one states its direction.
  expect(within(table).getByRole('columnheader', { name: /^Siege.*Spiele/ })).toHaveAttribute('aria-sort', 'descending')
  expect(within(table).getByRole('button', { name: 'Spiele, absteigend sortiert' })).toBeInTheDocument()
  expect(within(table).getByRole('button', { name: 'Siege' })).toBeInTheDocument()
  expect(within(table).getAllByRole('rowheader').map(cell => spoken(cell.firstChild as Element)))
    .toEqual(['Alex', 'Gelöschtes Profil 2', 'Mara', 'Alex', 'Sam'])
  expect(screen.getByRole('link', { name: 'Zurück zu Statistiken' })).toHaveAttribute('href', landing)
  expect(screen.getByRole('tab', { name: 'Statistics', selected: true })).toBeInTheDocument()
  expect(api.statsCalls()).toEqual(allFilters)
})

test('player report lists every played player, sorts by all columns and directions, and discloses IDs only for visible namesakes', async () => {
  setup()
  show(reportUrl('players'))
  const table = await screen.findByRole('table', { name: 'Spielerstatistiken' })
  const names = () => within(table).getAllByRole('rowheader').map(cell => spoken(cell.firstChild as Element))
  fireEvent.click(within(table).getByRole('button', { name: 'Siegrate' }))
  expect(names()).toEqual(['Sam', 'Mara', 'Alex', 'Alex', 'Gelöschtes Profil 2'])
  expect(within(table).getByRole('columnheader', { name: /Siegrate/ })).toHaveAttribute('aria-sort', 'descending')
  fireEvent.click(within(table).getByRole('button', { name: /Siegrate/ }))
  expect(names()).toEqual(['Gelöschtes Profil 2', 'Alex', 'Alex', 'Mara', 'Sam'])
  fireEvent.click(within(table).getByRole('button', { name: 'Spieler' }))
  expect(names()).toEqual(['Alex', 'Alex', 'Gelöschtes Profil 2', 'Mara', 'Sam'])
  fireEvent.click(within(table).getByRole('button', { name: 'Siege' }))
  expect(names()).toEqual(['Alex', 'Mara', 'Alex', 'Gelöschtes Profil 2', 'Sam'])
  expect(within(table).getByRole('columnheader', { name: /^Siege.*Spiele/ })).toHaveAttribute('aria-sort', 'descending')
  expect(within(table).getByRole('button', { name: 'Siege, absteigend sortiert' })).toBeInTheDocument()
  // The seals rank the rows in the displayed order; counts read "wins/games" and are spoken in full (#496).
  const rows = within(table).getAllByRole('row').slice(1)
  expect(rows.map(row => row.querySelector('[data-seal]')!.textContent)).toEqual(['1', '2', '3', '4', '5'])
  expect(rows.map(row => row.querySelector('[data-counts]')!.textContent)).toEqual(['10/24', '9/18', '5/14', '2/18', '1/1'])
  expect(spoken(rows[4])).toContain('1 Sieg aus 1 Spiel')
  fireEvent.click(within(table).getByRole('button', { name: 'Spiele' }))
  expect(within(table).getByRole('button', { name: 'Spiele, absteigend sortiert' })).toBeInTheDocument()
  fireEvent.click(within(table).getByRole('button', { name: 'Spiele, absteigend sortiert' }))
  expect(within(table).getByRole('columnheader', { name: /^Siege.*Spiele/ })).toHaveAttribute('aria-sort', 'ascending')
  expect(names()).toEqual(['Sam', 'Alex', 'Gelöschtes Profil 2', 'Mara', 'Alex'])
  fireEvent.click(within(table).getByRole('button', { name: 'Siege' }))
  const disclosures = within(table).getAllByRole('button', { name: /Kennung anzeigen/ })
  expect(disclosures).toHaveLength(2)
  expect(screen.queryByText(uid(6), { exact: false })).not.toBeInTheDocument()
  fireEvent.click(disclosures[1])
  expect(screen.getByText(`Spielerkennung: ${uid(7)}`)).toBeInTheDocument()
  // The disclosure stays with the same stable identity after re-sorting.
  fireEvent.click(within(table).getByRole('button', { name: /Siege/ }))
  expect(within(within(table).getAllByRole('row').find(row => row.textContent!.includes(uid(7)))!).getByText('5 Siege aus 14 Spielen')).toBeInTheDocument()
})

test('a filter that leaves one namesake visible removes its disclosure; empty filtered subsets name the table size', async () => {
  const api = setup()
  const filtered = richStatistics()
  filtered.players = filtered.players.slice(1, 2)
  api.filtered.set(3, () => response({ ...filtered, startPositions: emptyStatistics(3).startPositions }))
  api.filtered.set(5, () => response(emptyStatistics(5)))
  show(reportUrl('players'))
  await screen.findByRole('table', { name: 'Spielerstatistiken' })
  fireEvent.click(radio('3'))
  const table = await screen.findByRole('table', { name: 'Spielerstatistiken' })
  expect(within(table).getAllByRole('row')).toHaveLength(2)
  expect(within(table).queryByRole('button', { name: /Kennung/ })).not.toBeInTheDocument()
  fireEvent.click(radio('5'))
  expect(await screen.findByText('Keine Spielerstatistiken für 5-Spieler-Partien vorhanden.')).toBeInTheDocument()
})

test('a report reads all six filters on entry, so switching the filter shows the result at once without loading', async () => {
  const api = setup()
  api.filtered.set(4, () => response(emptyStatistics(4)))
  show(reportUrl('players'))
  await screen.findByRole('table', { name: 'Spielerstatistiken' })
  expect(api.statsCalls()).toEqual(allFilters)
  fireEvent.click(radio('4'))
  // Synchronously, with no loading announcement or skeleton in between.
  expect(screen.getByText('Keine Spielerstatistiken für 4-Spieler-Partien vorhanden.')).toBeInTheDocument()
  expect(screen.queryByText('Statistiken werden geladen…')).not.toBeInTheDocument()
  fireEvent.click(radio('Alle'))
  expect(screen.getByRole('table', { name: 'Spielerstatistiken' })).toBeInTheDocument()
  expect(api.statsCalls()).toEqual(allFilters)
})

test('the selected filter is shown before the other five have loaded', async () => {
  const api = setup()
  const others = deferred()
  for (const size of [2, 3, 4, 5, 6]) api.filtered.set(size, () => others.promise.then(() => response(emptyStatistics(size))))
  const release = () => others.resolve(response(emptyStatistics()))
  show(reportUrl('players'))
  await screen.findByRole('table', { name: 'Spielerstatistiken' })
  // The other reads start only after the selected one, and are still pending.
  expect(api.statsCalls()).toEqual(allFilters)
  fireEvent.click(radio('3'))
  expect(screen.getByText('Statistiken werden geladen…')).toBeInTheDocument()
  await act(async () => release())
  expect(await screen.findByText('Keine Spielerstatistiken für 3-Spieler-Partien vorhanden.')).toBeInTheDocument()
})

test('one failed filter read fails the report; retry reads all six again', async () => {
  const api = setup()
  api.filtered.set(5, () => response({}, 503))
  show(reportUrl('players'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Die Statistiken konnten nicht geladen werden.')
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  api.filtered.delete(5)
  fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
  await screen.findByRole('table', { name: 'Spielerstatistiken' })
  expect(api.statsCalls()).toEqual([...allFilters, ...allFilters])
})

test('mobile reports use cards, explicit sort controls and independent per-report sorts across report and tab switches', async () => {
  mobile()
  const api = setup()
  show(chooser)
  fireEvent.click(await screen.findByRole('button', { name: 'Spieler' }))
  fireEvent.click(screen.getByRole('button', { name: 'Decks' }))
  fireEvent.click(screen.getByRole('link', { name: 'Gesamtsiegquote pro Spieler' }))
  await screen.findByRole('list', { name: 'Spielerstatistiken' })
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  // Sorting sits in the head of the report plate (#496): a column picker and a direction button.
  const plate = screen.getByRole('list', { name: 'Spielerstatistiken' }).closest('[data-bronze-plate]')!
  expect(plate).toContainElement(screen.getByLabelText('Sortieren nach'))
  expect(screen.getByLabelText('Sortieren nach')).toHaveValue('games')
  expect(within(plate as HTMLElement).getByRole('button', { name: 'Reihenfolge: absteigend' })).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Sortieren nach'), { target: { value: 'name' } })
  fireEvent.click(screen.getByRole('button', { name: 'Reihenfolge: absteigend' }))
  expect(screen.getByRole('button', { name: 'Reihenfolge: aufsteigend' })).toBeInTheDocument()
  expect(cardTitles('Spielerstatistiken')).toEqual(['Alex', 'Alex', 'Gelöschtes Profil 2', 'Mara', 'Sam'])
  // Two-line entries: rank seal, name and rate, then the channel and "wins/games", spoken in full.
  const players = within(screen.getByRole('list', { name: 'Spielerstatistiken' })).getAllByRole('listitem')
  expect(players.map(row => row.querySelector('[data-seal]')!.textContent)).toEqual(['1', '2', '3', '4', '5'])
  expect(spoken(players[3])).toBe('Mara50 %9 Siege aus 18 Spielen')
  expect(players[3].querySelector('[data-counts]')).toHaveTextContent('9/18')
  expect(within(screen.getByRole('list', { name: 'Spielerstatistiken' })).getAllByRole('button', { name: /Kennung anzeigen/ })).toHaveLength(2)
  fireEvent.click(screen.getByRole('link', { name: 'Zurück zu Statistiken' }))
  fireEvent.click(await screen.findByRole('link', { name: 'Gesamtsiegquote pro Deck' }))
  await screen.findByRole('list', { name: 'Deckstatistiken' })
  expect(screen.getByLabelText('Sortieren nach')).toHaveValue('winRate')
  expect(cardTitles('Deckstatistiken')).toEqual(['Yuriko', 'Atraxa, Praetors\' Voice', 'Tymna the WeaverKraum, Ludevic\'s Opus', 'Muldrotha, the Gravetide'])
  const deckRows = within(screen.getByRole('list', { name: 'Deckstatistiken' })).getAllByRole('listitem')
  const archived = deckRows[3]
  // Artwork, Commander and rate; deck name · owner with the identity seals and the archived mark; channel and counts (#496).
  expect(spoken(archived)).toBe('Muldrotha, the Gravetide25 %Deck: Friedhof, Besitzer: SamArchiviert3 Siege aus 12 Spielen')
  expect(archived.querySelector('[data-counts]')).toHaveTextContent('3/12')
  expect(deckRows.every(row => row.querySelector('[data-deck-seals]') && !row.querySelector('[data-seal]:not([data-deck-seals] *)'))).toBe(true)
  expect(deckRows.every(row => row.querySelector('img, [role="img"]')!.closest('[aria-hidden="true"]'))).toBe(true)
  expect(deckRows[2]).toHaveTextContent('Besitzer: Gelöschtes Profil 2')
  expect(screen.queryByText('Commander')).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Sortieren nach'), { target: { value: 'name' } })
  fireEvent.click(screen.getByRole('button', { name: 'Reihenfolge: absteigend' }))
  expect(cardTitles('Deckstatistiken')[0]).toBe('Muldrotha, the Gravetide') // Saved deck name "Friedhof" sorts first.
  await act(async () => { await history.navigate(groupUrl(group.id, 'members')) })
  await screen.findByRole('list', { name: 'Aktive Mitglieder' })
  await act(async () => { await history.navigate(reportUrl('players'), { state: { statisticsOrigin: { kind: 'chooser', expanded: ['players'] } } }) })
  await screen.findByRole('list', { name: 'Spielerstatistiken' })
  expect(screen.getByLabelText('Sortieren nach')).toHaveValue('name')
  expect(screen.getByRole('button', { name: 'Reihenfolge: aufsteigend' })).toBeInTheDocument()
  expect(api.statsCalls().every(url => allFilters.includes(url))).toBe(true)
})

const plates = () => Array.from(document.querySelectorAll('[data-bronze-plate]'))
test.each([
  ['players', 3, 'Spielerstatistiken', 'Noch keine Spielerstatistiken. Erfasst ein Spiel in dieser Gruppe, um Ergebnisse zu sehen.'],
  ['decks', 3, 'Deckstatistiken', 'Noch keine Deckstatistiken. Erfasst ein Spiel in dieser Gruppe, um Ergebnisse zu sehen.'],
  ['starting-seats', 2, null, 'Noch keine Startplätze aufgezeichnet.'],
  ['mana-colors', 6, 'Siegrate nach Manafarbe', 'Noch keine Manafarben aufgezeichnet.'],
])('the phone %s report is one bronze plate while loading, with data and when empty (#495)', async (report, placeholders, list, empty) => {
  mobile()
  const api = setup(), pending = deferred()
  api.next(apiPath, () => pending.promise)
  const view = show(reportUrl(report))
  await screen.findByText('Statistiken werden geladen…')
  expect(plates()).toHaveLength(1)
  expect(plates()[0]).toHaveAttribute('aria-hidden', 'true')
  // Placeholder entries are separated by single engraved lines; none above the first.
  const entries = Array.from(plates()[0].querySelector('[data-bronze-field]')!.children)
  expect(entries.map(entry => getComputedStyle(entry).borderTopStyle)).toEqual(Array.from({ length: placeholders }, (_, index) => index === 0 ? 'none' : 'solid'))
  await act(async () => pending.resolve(response(richStatistics())))
  await screen.findByText('Statistiken geladen.')
  expect(plates()).toHaveLength(1)
  if (list) {
    // Every entry sits on the report's one plate; the sort controls and filter stay outside it.
    const entries = within(screen.getByRole('list', { name: list })).getAllByRole('listitem')
    expect(entries.length).toBeGreaterThan(1)
    expect(entries.every(entry => entry.closest('[data-bronze-plate]') === plates()[0] && !entry.hasAttribute('data-bronze-plate'))).toBe(true)
  } else {
    const sections = screen.getAllByRole('region', { name: /Spieler ·/ })
    expect(sections).toHaveLength(2)
    expect(sections.every(section => section.closest('[data-bronze-plate]') === plates()[0] && !section.hasAttribute('data-bronze-plate'))).toBe(true)
  }
  expect(screen.getByRole('group', { name: 'Spielerzahl' }).closest('[data-bronze-plate]')).toBeNull()
  view.unmount()
  setup(emptyStatistics())
  show(reportUrl(report))
  expect(await screen.findByText(empty)).toBeInTheDocument()
  expect(plates()).toHaveLength(1)
})

test('duplicate deck identities get disclosures only when Commanders, name and owner all collide', async () => {
  const data = richStatistics()
  data.decks = [data.decks[1], { ...data.decks[1], deckId: uid(105), ownerUserId: uid(15) }, { ...data.decks[1], deckId: uid(106), ownerUsername: 'Other owner' }]
  setup(data)
  show(reportUrl('decks'))
  const table = await screen.findByRole('table', { name: 'Deckstatistiken' })
  const buttons = within(table).getAllByRole('button', { name: /Kennung anzeigen/ })
  expect(buttons).toHaveLength(2)
  fireEvent.click(buttons[1])
  expect(screen.getByText(`Deckkennung: ${uid(105)}`)).toBeInTheDocument()
  expect(screen.getByText(`Besitzerkennung: ${uid(15)}`)).toBeInTheDocument()
})

test('starting seats show separate observed table sizes in seat order, with no-observation seats never shown as 0 %', async () => {
  const api = setup()
  api.filtered.set(3, () => response({ ...emptyStatistics(3), startPositions: [{ playerCount: 3, seats: seats(3, [5, 5, 5], [0, 5, 0]) }] }))
  api.filtered.set(6, () => response(emptyStatistics(6)))
  show(reportUrl('starting-seats'))
  const sections = await screen.findAllByRole('region', { name: /Spieler ·/ })
  expect(sections.map(section => within(section).getByRole('heading').textContent)).toEqual(['3 Spieler · 12 Partien', '4 Spieler · 12 Partien'])
  const seatItems = within(sections[1]).getAllByRole('listitem')
  expect(seatItems.map(spoken)).toEqual([
    'Platz 125 %3 Siege aus 12 Spielen', 'Platz 216,67 %2 Siege aus 12 Spielen', 'Platz 38,33 %1 Sieg aus 12 Spielen', 'Platz 4Keine Beobachtung0 Siege aus 0 Spielen'])
  // Upright channels side by side (#496); the unobserved seat has a hatched empty channel, no fill and "–".
  expect(seatItems.map(row => row.querySelector('[data-rate-channel="upright"]') !== null)).toEqual([true, true, true, false])
  expect(seatItems.map(row => row.querySelector('[data-unobserved-channel]') !== null)).toEqual([false, false, false, true])
  expect(seatItems[3].querySelector('[data-rate-fill], [data-rate-counter]')).toBeNull()
  expect(seatItems[3]).toHaveTextContent('Platz 4–')
  expect(seatItems.map(row => row.querySelector('[data-counts]')!.textContent)).toEqual(['3/12', '2/12', '1/12', '0/0'])
  expect((seatItems[0].querySelector('[data-rate-fill]') as HTMLElement).style.height).toBe('25%')
  expect(screen.queryByLabelText('Sortieren nach')).not.toBeInTheDocument()
  fireEvent.click(radio('3'))
  await screen.findByRole('heading', { name: '3 Spieler · 5 Partien' })
  expect(screen.getAllByRole('region', { name: /Spieler ·/ })).toHaveLength(1)
  // Measured zero stays a valid rate (the exact accessible text, not the animated counter).
  expect(screen.getAllByText('0 %', { ignore: '[aria-hidden="true"]' })).toHaveLength(2)
  fireEvent.click(radio('6'))
  expect(await screen.findByText('Keine Startplatzdaten für 6-Spieler-Partien vorhanden.')).toBeInTheDocument()
})

test('Mana colors list only observed colors in ranked order with names and letters', async () => {
  setup()
  show(reportUrl('mana-colors'))
  const list = await screen.findByRole('list', { name: 'Siegrate nach Manafarbe' })
  const rows = within(list).getAllByRole('listitem')
  expect(rows.map(spoken)).toEqual([
    'Weiß58,33 %7 Siege aus 12 Spielen', 'Blau52,38 %11 Siege aus 21 Spielen', 'Grün43,75 %7 Siege aus 16 Spielen',
    'Schwarz33,33 %6 Siege aus 18 Spielen', 'Farblos0 %0 Siege aus 4 Spielen'])
  // Each row carries its decorative Mana seal with the letter.
  expect(rows.map(row => row.querySelector('[data-seal]')!.textContent)).toEqual(['W', 'U', 'G', 'B', 'C'])
  expect(within(list).queryByRole('link')).not.toBeInTheDocument()
  expect(screen.getByText(/Mehrfarbige Decks zählen je enthaltener Farbe/)).toBeInTheDocument()
})

test('deck rows show their colour identity as seals and a liquid channel', async () => {
  const data = richStatistics()
  data.decks[0].commanders = [savedCommander('Muldrotha, the Gravetide', ['U', 'B', 'G'])]
  data.decks[1].commanders = [savedCommander('Atraxa, Praetors\' Voice', ['W', 'U', 'B', 'G'])]
  const [tymna, kraum] = data.decks[2].commanders
  data.decks[2].commanders = [{ ...tymna, colorIdentity: ['W', 'B'], effectiveColorIdentity: ['W', 'B'] }, { ...kraum, colorIdentity: ['U', 'R'], effectiveColorIdentity: ['U', 'R'] }]
  setup(data)
  show(reportUrl('decks'))
  const table = await screen.findByRole('table', { name: 'Deckstatistiken' })
  const rows = within(table).getAllByRole('row').slice(1)
  // Default sort: win rate descending (Yuriko, Atraxa, Partner Control, Muldrotha).
  expect(rows.map(row => row.querySelector('[data-deck-seals]')!.getAttribute('data-deck-seals'))).toEqual(['C', 'WUBG', 'WUBR', 'UBG'])
  expect(rows.every(row => row.querySelector('[data-rate-channel]'))).toBe(true)
  expect(rows.map(row => (row.querySelector('[data-rate-fill]') as HTMLElement).style.width)).toEqual(['100%', '66.67%', '50%', '25%'])
})

const whiteAt20 = () => ({ ...richStatistics(), startPositions: emptyStatistics(4).startPositions,
  manaColors: richStatistics().manaColors.map(row => row.color === 'W' ? { ...row, games: 10, wins: 2, winRatePercent: 20 } : row) })
function manaCounter(color: string) {
  return screen.getByRole('list', { name: 'Siegrate nach Manafarbe' }).querySelector(`[data-color="${color}"] [data-rate-counter]`)!
}

// The bounded frame clock advances at most 32ms per rendered frame, so the 605ms fill needs at
// least 19 frames. A loaded CI worker renders jsdom frames slowly enough to exceed waitFor's
// default 1s while the animation is still on its last frames; allow it to settle.
const settled = { timeout: 5000 }

test('a player-count change animates the counter and fill from the last painted value and settles on the exact rate', async () => {
  const api = setup()
  api.filtered.set(4, () => response(whiteAt20()))
  show(reportUrl('mana-colors'))
  await screen.findByRole('list', { name: 'Siegrate nach Manafarbe' })
  expect(manaCounter('W').textContent).toBe('58,33 %') // The initial load paints final values at once.
  fireEvent.click(radio('4'))
  const list = await screen.findByRole('list', { name: 'Siegrate nach Manafarbe' })
  // The accessible text is exact at once; the decorative counter starts from the painted value.
  expect(within(list).getByText('20 %', { ignore: '[aria-hidden="true"]' })).toBeInTheDocument()
  expect(manaCounter('W').textContent).not.toBe('20 %')
  await waitFor(() => expect((list.querySelector('[data-color="W"] [data-rate-fill]') as HTMLElement).style.width).toBe('20%'), settled)
  expect(manaCounter('W').textContent).toBe('20 %')
  expect(manaCounter('U').textContent).toBe('52,38 %') // An unchanged rate stays exact throughout.
})

test('with reduced motion a player-count change shows the final values at once', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') || query.includes('min-width'), media: query, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true } }))
  const api = setup()
  api.filtered.set(4, () => response(whiteAt20()))
  show(reportUrl('mana-colors'))
  await screen.findByRole('list', { name: 'Siegrate nach Manafarbe' })
  fireEvent.click(radio('4'))
  await screen.findByRole('list', { name: 'Siegrate nach Manafarbe' })
  expect(manaCounter('W').textContent).toBe('20 %')
})

const fillWidth = (row: Element) => (row.querySelector('[data-rate-fill]') as HTMLElement).style.width
const fillHeight = (row: Element) => (row.querySelector('[data-rate-fill]') as HTMLElement).style.height
const counterText = (row: Element) => row.querySelector('[data-rate-counter]')!.textContent

test('only rows visible in the previous result animate from it: a seat after an empty table size fills from empty with its exact rate', async () => {
  setup()
  show(reportUrl('starting-seats'))
  const first = () => within(screen.getAllByRole('list', { name: /Startplätze bei/ })[0]).getAllByRole('listitem')[0]
  await screen.findByRole('heading', { name: '3 Spieler · 12 Partien' })
  expect(counterText(first())).toBe('41,67 %')
  fireEvent.click(radio('5'))
  expect(await screen.findByText('Keine Startplatzdaten für 5-Spieler-Partien vorhanden.')).toBeInTheDocument()
  fireEvent.click(radio('4'))
  await screen.findByRole('heading', { name: '4 Spieler · 12 Partien' })
  // The seat in that place had no observation: no 41,67 % from two filters ago.
  expect(counterText(first())).toBe('25 %')
  expect(fillHeight(first())).toBe('0%')
  await waitFor(() => expect(fillHeight(first())).toBe('25%'), settled)
})

test('sorting during a player-count transition settles every row on its exact value', async () => {
  const api = setup()
  const data = richStatistics()
  api.filtered.set(4, () => response({ ...data, startPositions: emptyStatistics(4).startPositions,
    players: data.players.map(player => player.username === 'Mara' ? { ...player, wins: 2, winRatePercent: 11.11 } : player) }))
  show(reportUrl('players'))
  const table = await screen.findByRole('table', { name: 'Spielerstatistiken' })
  const mara = () => within(screen.getByRole('table', { name: 'Spielerstatistiken' })).getByText('Mara').closest('tr')!
  expect(counterText(mara())).toBe('50 %')
  fireEvent.click(radio('4'))
  expect(counterText(mara())).not.toBe('11,11 %')
  fireEvent.click(within(table).getByRole('button', { name: 'Siegrate' }))
  expect(counterText(mara())).toBe('11,11 %')
  expect(fillWidth(mara())).toBe('11.11%')
  expect(mara().getAnimations?.() ?? []).toEqual([])
})

test('a retry after a filter change paints the loaded values without a transition', async () => {
  const api = setup()
  api.filtered.set(5, () => response({}, 503))
  show(reportUrl('mana-colors'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Die Statistiken konnten nicht geladen werden.')
  fireEvent.click(radio('4'))
  api.filtered.delete(5)
  fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
  const list = await screen.findByRole('list', { name: 'Siegrate nach Manafarbe' })
  const white = list.querySelector('[data-color="W"]')!
  expect(fillWidth(white)).toBe('58.33%')
  expect(counterText(white)).toBe('58,33 %')
})

test('only report channels carry rising bubbles; teasers stay static', async () => {
  setup()
  show()
  const teasers = await screen.findByRole('list', { name: 'Spieler mit den meisten Partien' })
  await waitFor(() => expect(document.querySelectorAll('[data-rate-channel]').length).toBeGreaterThan(0))
  expect(teasers.querySelector('[data-rate-channel]')).not.toBeNull()
  expect(document.querySelectorAll('[data-rate-fill] i')).toHaveLength(0)
  fireEvent.click(teaser('Gesamtsiegquote pro Spieler'))
  const table = await screen.findByRole('table', { name: 'Spielerstatistiken' })
  expect(table.querySelectorAll('[data-rate-fill] i')).toHaveLength(3 * 5)
})

test('Overview spotlight opens the player report with Alle and its Back returns to Overview', async () => {
  const api = setup()
  show(chooser)
  fireEvent.click(await screen.findByRole('button', { name: 'Spieler' }))
  fireEvent.click(screen.getByRole('link', { name: 'Gesamtsiegquote pro Spieler' }))
  await screen.findByRole('table', { name: 'Spielerstatistiken' })
  fireEvent.click(radio('2'))
  expect(radio('2')).toBeChecked()
  fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))
  fireEvent.click(await screen.findByRole('link', { name: /Alle Spielerstatistiken ansehen/ }))
  await screen.findByRole('table', { name: 'Spielerstatistiken' })
  expect(radio('Alle')).toBeChecked()
  expect(api.statsCalls().slice(-6)).toEqual(allFilters)
  const backLink = screen.getByRole('link', { name: 'Zurück zur Übersicht' })
  expect(backLink).toHaveAttribute('href', groupUrl(group.id))
  fireEvent.click(backLink)
  expect(await screen.findByRole('heading', { name: 'Letzte Spiele' })).toBeInTheDocument()
})

test('presentation memory resets for another group and a new session', async () => {
  const api = setup()
  show(reportUrl('players'))
  await screen.findByRole('table', { name: 'Spielerstatistiken' })
  fireEvent.click(radio('3'))
  expect(radio('3')).toBeChecked()
  await act(async () => { await history.navigate(reportUrl('decks').replace(group.id, api.other.id)) })
  await screen.findByText('Noch keine Deckstatistiken. Erfasst ein Spiel in dieser Gruppe, um Ergebnisse zu sehen.')
  expect(radio('Alle')).toBeChecked()
  await act(async () => { await history.navigate(reportUrl('players')) })
  await screen.findByRole('table', { name: 'Spielerstatistiken' })
  fireEvent.click(radio('4'))
  expect(radio('4')).toBeChecked()
  fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Owner' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Abmelden' }))
  await screen.findByText('Du wurdest abgemeldet.')
  const form = within(screen.getByRole('heading', { name: 'Willkommen zurück!' }).closest('section')!)
  fireEvent.change(form.getByLabelText('E-Mail'), { target: { value: 'owner@example.test' } })
  fireEvent.change(form.getByLabelText('Passwort'), { target: { value: 'correct horse battery' } })
  fireEvent.click(form.getByRole('button', { name: 'Anmelden' }))
  // The signed-in shell commits before the router's transition to the Playgroups list; navigating
  // earlier would be replaced by the redirect from the sign-in path, so wait until it settles.
  await screen.findByRole('navigation', { name: 'Main navigation' })
  await waitFor(() => expect(history.path).toBe('/playgroups'))
  await act(async () => { await history.navigate(reportUrl('players')) })
  await screen.findByRole('table', { name: 'Spielerstatistiken' })
  expect(radio('Alle')).toBeChecked()
})

test.each([403, 404])('statistics %s retires the group and returns to the collection with the access notice', async status => {
  const api = setup()
  api.next(apiPath, () => response({}, status))
  show(reportUrl('decks'))
  expect(await screen.findByText('Du hast keinen Zugriff mehr auf diese Playgroup.')).toBeInTheDocument()
  await waitFor(() => expect(history.path).toBe('/playgroups'))
  expect(screen.queryByRole('heading', { name: group.name })).not.toBeInTheDocument()
})

test('statistics 401 expires the session at the protected report path', async () => {
  const api = setup()
  api.next(apiPath, () => response({}, 401))
  show(reportUrl('mana-colors'))
  expect(await screen.findByText('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.')).toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Siegrate nach Manafarbe' })).not.toBeInTheDocument()
})

test.each([200, 401])('leaving a loading report ignores a late status %s response', async status => {
  const api = setup(), late = deferred()
  api.next(apiPath, () => late.promise)
  show(reportUrl('players'))
  await screen.findByText('Statistiken werden geladen…')
  const signal = api.fetchMock.mock.calls.find(([url]) => url === apiPath)![1]!.signal!
  await goTo('Decks')
  expect(signal.aborted).toBe(true)
  await act(async () => late.resolve(response(richStatistics(), status)))
  expect(screen.queryByText(/session expired/i)).not.toBeInTheDocument()
  expect(screen.queryByRole('table', { name: 'Spielerstatistiken' })).not.toBeInTheDocument()
})

test('rapid chooser toggles compose, so every opened category stays open and survives report Back', async () => {
  setup()
  show(chooser)
  await screen.findByRole('heading', { name: 'Alle Statistiken' })
  act(() => {
    fireEvent.click(screen.getByRole('button', { name: 'Spieler' }))
    fireEvent.click(screen.getByRole('button', { name: 'Decks' }))
    fireEvent.click(screen.getByRole('button', { name: 'Gruppe' }))
  })
  for (const name of ['Spieler', 'Decks', 'Gruppe']) expect(screen.getByRole('button', { name })).toHaveAttribute('aria-expanded', 'true')
  await waitFor(() => expect(history.state).toEqual({ statisticsChooser: ['players', 'decks', 'group'] }))
  fireEvent.click(screen.getByRole('link', { name: 'Gesamtsiegquote pro Spieler' }))
  await screen.findByRole('table', { name: 'Spielerstatistiken' })
  await back()
  for (const name of ['Spieler', 'Decks', 'Gruppe']) expect(await screen.findByRole('button', { name })).toHaveAttribute('aria-expanded', 'true')
})

test('colliding deck teaser identities get suffixes long enough to differ', async () => {
  const data = richStatistics()
  const twin = { ...data.decks[1], deckId: '11111111-1111-4111-8111-11111111abcd' }
  data.decks = [twin, { ...twin, deckId: '22222222-2222-4222-8222-22222222abcd' }]
  setup(data)
  show()
  const rows = within(await screen.findByRole('list', { name: 'Decks mit der höchsten Siegrate' })).getAllByRole('listitem')
  expect(rows.map(row => row.textContent!.match(/\(…([0-9a-f-]+)\)/)![1])).toEqual(['1abcd', '2abcd'])
})

// #582: the usual length of the group's games.
const minutes = (value: number) => value * 60_000
const withDuration = (duration: Partial<GroupStatistics['duration']>, size?: number): GroupStatistics =>
  ({ ...emptyStatistics(size), duration: { ...emptyStatistics().duration, ...duration } })
const definitions = () => screen.getAllByRole('term').map(term => [term.textContent, term.nextElementSibling?.textContent])
const halves = 'Etwa die Hälfte der Spiele war kürzer, die andere Hälfte länger.'

test('the duration report shows median, average and the measured share on one plate', async () => {
  const api = setup(withDuration({ games: 4, measuredGames: 3, medianMillis: minutes(60), averageMillis: minutes(70) }))
  show(reportUrl('game-duration'))
  expect(await screen.findByRole('heading', { name: 'Spieldauer', level: 3 })).toBeInTheDocument()
  expect(screen.getByText('Vom Start bis zum Ende der Partie')).toBeInTheDocument()
  await screen.findByText('Median')
  expect(definitions()).toEqual([['Median', '1 Std. 0 Min.'], ['Durchschnitt', '1 Std. 10 Min.'], ['Gemessen', '3 von 4 Spielen']])
  expect(screen.getByText(halves)).toBeInTheDocument()
  expect(plates()).toHaveLength(1)
  await waitFor(() => expect(api.statsCalls().toSorted()).toEqual(allFilters.toSorted()))
})

test.each([
  ['a single measured game', { games: 1, measuredGames: 1, medianMillis: minutes(45), averageMillis: minutes(45) }, '45 Min.', '45 Min.', '1 von 1 Spiel', false],
  ['a zero duration', { games: 2, measuredGames: 1, medianMillis: 0, averageMillis: 0 }, 'unter 1 Min.', 'unter 1 Min.', '1 von 2 Spielen', false],
  ['times with seconds', { games: 2, measuredGames: 2, medianMillis: minutes(86) - 1, averageMillis: minutes(86) }, '1 Std. 25 Min.', '1 Std. 26 Min.', '2 von 2 Spielen', true],
] as const)('the duration report presents %s', async (_, duration, median, average, share, explained) => {
  setup(withDuration(duration))
  show(reportUrl('game-duration'))
  await screen.findByText('Median')
  expect(definitions()).toEqual([['Median', median], ['Durchschnitt', average], ['Gemessen', share]])
  expect(screen.queryByText(halves) !== null).toBe(explained)
})

test('the duration report tells unmeasured games from no games and follows the filter without another read', async () => {
  const api = setup(withDuration({ games: 13, measuredGames: 1, medianMillis: minutes(30), averageMillis: minutes(30) }))
  api.filtered.set(3, () => response(withDuration({ games: 12 }, 3)))
  api.filtered.set(4, () => response(withDuration({ games: 1 }, 4)))
  api.filtered.set(6, () => response(withDuration({}, 6)))
  show(reportUrl('game-duration'))
  await screen.findByText('1 von 13 Spielen')
  await waitFor(() => expect(api.statsCalls()).toHaveLength(6))
  fireEvent.click(radio('3'))
  expect(await screen.findByRole('heading', { name: 'Noch keine Spieldauer gemessen', level: 4 })).toBeInTheDocument()
  expect(screen.getByText('0 von 12 Spielen gemessen. Startet eine Partie mit „Jetzt starten“, dann läuft die Zeit mit.')).toBeInTheDocument()
  expect(screen.queryByRole('term')).not.toBeInTheDocument()
  fireEvent.click(radio('4'))
  expect(await screen.findByText(/^0 von 1 Spiel gemessen\./)).toBeInTheDocument()
  fireEvent.click(radio('6'))
  expect(await screen.findByText('Keine Spiele mit 6 Spielern vorhanden.')).toBeInTheDocument()
  expect(plates()).toHaveLength(1)
  expect(api.statsCalls()).toHaveLength(6)
})

test('the duration report covers loading, a failed read with retry and an empty group', async () => {
  const api = setup(withDuration({})), pending = deferred()
  api.next(apiPath, () => pending.promise)
  show(reportUrl('game-duration'))
  await screen.findByText('Statistiken werden geladen…')
  expect(plates()).toHaveLength(1)
  expect(plates()[0]).toHaveAttribute('aria-hidden', 'true')
  await act(async () => pending.resolve(response({}, 503)))
  expect(await screen.findByRole('alert')).toHaveTextContent('Die Statistiken konnten nicht geladen werden.')
  expect(plates()).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }))
  expect(await screen.findByText('Noch keine Spiele aufgezeichnet.')).toBeInTheDocument()
})
