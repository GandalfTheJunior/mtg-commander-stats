import { afterEach, expect, test, vi } from 'vitest'
import { gameApi, group, recorded, response, uid } from '../../test/gameFixtures'
import { problem, runningGame, seatFor } from '../../test/runningGameFixtures'
import { changeRunningGame, DeckConflictError, getRunningGame, isRejected, listRunningGames, saveRunningGameResult, startGame, type ResultInput } from './runningGames'
import { ApiError } from '../../shared/http/client'

afterEach(() => vi.unstubAllGlobals())
const base = `/api/groups/${group.id}/running-games`
const start = { participants: [{ userId: uid(1), deckId: uid(101), startPosition: 1 }, { userId: uid(2), deckId: uid(102), startPosition: 2 }], playedOnTimeZone: 'Europe/Berlin' }
const result: ResultInput = { version: 2, game: { result: 'WIN', alternateWinCon: false, participants: start.participants.map((player, i) => ({ ...player, placement: i + 1 })) } }

test.each([201, 200])('accepts a started and a replayed start (%d) and sends its key', async status => {
  const api = gameApi()
  const send = vi.fn((_init?: RequestInit) => { void _init; return response(runningGame(), status) })
  api.next(base, send, 'POST')
  await expect(startGame(group.id, start, uid(90))).resolves.toMatchObject({ id: uid(50), state: 'RUNNING' })
  const init = send.mock.calls[0][0]!
  expect(new Headers(init.headers).get('Idempotency-Key')).toBe(uid(90))
  expect(JSON.parse(init.body as string)).toEqual(start)
})

test('sends the version with a step and reads a deleted deck', async () => {
  const api = gameApi()
  const send = vi.fn((_init?: RequestInit) => { void _init; return response(runningGame({ version: 3 })) })
  api.next(`${base}/${uid(50)}/resume`, send, 'POST')
  await changeRunningGame(group.id, uid(50), 'resume', 2)
  expect(JSON.parse(send.mock.calls[0][0]!.body as string)).toEqual({ version: 2 })
  api.next(`${base}/${uid(50)}`, () => response(runningGame({ participants: [seatFor(2, 2), seatFor(1, 1, { deckId: null, deck: null })] })))
  const game = await getRunningGame(group.id, uid(50))
  expect(game.participants.map(seat => [seat.startPosition, seat.deck?.name ?? null, seat.startedCommanders])).toEqual([[1, null, ['Commander 1']], [2, 'Deck 2', ['Commander 2']]])
})

test.each([
  ['another group', { groupId: uid(11) }], ['an unknown state', { state: 'PAUSED' }], ['a negative duration', { durationMillis: -1 }],
  ['a missing end', { state: 'AWAITING_RESULT' }], ['no players', { participants: [] }], ['a gap in the seats', { participants: [seatFor(1, 1), seatFor(2, 3)] }],
  ['a deck without its id', { participants: [seatFor(1, 1, { deckId: null }), seatFor(2, 2)] }],
])('rejects a running game with %s', async (_name, change) => {
  gameApi().next(base, () => response([{ ...runningGame(), ...change }]))
  await expect(listRunningGames(group.id)).rejects.toThrow('invalid running game')
})

test('a result sends only the documented fields and accepts a replay', async () => {
  const api = gameApi()
  const send = vi.fn((_init?: RequestInit) => { void _init; return response(recorded(), 200) })
  api.next(`${base}/${uid(50)}/result`, send, 'POST')
  await saveRunningGameResult(group.id, uid(50), { ...result, discardDuration: true }, uid(91))
  const body = JSON.parse(send.mock.calls[0][0]!.body as string) as Record<string, object>
  expect(body).toEqual({ version: 2, discardDuration: true, game: { result: 'WIN', alternateWinCon: false, participants: result.game.participants } })
})

test('a deck conflict lists its decks; only definite refusals count as rejected', async () => {
  const api = gameApi()
  const changed = { startPosition: 1, userId: uid(1), deckId: uid(101), reason: 'DECK_CHANGED', startedCommanders: ['Krenko'], currentCommanders: ['Muxus'], deckRevision: 'r1' }
  const path = `${base}/${uid(50)}/result`
  const failure = async (reply: () => Response) => {
    api.next(path, reply, 'POST')
    return saveRunningGameResult(group.id, uid(50), result, uid(91)).then(() => null, (error: unknown) => error)
  }
  const conflict = await failure(() => problem('RUNNING_GAME_DECK_CONFLICT', { conflicts: [changed] }))
  expect(conflict).toBeInstanceOf(DeckConflictError)
  expect((conflict as DeckConflictError).conflicts).toEqual([{ userId: uid(1), deckId: uid(101), reason: 'DECK_CHANGED', startedCommanders: ['Krenko'], currentCommanders: ['Muxus'], deckRevision: 'r1' }])
  expect(isRejected(conflict)).toBe(true)
  expect(isRejected(await failure(() => problem('RUNNING_GAME_STALE')))).toBe(true)
  expect(isRejected(await failure(() => response({}, 400)))).toBe(true)
  for (const open of [() => response({}, 503), () => response({}, 403), () => response({ detail: 'busy' }, 409), () => response({ unreadable: true }, 201)]) {
    expect(isRejected(await failure(open))).toBe(false)
  }
  expect(isRejected(new ApiError('', 409))).toBe(false)
})
