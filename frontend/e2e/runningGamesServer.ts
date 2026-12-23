import type { Page } from '@playwright/test'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'

// Synthetic, non-sensitive fixtures; every API read and write is intercepted.
export const id = (n: number) => `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`
const card = (name: string, position = 1) => ({ name, position, oracleId: id(400 + position), selectionRef: { scryfallCardId: id(300) }, scryfallCardId: id(300),
  canBeSoleCommander: true, requiresChosenColor: false, chosenColor: null, colorIdentity: [], effectiveColorIdentity: [],
  artworkFaceIndex: null, artCropUrl: null, illustrationId: null, artist: null, scryfallUri: null, pairing: { roles: [], partnerWith: [], variants: [] } })
export const people = ['Gandalf', 'Legolas', 'Gimli', 'Frodo', 'Boromir', 'Aragorn', 'Éowyn', 'Faramir']
const commanders = [['Krenko, Mob Boss'], ['Ezuri, Renegade Leader'], ['Depala, Pilot Exemplar'], ['Frodo, Adventurous Hobbit', 'Sam, Loyal Attendant'],
  ['Boromir, Warden of the Tower'], ['Atraxa, Praetors’ Voice'], ['Éowyn, Shieldmaiden'], ['Faramir, Prince of Ithilien']]
export const group = { id: id(10), name: 'Die Gefährten', role: 'MEMBER',
  members: people.map((username, i) => ({ userId: id(i + 1), username, role: i ? 'MEMBER' : 'OWNER', quickProfile: false })) }
export const deck = (n: number) => ({ id: id(100 + n), name: `Deck von ${people[n - 1]}`, colorIdentity: [], commanders: commanders[n - 1].map((name, i) => card(name, i + 1)) })

const statistics = { players: [], decks: [],
  startPositions: [2, 3, 4, 5, 6].map(playerCount => ({ playerCount, seats: Array.from({ length: playerCount }, (_, i) => ({ startPosition: i + 1, games: 0, wins: 0, winRatePercent: null })) })),
  manaColors: ['W', 'U', 'B', 'R', 'G', 'C'].map(color => ({ color, games: 0, wins: 0, winRatePercent: null })),
  duration: { games: 0, measuredGames: 0, medianMillis: null, averageMillis: null } }

export type Running = {
  id: string; groupId: string; starterId: string; version: number; state: string; startedAt: string; endedAt: string | null; durationMillis: number | null
  measuredUntil: string; expiresAt: string; startedOn: string; gameId: string | null; participants: object[]
}
const seat = (n: number, index: number, more: object = {}) => ({ userId: id(n), username: people[n - 1], quickProfile: false, deleted: false, deletedNumber: null,
  startPosition: index + 1, deckId: deck(n).id, deck: { ...deck(n), archived: false }, startedCommanders: commanders[n - 1], ...more })
export const seats = (players: number[], more: Record<number, object> = {}) => players.map((n, index) => seat(n, index, more[n]))
const HOUR = 3_600_000
export function running(n: number, startedAt: string, players = [1, 2, 3, 4], more: Partial<Running> = {}): Running {
  const started = Date.parse(startedAt)
  return { id: id(n), groupId: group.id, starterId: id(1), version: 1, state: 'RUNNING', startedAt, endedAt: null, durationMillis: null,
    measuredUntil: new Date(started + 12 * HOUR).toISOString(), expiresAt: new Date(started + 168 * HOUR).toISOString(), startedOn: startedAt.slice(0, 10),
    gameId: null, participants: seats(players), ...more }
}
export const ended = (game: Running, minutes: number): Running => ({ ...game, state: 'AWAITING_RESULT', version: game.version + 1,
  endedAt: new Date(Date.parse(game.startedAt) + minutes * 60_000).toISOString(), durationMillis: minutes * 60_000 })

