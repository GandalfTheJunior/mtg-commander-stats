import { ApiError, checkedResponse, isRecord, isUuid, requestDefaults, unsafeRequest } from '../../shared/http/client'
import { gameFrom, selectionFrom, type DeckSelection, type Game, type GameInput } from './api'
import { gamePayload } from './gameOutcome'

/** Browser side of docs/product/running-games-api.md (#580, #581). */
export type RunningGameState = 'RUNNING' | 'AWAITING_RESULT' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED'
export type RunningSeat = {
  startPosition: number
  userId: string
  username: string
  quickProfile: boolean
  /** Null once the deck was deleted; `startedCommanders` still names it. */
  deckId: string | null
  deck: (DeckSelection & { archived: boolean }) | null
  startedCommanders: string[]
}
export type RunningGame = {
  id: string
  groupId: string
  starterId: string
  version: number
  state: RunningGameState
  startedAt: string
  endedAt: string | null
  durationMillis: number | null
  measuredUntil: string
  expiresAt: string
  startedOn: string
  gameId: string | null
  /** In seat order; empty once the game is closed. */
  participants: RunningSeat[]
}
export type DeckConflict = {
  userId: string
  deckId: string
  reason: 'DECK_CHANGED' | 'DECK_DELETED' | 'DECK_NOT_ELIGIBLE'
  startedCommanders: string[]
  /** Only for DECK_CHANGED. */
  currentCommanders?: string[]
  deckRevision?: string
}
export type StartInput = { participants: { userId: string; deckId: string; startPosition: number }[]; playedOnTimeZone: string }
export type ResultInput = {
  version: number
  game: GameInput
  discardDuration?: true
  confirmedDecks?: { deckId: string; deckRevision: string }[]
}

/** A 409 of the running games API that names the decks to decide about. */
export class DeckConflictError extends ApiError {
  readonly conflicts: DeckConflict[]
  constructor(message: string, conflicts: DeckConflict[]) {
    super(message, 409, 'RUNNING_GAME_DECK_CONFLICT')
    this.conflicts = conflicts
  }
}

const states: RunningGameState[] = ['RUNNING', 'AWAITING_RESULT', 'COMPLETED', 'CANCELLED', 'EXPIRED']
export const isOpen = (game: RunningGame) => game.state === 'RUNNING' || game.state === 'AWAITING_RESULT'

const invalid = () => new Error('The server returned invalid running game data.')
const isInstant = (value: unknown): value is string => typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(value) && Number.isFinite(Date.parse(value))
const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
const isNames = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length >= 1 && value.length <= 2 && value.every(name => typeof name === 'string' && name !== '')

function seatFrom(value: unknown): RunningSeat {
  if (!isRecord(value) || !isUuid(value.userId) || typeof value.username !== 'string' || !value.username ||
    typeof value.quickProfile !== 'boolean' || typeof value.startPosition !== 'number' || !Number.isInteger(value.startPosition) ||
    !isNames(value.startedCommanders)) throw invalid()
  const seat = { startPosition: value.startPosition, userId: value.userId, username: value.username,
    quickProfile: value.quickProfile, startedCommanders: value.startedCommanders }
  if (value.deckId === null && value.deck === null) return { ...seat, deckId: null, deck: null }
  if (!isUuid(value.deckId) || !isRecord(value.deck) || typeof value.deck.archived !== 'boolean') throw invalid()
  const deck = selectionFrom(value.deck)
  if (deck.id !== value.deckId) throw invalid()
  return { ...seat, deckId: deck.id, deck: { ...deck, archived: value.deck.archived } }
}

function runningGameFrom(value: unknown, groupId: string, id?: string): RunningGame {
  if (!isRecord(value) || !isUuid(value.id) || (id !== undefined && value.id.toLowerCase() !== id.toLowerCase()) ||
    !isUuid(value.groupId) || value.groupId.toLowerCase() !== groupId.toLowerCase() || !isUuid(value.starterId) ||
    typeof value.version !== 'number' || !Number.isSafeInteger(value.version) || !states.includes(value.state as RunningGameState) ||
    !isInstant(value.startedAt) || (value.endedAt !== null && !isInstant(value.endedAt)) ||
    (value.durationMillis !== null && (typeof value.durationMillis !== 'number' || !Number.isSafeInteger(value.durationMillis) || value.durationMillis < 0)) ||
    !isInstant(value.measuredUntil) || !isInstant(value.expiresAt) || !isDay(value.startedOn) ||
    (value.gameId !== null && !isUuid(value.gameId)) || !Array.isArray(value.participants)) throw invalid()
  const state = value.state as RunningGameState
  if (state === 'AWAITING_RESULT' && value.endedAt === null) throw invalid()
  const participants = value.participants.map(seatFrom).toSorted((a, b) => a.startPosition - b.startPosition)
  const open = state === 'RUNNING' || state === 'AWAITING_RESULT'
  if (open && (participants.length < 2 || participants.length > 6) || participants.some((seat, index) => seat.startPosition !== index + 1) ||
    new Set(participants.map(seat => seat.userId.toLowerCase())).size !== participants.length) throw invalid()
  return { id: value.id, groupId, starterId: value.starterId, version: value.version, state, startedAt: value.startedAt,
    endedAt: value.endedAt, durationMillis: value.durationMillis as number | null, measuredUntil: value.measuredUntil,
    expiresAt: value.expiresAt, startedOn: value.startedOn, gameId: value.gameId as string | null, participants }
}

