import { vi } from 'vitest'
import type { RunningGame, RunningSeat } from '../features/games/runningGames'
import type { GameInput } from '../features/games/api'
import type { GroupDetails } from '../features/groups/api'
import { deckFor, gameApi, group, members, recorded, response, uid } from './gameFixtures'

const HOUR = 3_600_000
export const seatFor = (n: number, startPosition: number, overrides: Partial<RunningSeat> = {}): RunningSeat => ({
  startPosition, userId: uid(n), username: members[n - 1]?.username ?? 'Left', quickProfile: false,
  deckId: deckFor(n).id, deck: { ...deckFor(n), archived: false }, startedCommanders: [`Commander ${n}`], ...overrides,
})
export function runningGame(overrides: Partial<RunningGame> = {}, started = Date.now() - 85 * 60_000): RunningGame {
  const at = (millis: number) => new Date(millis).toISOString()
  return { id: uid(50), groupId: group.id, starterId: uid(1), version: 1, state: 'RUNNING', startedAt: at(started), endedAt: null,
    durationMillis: null, measuredUntil: at(started + 12 * HOUR), expiresAt: at(started + 7 * 24 * HOUR), startedOn: at(started).slice(0, 10),
    gameId: null, participants: [seatFor(1, 1), seatFor(2, 2)], ...overrides }
}
export const stopped = (game: RunningGame, millis = 85 * 60_000): RunningGame => ({ ...game, state: 'AWAITING_RESULT', version: game.version + 1,
  endedAt: new Date(Date.parse(game.startedAt) + millis).toISOString(), durationMillis: millis })
export const problem = (code: string, more: object = {}) => response({ detail: 'Conflict', code, ...more }, 409)

/**
 * The full App against a small in-memory running games server: versions, idempotency keys and states behave as in
 * docs/product/running-games-api.md. `next` replaces single answers, `fail` loses responses after the server applied them.
 */
export function runningGamesServer(initial: RunningGame[] = [], roster: GroupDetails = group) {
  const api = gameApi()
  const server = { games: initial, group: roster, user: { id: uid(1), username: 'Owner' } as { id: string; username: string } | null,
    requests: [] as { step: string; key?: string; body: Record<string, unknown> }[], lost: 0 }
  const starts = new Map<string, string>()
  const results = new Map<string, unknown>()
  const base = `/api/groups/${group.id}/running-games`
  const put = (game: RunningGame) => { server.games = [...server.games.filter(other => other.id !== game.id), game]; return game }
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    if (path === '/api/me') return response(server.user ?? {}, server.user ? 200 : 401)
    if (path === '/api/session' && method === 'POST') { server.user = { id: uid(1), username: 'Owner' }; return response(server.user) }
    if (path === '/api/groups') return response([])
    if (path === `/api/groups/${group.id}` && server.group !== group) return response(server.group)
    if (!path.startsWith(base) || api.has(path, method)) return api.fetchMock(path, init)
    const [id, step] = path.slice(base.length + 1).split('/')
    const open = (game: RunningGame) => game.state === 'RUNNING' || game.state === 'AWAITING_RESULT'
    const game = server.games.find(candidate => candidate.id === id)
    if (method === 'GET') return id ? response(game ?? {}, game ? 200 : 404) : response(server.games.filter(open))
    const body = JSON.parse(init!.body as string) as Record<string, unknown>
    const key = new Headers(init?.headers).get('Idempotency-Key') ?? undefined
    server.requests.push({ step: step ?? 'start', key, body })
    const reply = (value: unknown, status = 200) => {
      if (server.lost > 0) { server.lost--; throw new TypeError('Failed to fetch') }
      return response(value, status)
    }
    if (!id) {
      const known = starts.get(key!)
      if (known) return reply(server.games.find(candidate => candidate.id === known))
      const seats = body.participants as { userId: string; startPosition: number }[]
      const created = put(runningGame({ id: uid(60 + starts.size), participants: seats.map(seat => seatFor(Number(seat.userId.slice(-2)), seat.startPosition)) }, Date.now()))
      starts.set(key!, created.id)
      return reply(created, 201)
    }
    if (!game) return response({}, 404)
    if (step === 'result' && results.has(key!)) return reply(results.get(key!))
    if (!open(game)) return problem('RUNNING_GAME_CLOSED', { state: game.state })
    if (body.version !== game.version) return problem('RUNNING_GAME_STALE')
    if (step === 'stop') return reply(put(stopped(game, Date.now() - Date.parse(game.startedAt))))
    if (step === 'resume') return reply(put({ ...game, state: 'RUNNING', version: game.version + 1, endedAt: null, durationMillis: null }))
    if (step === 'cancel') return reply(put({ ...game, state: 'CANCELLED', version: game.version + 1, participants: [] }))
    const input = body.game as Pick<GameInput, 'result' | 'alternateWinCon' | 'playedOn'> & { participants: { userId: string; deckId: string; placement?: number; startPosition: number; stillInGame?: boolean; winner?: boolean }[] }
    const winner = input.participants.find(player => player.placement === 1 || player.winner)?.userId ?? null
    const saved = recorded({ id: uid(70 + results.size), creatorId: game.starterId, result: input.result, alternateWinCon: input.alternateWinCon, winnerUserId: winner,
      playedOn: input.playedOn === undefined ? game.startedOn : input.playedOn, participants: input.participants.map(player => ({
        startPosition: player.startPosition, userId: player.userId, username: 'Player', deckId: player.deckId,
        placement: input.result === 'DRAW' ? null : player.winner ? 1 : player.placement ?? (player.stillInGame ? 2 : null),
        stillInGame: input.result === 'DRAW' ? player.stillInGame! : player.userId === winner ? true : player.stillInGame ?? null,
        deck: { ...deckFor(1), id: player.deckId, archived: false } })) })
    results.set(key!, saved)
    api.state.history = [saved, ...api.state.history]
    put({ ...game, state: 'COMPLETED', version: game.version + 1, gameId: saved.id, participants: [] })
    return reply(saved, 201)
  })
  vi.stubGlobal('fetch', fetchMock)
  return { ...api, server, fetchMock, put, base }
}