/** A small running games server with one clock: `now` is also the page's date. */
export async function mockRunningGames(page: Page, now: string, games: Running[] = [], roster: object = group) {
  const server = { now, games, roster, lost: 0, conflicts: null as object[] | null, writes: [] as { path: string; key: string | undefined; body: Record<string, unknown> }[] }
  const history: object[] = []
  const replies = new Map<string, object>()
  const base = `/api/groups/${group.id}`
  await page.clock.setFixedTime(new Date(now))
  await page.route('**/api/**', async route => {
    if (await fulfillNoOwnershipTransfer(route)) return
    const request = route.request(), path = new URL(request.url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { id: id(1), username: 'Gandalf' } })
    if (path === '/api/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'synthetic' } })
    if (path === base) return route.fulfill({ json: server.roster })
    if (path === `${base}/statistics`) return route.fulfill({ json: statistics })
    if (path.endsWith('/games/history')) return route.fulfill({ json: { games: history, nextCursor: null } })
    const member = path.match(/\/members\/([^/]+)\/decks$/)
    if (member) return route.fulfill({ json: [deck(Number(member[1].slice(-2)))] })
    if (!path.startsWith(`${base}/running-games`)) return route.fulfill({ json: [] })
    const [gameId, step] = path.slice(`${base}/running-games/`.length).split('/')
    const game = server.games.find(candidate => candidate.id === gameId)
    if (request.method() === 'GET') {
      if (gameId) return route.fulfill(game ? { json: game } : { status: 404, json: {} })
      return route.fulfill({ json: server.games.filter(candidate => ['RUNNING', 'AWAITING_RESULT'].includes(candidate.state)) })
    }
    const body = request.postDataJSON() as Record<string, unknown>
    const key = request.headers()['idempotency-key']
    server.writes.push({ path, key, body })
    const reply = (json: object, status = 200) => {
      if (key) replies.set(key, json)
      if (server.lost > 0) { server.lost--; return route.abort() }
      return route.fulfill({ status, json })
    }
    const put = (next: Running) => { server.games = [...server.games.filter(candidate => candidate.id !== next.id), next]; return next }
    const known = key && replies.get(key)
    if (known) return reply(known)
    if (!gameId) {
      const lineup = (body.participants as { userId: string }[]).map(player => Number(player.userId.slice(-2)))
      return reply(put(running(60 + server.games.length, server.now, lineup)), 201)
    }
    if (!game) return route.fulfill({ status: 404, json: {} })
    const refuse = (code: string, more: object = {}) => route.fulfill({ status: 409, json: { detail: 'Conflict', code, ...more } })
    if (!['RUNNING', 'AWAITING_RESULT'].includes(game.state)) return refuse('RUNNING_GAME_CLOSED', { state: game.state })
    if (body.version !== game.version) return refuse('RUNNING_GAME_STALE')
    const minutes = (Date.parse(server.now) - Date.parse(game.startedAt)) / 60_000
    if (step === 'stop') return reply(put({ ...ended(game, minutes), ...(minutes > 720 && { durationMillis: null }) }))
    if (step === 'resume') return reply(put({ ...game, state: 'RUNNING', version: game.version + 1, endedAt: null, durationMillis: null }))
    if (step === 'cancel') return reply(put({ ...game, state: 'CANCELLED', version: game.version + 1, participants: [] }))
    if (server.conflicts && !body.confirmedDecks) return refuse('RUNNING_GAME_DECK_CONFLICT', { conflicts: server.conflicts })
    const input = body.game as { result: string; alternateWinCon: boolean; playedOn?: string; participants: { userId: string; deckId: string; startPosition: number; placement?: number }[] }
    const saved = { id: id(20), groupId: group.id, creatorId: id(1), recordedAt: '2026-11-20T19:30:00Z', playedOn: input.playedOn ?? game.startedOn, result: input.result,
      alternateWinCon: input.alternateWinCon, winnerUserId: input.participants.find(player => player.placement === 1)?.userId ?? null,
      participants: input.participants.map(player => ({ ...player, placement: player.placement ?? null, stillInGame: player.placement === 1 ? true : null,
        username: people[Number(player.userId.slice(-2)) - 1], deck: { ...deck(Number(player.deckId.slice(-2))), archived: false } })) }
    history.unshift(saved)
    put({ ...game, state: 'COMPLETED', version: game.version + 1, gameId: saved.id, participants: [] })
    return reply(saved, 201)
  })
  return server
}