function conflictFrom(value: unknown): DeckConflict {
  if (!isRecord(value) || !isUuid(value.userId) || !isUuid(value.deckId) || !isNames(value.startedCommanders)) throw invalid()
  const conflict = { userId: value.userId, deckId: value.deckId, startedCommanders: value.startedCommanders }
  if (value.reason === 'DECK_DELETED' || value.reason === 'DECK_NOT_ELIGIBLE') return { ...conflict, reason: value.reason }
  if (value.reason !== 'DECK_CHANGED' || !isNames(value.currentCommanders) || typeof value.deckRevision !== 'string' || !value.deckRevision) throw invalid()
  return { ...conflict, reason: value.reason, currentCommanders: value.currentCommanders, deckRevision: value.deckRevision }
}

const path = (groupId: string, id?: string, step?: string) =>
  `/api/groups/${encodeURIComponent(groupId)}/running-games${id ? `/${encodeURIComponent(id)}` : ''}${step ? `/${step}` : ''}`

/** A retried start or result answers 200 instead of 201: both are the same confirmed outcome. */
async function createdOrReplayed(response: Response, fallback: string) {
  return checkedResponse(response, response.status === 200 ? 200 : 201, fallback)
}

export async function listRunningGames(groupId: string, signal?: AbortSignal): Promise<RunningGame[]> {
  const response = await checkedResponse(await fetch(path(groupId), { ...requestDefaults, ...(signal ? { signal } : {}) }),
    200, 'Could not load running games.')
  const body: unknown = await response.json()
  if (!Array.isArray(body)) throw invalid()
  const games = body.map(game => runningGameFrom(game, groupId))
  if (new Set(games.map(game => game.id.toLowerCase())).size !== games.length) throw invalid()
  return games
}

export async function getRunningGame(groupId: string, id: string, signal?: AbortSignal): Promise<RunningGame> {
  const response = await checkedResponse(await fetch(path(groupId, id), { ...requestDefaults, ...(signal ? { signal } : {}) }),
    200, 'Could not load the running game.')
  return runningGameFrom(await response.json(), groupId, id)
}

export async function startGame(groupId: string, input: StartInput, key: string, signal?: AbortSignal): Promise<RunningGame> {
  const response = await createdOrReplayed(await unsafeRequest('POST', path(groupId), input, signal, { 'Idempotency-Key': key }),
    'Could not start the game.')
  return runningGameFrom(await response.json(), groupId)
}

export type RunningGameStep = 'stop' | 'resume' | 'cancel'
export async function changeRunningGame(groupId: string, id: string, step: RunningGameStep, version: number, signal?: AbortSignal): Promise<RunningGame> {
  const response = await checkedResponse(await unsafeRequest('POST', path(groupId, id, step), { version }, signal),
    200, 'Could not change the running game.')
  return runningGameFrom(await response.json(), groupId, id)
}

export async function saveRunningGameResult(groupId: string, id: string, input: ResultInput, key: string, signal?: AbortSignal): Promise<Game> {
  const response = await unsafeRequest('POST', path(groupId, id, 'result'), { ...input, game: gamePayload(input.game) }, signal, { 'Idempotency-Key': key })
  if (response.status === 409) {
    const problem: unknown = await response.clone().json().catch(() => null)
    if (isRecord(problem) && problem.code === 'RUNNING_GAME_DECK_CONFLICT') {
      if (!Array.isArray(problem.conflicts) || !problem.conflicts.length) throw invalid()
      throw new DeckConflictError('Decks changed since the start.', problem.conflicts.map(conflictFrom))
    }
  }
  return gameFrom(await (await createdOrReplayed(response, 'Could not save the result.')).json(), groupId)
}

/**
 * Whether the server definitely did not apply a keyed request. Everything else (no response, 5xx, an uncoded
 * concurrency conflict, a rejected session token) leaves the outcome open: only a retry with the same key settles it.
 */
export const isRejected = (error: unknown): error is ApiError => error instanceof ApiError &&
  (error.status === 400 || (error.status === 409 && error.code?.startsWith('RUNNING_GAME_') === true))
