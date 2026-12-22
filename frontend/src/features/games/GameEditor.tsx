import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactElement, type ReactNode } from 'react'
import {
  Alert, Box, Button, DialogActions, DialogContent, DialogContentText, DialogTitle,
  FormControlLabel, IconButton, List, ListItemButton, Stack, Switch, TextField, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery,
} from '@mui/material'
import { turningSx, usePickerTransition } from './usePickerTransition'
import { ApiError } from '../../shared/http/client'
import { commanderNames, createDeck, listDecks, type Deck } from '../decks/api'
import { createQuickProfile, createQuickProfileDeck, listQuickProfileDecks, type GroupDetails, type GroupMember } from '../groups/api'
import { memberDecks, type DeckSelection, type Game, type GameInput } from './api'
import { PlayerSeatCard } from './PlayerSeatCard'
import { CommanderSignet, CommanderText } from '../../shared/ui/CommanderSignet'
import { WaxSealButton } from '../../shared/ui/WaxSealButton'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'
import { DialogSeal, DialogSealActions, ParchmentDialog, UNROLL_DURATION } from '../../shared/ui/ParchmentDialog'
import { inkDateField, inkOutcome } from './parchment/inkControlsSx'
import { seatSlotSx, useSeatDrag } from './useSeatDrag'
import { DeckForm, type DeckFormContext } from '../decks/DeckEditor'
import { EditorGuard, EditorLeave, useEditorGuard, type EditorGuardOptions } from '../../app/editorGuard'
import {
  checkOutcome, gameMode, localToday, outcomeFields, outcomeValue, savedOutcome, withOutcome,
  type OutcomeDraft, type OutcomeMode, type OutcomeValue,
} from './gameOutcome'
import { commanderLabel, publicName, sameId } from './gamePresentation'
import { browserTimeZone, futurePlayedOn, invalidPlayedOn, missingPlayedOnZone, missingStartZone } from './playedOn'
import { DeckConflictDialog } from './DeckConflictDialog'
import type { DeckConflict, RunningGame, StartInput } from './runningGames'

type Assignment = { key: number; userId: string; deckId: string; expanded: boolean; added?: boolean; outcome: OutcomeDraft }
type Choice = { status: 'loading' | 'ready' | 'error'; decks: DeckSelection[]; error?: string }
/** turnAt is present only while showing or returning from a chained deck page. */
type Picker = { kind: 'member' | 'deck' | 'returning'; key: number; turnAt?: number; continuing?: boolean }
/** #548: a deck chosen in a picker that is still rolling up; the seat takes it once the sheet has left. */
type PendingDeck = { key: number; deckId: string }
const withDeck = (rows: Assignment[], { key, deckId }: PendingDeck) =>
  rows.map(row => row.key === key ? { ...row, deckId, expanded: false } : row)
type Props = {
  header?: ReactNode
  group: GroupDetails
  game: Game | null
  currentUserId: string
  /**
   * Explicit entry into the new-game editor (#469): the player section is positioned and focused once, and the
   * initial player cards unroll once.
   */
  entry?: boolean
  /** One-use "Noch ein Spiel – gleiche Spieler" handoff: member IDs only. */
  initialMembers?: string[]
  busy: boolean
  completed?: boolean
  writeError?: string
  playedOnWriteError?: string
  /** `version` is the state of the running game shown when the user asked to save (#581). */
  onSubmit: (input: GameInput, version?: number) => void
  /** #581: offers "Jetzt starten" beside recording a finished game. */
  start?: { initial: boolean; onStart: (input: StartInput) => void }
  /** #581: the result form of a running game, whose players and order are fixed. */
  running?: RunningResult
  /**
   * #581: a sent start or result without a confirmed outcome. Its retry repeats the same request, so until then nothing
   * here can be edited; this message replaces the action bar.
   */
  unconfirmed?: ReactNode
  onAccessError: (error: unknown) => void
}

export type RunningResult = {
  game: RunningGame
  /** Played time and its options, between the header and the result. */
  time: ReactNode
  /** A choice outside this form that would be lost with it. */
  changed: boolean
  /** The game runs again, so no result can be saved. */
  paused: boolean
  /** Decks the server refused, until dismissed; those that changed can be confirmed. */
  conflicts: DeckConflict[] | null
  onConfirmDecks: () => void
  onDismissConflicts: () => void
}

const MAX_PLAYERS = 6
const DEFAULT_SLOTS = 4
const focusOutline = { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 }

// One lifetime per selected active member. A slow or failed request cannot hold
// other cards hostage, overwrite a replacement member, or expire a later session.
function DeckLoader({ groupId, userId, onLoaded, onAccessError }: {
  groupId: string; userId: string; onLoaded: (id: string, choice: Choice) => void; onAccessError: (error: unknown) => void
}) {
  const callbacks = useRef({ onLoaded, onAccessError })
  useLayoutEffect(() => { callbacks.current = { onLoaded, onAccessError } })
  useLayoutEffect(() => {
    let active = true
    const controller = new AbortController()
    callbacks.current.onLoaded(userId, { status: 'loading', decks: [] })
    memberDecks(groupId, userId, controller.signal).then(decks => {
      if (active) callbacks.current.onLoaded(userId, { status: 'ready', decks })
    }).catch((error: unknown) => {
      if (!active) return
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) callbacks.current.onAccessError(error)
      else callbacks.current.onLoaded(userId, { status: 'error', decks: [], error: error instanceof Error ? error.message : 'Decks konnten nicht geladen werden.' })
    })
    return () => { active = false; controller.abort() }
  }, [groupId, userId])
  return null
}

// Inactive cached results, seats, date and mode all count; expansion does not.
const material = (rows: Assignment[], mode: OutcomeMode, playedOn: string | null) => JSON.stringify({
  participants: rows.filter(row => row.userId || row.deckId).map(({ userId, deckId, outcome }) => ({ userId, deckId, outcome })), mode, playedOn,
})

const noSeats: ReadonlySet<number> = new Set()
const staticSheets = '(prefers-reduced-motion: reduce), (forced-colors: active)'
// Space kept above the player section when it is moved into view.
const ENTRY_MARGIN = 16

/**
 * Brings the player section and all initial cards (the four default seats) into the usable viewport at once (#469,
 * PO review), without a long smooth scroll. Nothing moves when they are already visible. When they do not all fit,
 * the cards win over the section heading: the heading is shown as far as the last card allows, and the first card
 * never moves above the top. Only a fixed navigation bar narrows the viewport; the app header scrolls with the page.
 */
function showPlayers(section: Element, cards: Element[]) {
  const top = section.getBoundingClientRect().top
  const firstTop = cards.length ? cards[0].getBoundingClientRect().top : top
  const bottom = (cards.at(-1) ?? section).getBoundingClientRect().bottom
  const navigation = document.querySelector('[data-felt-navigation]')
  const fixed = navigation && getComputedStyle(navigation).position === 'fixed' && getComputedStyle(navigation).display !== 'none'
  const usableBottom = fixed ? navigation.getBoundingClientRect().top : window.innerHeight
  if (top >= 0 && bottom <= usableBottom) return
  const offset = Math.min(firstTop - ENTRY_MARGIN, Math.max(top - ENTRY_MARGIN, bottom + ENTRY_MARGIN - usableBottom))
  window.scrollTo({ top: window.scrollY + offset, behavior: 'instant' })
}

/** The key is the seat: it stays the same when a newer state of the running game arrives. */
const runningRows = (running: RunningGame): Assignment[] => running.participants
  .map((seat, key) => ({ key, userId: seat.userId, deckId: seat.deckId ?? '', expanded: false, outcome: {} }))

/**
 * A newer state of the running game (#581): results stay wherever the player is unchanged, a chosen replacement deck
 * stays, and a deck that was not changed here follows the server.
 */
function followRunning(rows: Assignment[], before: RunningGame, after: RunningGame): Assignment[] {
  return runningRows(after).map((seat, index) => {
    const row = rows.find(candidate => candidate.key === seat.key)
    const known = before.participants[index]
    if (!row || !known || !sameId(row.userId, seat.userId)) return seat
    return { ...row, deckId: sameId(row.deckId, known.deckId ?? '') ? seat.deckId : row.deckId }
  })
}

function initialRows(game: Game | null, initialMembers: string[] | undefined, members: GroupMember[]): Assignment[] {
  if (game) {
    return game.participants.toSorted((a, b) => a.startPosition - b.startPosition)
      .map((p, key) => ({ key, userId: p.userId, deckId: p.deckId, expanded: false, outcome: savedOutcome(game, p) }))
  }
  // Only the people carry over: roster order deliberately discards the previous seats.
  const repeated = members.filter(member => (initialMembers ?? []).some(id => sameId(id, member.userId))).map(member => member.userId).slice(0, MAX_PLAYERS)
  const rows: Assignment[] = repeated.map((userId, key) => ({ key, userId, deckId: '', expanded: true, outcome: {} }))
  while (rows.length < DEFAULT_SLOTS) rows.push({ key: rows.length, userId: '', deckId: '', expanded: false, outcome: {} })
  return rows
}

/**
 * #548: the open picker lives outside the editor's own state, so opening and closing a picker renders only the
 * dialogs: closing starts the roll-up without re-rendering the editor beneath.
 */
function createPickerStore() {
  let state: Picker | null = null
  const listeners = new Set<() => void>()
  return {
    state: () => state,
    current: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    set(next: Picker | null | ((current: Picker | null) => Picker | null)) {
      const picker = typeof next === 'function' ? next(state) : next
      if (picker === state) return
      state = picker
      for (const listener of listeners) listener()
    },
  }
}
type PickerStore = ReturnType<typeof createPickerStore>

/** Renders the pickers from the store; moves the focus after each commit of its own, like the editor does. */
function Pickers({ store, children, onCommit, onSettle }: {
  store: PickerStore; children: (state: Picker | null) => ReactNode; onCommit: () => void; onSettle: () => void
}) {
  const state = useSyncExternalStore(store.subscribe, store.state)
  useLayoutEffect(() => onCommit())
  useEffect(() => onSettle())
  return children(state)
}

export default function GameEditor({ header, group, game, currentUserId, initialMembers, entry = false, busy, completed = false, writeError, playedOnWriteError, onSubmit, start, running, unconfirmed, onAccessError }: Props) {
  // While a request is open or its outcome unknown, the sent values must stay as they are (#581).
  const locked = busy || Boolean(unconfirmed)
  const [addedMembers, setAddedMembers] = useState<GroupMember[]>([])
  const members = [...group.members, ...addedMembers.filter(added => !group.members.some(member => sameId(member.userId, added.userId)))]
  const [rows, setRows] = useState<Assignment[]>(() => running ? runningRows(running.game) : initialRows(game, initialMembers, group.members))
  const rowsRef = useRef(rows)
  useLayoutEffect(() => { rowsRef.current = rows })
  const [lineup, setLineup] = useState(running?.game)
  if (running && lineup && running.game !== lineup) {
    setLineup(running.game)
    setRows(current => followRunning(current, lineup, running.game))
  }
  const nextKey = useRef(rows.length)
  // #469: only the initial cards unroll, once; reduced motion and forced colours show them at rest.
  const [unrolling, setUnrolling] = useState<ReadonlySet<number>>(() => entry && !window.matchMedia(staticSheets).matches
    ? new Set(rows.map(row => row.key)) : noSeats)
  const unrolled = useCallback((key: number) => setUnrolling(current => {
    if (!current.has(key)) return current
    const next = new Set(current)
    next.delete(key)
    return next
  }), [])
  // Fallback for a sheet whose animation never reports its end (removed card, hidden page): it rests afterwards.
  useEffect(() => {
    const timer = window.setTimeout(() => setUnrolling(current => current.size ? noSeats : current), UNROLL_DURATION * 2)
    return () => window.clearTimeout(timer)
  }, [])
  const playersHeading = useRef<HTMLHeadingElement>(null)
  const entered = useRef(false)
  // Before the first paint: the unroll starts where the user can see it, and nothing jumps back later.
  useLayoutEffect(() => {
    const heading = playersHeading.current
    if (!entry || entered.current || !heading) return
    entered.current = true
    showPlayers(heading.closest('[data-parchment-sheet]') ?? heading, [...heading.closest('form')?.querySelectorAll('[data-seat-key]') ?? []])
    heading.focus({ preventScroll: true })
  }, [entry])
  const focusNext = useRef<string | null>(null)
  const [starting, setStarting] = useState(start?.initial ?? false)
  const [startZoneError, setStartZoneError] = useState('')
  const [mode, setMode] = useState<OutcomeMode>(gameMode(game))
  const [lastWinMode, setLastWinMode] = useState<Exclude<OutcomeMode, 'DRAW'>>(gameMode(game) === 'ALTERNATE' ? 'ALTERNATE' : 'WIN')
  // New entries start on the user's local calendar day; edits keep the stored value, including unknown.
  const [playedOn, setPlayedOn] = useState<string | null>(() => running ? running.game.startedOn : game ? game.playedOn : localToday())
  const [today, setToday] = useState(localToday)
  const [dateError, setDateError] = useState('')
  const shownDateError = dateError || playedOnWriteError || ''
  useEffect(() => {
    const refresh = () => setToday(localToday())
    const timer = window.setInterval(refresh, 30_000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  useLayoutEffect(() => { if (playedOnWriteError) document.getElementById('game-played-on')?.focus() }, [playedOnWriteError])
  const [initial] = useState(() => material(game ? rows : [], mode, playedOn))
  // A running game's own baseline follows its newer states: they are no change made here.
  const baseline = running ? material(runningRows(running.game), 'WIN', running.game.startedOn) : initial
  const [attempts, setAttempts] = useState(0)
  const attempted = attempts > 0
  // null marks a cancelled picker load. A missing entry still needs its initial load.
  const [choices, setChoices] = useState<Partial<Record<string, Choice | null>>>({})
  const [retries, setRetries] = useState<Record<string, number>>({})
  // Decks created in this editor stay selectable even while the member's list reloads.
  const [createdDecks, setCreatedDecks] = useState<Record<string, DeckSelection[]>>({})
  const [pickers] = useState(createPickerStore)
  const setPicker = pickers.set
  // Drop the outgoing deck page after the reverse animation, including its
  // filter and tab stops. The member page retains its original DOM throughout.
  const returned = useCallback(() => {
    setPicker(current => current?.kind === 'member' && current.turnAt !== undefined
      ? { kind: 'member', key: current.key } : current)
  }, [setPicker])
  const pendingDeck = useRef<PendingDeck | null>(null)
  const [nested, setNested] = useState<{ key: number; userId: string } | null>(null)
  const [nestedGuard, setNestedGuard] = useState({ blocked: false, pending: false })
  const [profile, setProfile] = useState<{ busy: boolean; error: string }>({ busy: false, error: '' })
  const [confirmPartial, setConfirmPartial] = useState(false)
  // #581: the confirmation belongs to the state it was asked for, even if a newer one arrives while it is open.
  const [partialVersion, setPartialVersion] = useState<number>()
  const [movement, setMovement] = useState('')
  const lifetime = useRef<AbortController | null>(null)
  const profileOperation = useRef<object | null>(null)
  useLayoutEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => controller.abort()
  }, [])
  // A pending quick-profile POST is an unacknowledged write: protect navigation like a save.
  const dirty = (list: Assignment[]) => !completed && (material(list, mode, playedOn) !== baseline || Boolean(running?.changed) || locked || nestedGuard.blocked || profile.busy)
  const writing = locked || nestedGuard.pending || profile.busy
  useEditorGuard(dirty(rows), writing)
  const guard = useContext(EditorGuard)
  // #548: a focus target that must not scroll the page beneath a sheet that is still rolling up.
  const focusInPlace = useRef(false)
  const refocus = useRef<{ id: string; preventScroll: boolean } | null>(null)
  const moveFocus = () => {
    if (focusNext.current) {
      const preventScroll = focusInPlace.current
      document.getElementById(focusNext.current)?.focus({ preventScroll })
      refocus.current = { id: focusNext.current, preventScroll }
      focusNext.current = null
      focusInPlace.current = false
    }
  }
  // #462: a picker that closed in this render releases its focus trap only after the layout phase, while its sheet
  // rolls up; if the trap pulled the focus back into the closing sheet, return it to the intended target.
  const keepFocus = () => {
    const intended = refocus.current
    const target = intended && document.getElementById(intended.id)
    refocus.current = null
    const sheet = document.activeElement?.closest('[data-parchment-dialog]')
    if (target && sheet?.querySelector('.MuiDialog-paper[inert]')) target.focus({ preventScroll: intended.preventScroll })
  }
  useLayoutEffect(moveFocus)
  useEffect(keepFocus)
  useLayoutEffect(() => { if (writeError) document.getElementById('game-write-error')?.focus() }, [writeError])
  const open = Boolean(unconfirmed)
  useLayoutEffect(() => { if (open) document.getElementById('game-unconfirmed')?.focus() }, [open])
  const loaded = useCallback((userId: string, choice: Choice) => setChoices(previous => {
    // The first render already shows loading. Avoid rendering every seat again before the first frame.
    if (choice.status === 'loading' && previous[userId] === undefined) return previous
    return { ...previous, [userId]: choice }
  }), [])
  // The nested deck editor reports its own dirty/pending state; the match guard covers both.
  const nestedBlocked = useRef(false)
  const nestedRegister = useCallback((blocked: boolean, pending = false, _options?: EditorGuardOptions) => {
    void _options
    nestedBlocked.current = blocked
    setNestedGuard(current => current.blocked === blocked && current.pending === pending ? current : { blocked, pending })
    return () => { nestedBlocked.current = false; setNestedGuard({ blocked: false, pending: false }) }
  }, [])
  // Contextual Back/Cancel inside the nested deck form only discards the deck draft,
  // so it asks about that draft alone; the match itself stays in the editor.
  const [nestedLeave, setNestedLeave] = useState<(() => void) | null>(null)
  const askNestedLeave = useCallback((leave: () => void) => {
    if (!nestedBlocked.current) leave()
    else setNestedLeave(() => leave)
  }, [])

  // The recorded pair of a player: of the edited game, or of the running game (its deck may be deleted).
  const recordedSeats: { userId: string; username: string; deckId: string | null; deck: (DeckSelection & { archived: boolean }) | null }[] =
    running?.game.participants ?? game?.participants ?? []
  const original = (userId: string) => recordedSeats.find(p => sameId(p.userId, userId))
  const member = (userId: string) => members.find(candidate => sameId(candidate.userId, userId))
  const active = (userId: string) => Boolean(member(userId))
  /**
   * #581: a player who left keeps only the recorded deck, so a replacement chosen before is taken back. Checked against
   * the rows rather than on each newer state, as a closing picker can still hand over its choice afterwards.
   */
  const [restored, setRestored] = useState<string[]>([])
  const replaced = (row: Assignment) => {
    const recorded = original(row.userId)
    return Boolean(recorded?.deckId && !active(row.userId) && !sameId(recorded.deckId, row.deckId))
  }
  if (running && !locked && rows.some(replaced)) {
    setRestored(current => [...new Set([...current, ...rows.filter(replaced).map(row => row.userId)])])
    setRows(current => current.map(row => replaced(row) ? { ...row, deckId: original(row.userId)!.deckId!, expanded: false } : row))
  }
  const takenBack = running?.game.participants.filter(seat => seat.deck && !active(seat.userId) && restored.includes(seat.userId)) ?? []
  const people = [...members, ...recordedSeats.filter(p => !active(p.userId))]
  function label(userId: string) {
    const person = member(userId) ?? original(userId)
    return person ? publicName(person, people) : 'Spieler auswählen'
  }
  function decks(row: Assignment): DeckSelection[] {
    const previous = original(row.userId)
    const loaded = active(row.userId) ? choices[row.userId]?.decks ?? [] : []
    const created = active(row.userId) ? (createdDecks[row.userId] ?? []).filter(deck => !loaded.some(other => sameId(other.id, deck.id))) : []
    const fresh = [...loaded, ...created]
    return previous?.deck ? [previous.deck, ...fresh.filter(deck => !sameId(deck.id, previous.deck!.id))] : fresh
  }
  const selectedDeck = (row: Assignment) => row.deckId ? decks(row).find(deck => sameId(deck.id, row.deckId)) : undefined
  const valid = (row: Assignment, list = rows) => Boolean(row.userId && selectedDeck(row) &&
    list.filter(other => other.userId && sameId(other.userId, row.userId)).length === 1)
  const mayCreateDeck = (userId: string) => sameId(userId, currentUserId) || Boolean(member(userId)?.quickProfile)
  /**
   * #548: the seat takes a deck chosen in a picker once its sheet has left, so nothing beneath changes while it rolls up.
   * Any earlier change to the seats, an opened picker or a save applies it first, exactly once and to its own seat.
   */
  function settle() {
    const pending = pendingDeck.current
    if (!pending) return
    pendingDeck.current = null
    rowsRef.current = withDeck(rowsRef.current, pending)
    setRows(current => withDeck(current, pending))
  }
  const update = (key: number, change: (row: Assignment) => Assignment) => {
    settle()
    setRows(current => current.map(row => row.key === key ? change(row) : row))
  }
  // Leaving an unfinished chained request unmounts its loader. The seat still owns the
  // member, so explicitly restart the load even when the same member is chosen again.
  function resumeDecks(userId: string) {
    if (choices[userId] === null) loaded(userId, { status: 'loading', decks: [] })
  }
  const openPicker = (next: Picker) => {
    if (next.kind === 'deck') {
      const target = rows.find(row => row.key === next.key)
      if (target) resumeDecks(target.userId)
    }
    settle()
    setPicker(next)
  }
  const atPlayerLimit = rows.length >= MAX_PLAYERS
  const winMode = mode === 'DRAW' ? null : mode

  function move(key: number, target: number, announce = true) {
    settle()
    const current = rowsRef.current
    const from = current.findIndex(row => row.key === key)
    if (locked || from < 0 || target < 0 || target >= current.length || from === target) return
    const next = [...current]
    next.splice(target, 0, next.splice(from, 1)[0])
    rowsRef.current = next
    setRows(next)
    if (announce) setMovement(`${label(current[from].userId)} an Position ${target + 1} verschoben.`)
  }
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const { attachList, attachSlot, slotStyle, placeholder, grip: seatGrip, overlay: seatOverlay } = useSeatDrag({
    order: rows.map(row => row.key), busy: locked, reduced: reducedMotion, announce: setMovement,
    // Commit on drop (#384): order, starting seats and the editor guard change once per valid release.
    onCommit: (keys, key) => {
      settle()
      const current = rowsRef.current
      const next = keys.map(candidate => current.find(row => row.key === candidate)).filter(row => row !== undefined)
      if (next.length !== current.length) return
      rowsRef.current = next
      setRows(next)
      setMovement(`${label(current.find(row => row.key === key)!.userId)} an Position ${keys.indexOf(key) + 1} verschoben.`)
    },
  })
  function remove(key: number) {
    settle()
    const current = rowsRef.current
    const index = current.findIndex(row => row.key === key)
    const next = current.filter(row => row.key !== key)
    const neighbour = next[Math.min(index, next.length - 1)]
    focusNext.current = neighbour ? (neighbour.userId ? `game-${neighbour.key}-toggle` : `game-${neighbour.key}-select`) : 'game-add-player'
    rowsRef.current = next
    setRows(next)
    setMovement(`${label(current[index].userId)} aus diesem Spiel entfernt.`)
  }
  function openMemberPicker(key: number) {
    update(key, row => ({ ...row, expanded: true }))
    setProfile(current => current.busy ? current : { busy: false, error: '' })
    openPicker({ kind: 'member', key })
  }
  function closeMemberPicker() {
    const row = rows.find(candidate => candidate.key === pickers.current()?.key)
    setPicker(null)
    if (!row) return
    if (!row.userId && row.added) remove(row.key)
    else if (!row.userId) {
      update(row.key, current => ({ ...current, expanded: false }))
      focusNext.current = `game-${row.key}-select`
    } else focusNext.current = `game-${row.key}-member`
  }
  function chooseMember(key: number, userId: string, turnAt: number) {
    const row = rows.find(candidate => candidate.key === key)!
    // Historical membership grants only its recorded pair. Reselecting the same person preserves the result.
    const former = !active(userId) ? original(userId) : undefined
    if (!sameId(row.userId, userId)) {
      update(key, current => ({ ...current, userId, deckId: former?.deckId ?? '', outcome: {}, expanded: !former, added: false }))
    } else if (former) update(key, current => ({ ...current, expanded: false }))
    if (former) {
      setPicker(null)
      focusNext.current = `game-${key}-toggle`
      return
    }
    resumeDecks(userId)
    setPicker({ kind: 'deck', key, turnAt })
  }
  function chooseDeck(key: number, deckId: string) {
    if (reducedMotion) {
      // No roll-up: the seat takes the deck at once.
      update(key, row => ({ ...row, deckId, expanded: false }))
      setPicker(null)
      focusNext.current = `game-${key}-toggle`
      return
    }
    // #548: only the dialogs change now. The focus returns at once: to the seat's toggle, or, while the seat has none
    // yet (a member chosen just now), to its unchanged deck button until the seat takes the deck, without scrolling the
    // page beneath the sheet.
    const row = rows.find(candidate => candidate.key === key)
    const toggle = row !== undefined && valid(row)
    pendingDeck.current = { key, deckId }
    // Leaving meanwhile asks first if the chosen deck is the draft's only change.
    if (!dirty(rows) && dirty(withDeck(rows, pendingDeck.current))) guard(true, writing)
    focusNext.current = toggle ? `game-${key}-toggle` : `game-${key}-deck`
    focusInPlace.current = !toggle
    setPicker(null)
  }
  // #548: the seat updates once the browser has drawn the frame in which the deck sheet left, so that update cannot hold
  // up the end of the roll-up. Leaving the editor meanwhile cancels it.
  const seatUpdate = useRef<() => void>(undefined)
  useEffect(() => () => seatUpdate.current?.(), [])
  function afterSheetLeft() {
    seatUpdate.current?.()
    let timer = 0
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        seatUpdate.current = undefined
        deckSheetLeft()
      })
    })
    seatUpdate.current = () => { cancelAnimationFrame(frame); window.clearTimeout(timer) }
  }
  /** #548: the deck sheet has left: the seat shows the chosen deck and collapses. */
  function deckSheetLeft() {
    const pending = pendingDeck.current
    if (!pending) return
    if (document.activeElement === document.getElementById(`game-${pending.key}-deck`)) focusNext.current = `game-${pending.key}-toggle`
    settle()
  }
  function closeDeckPicker(key: number) {
    setPicker(null)
    focusNext.current = rows.find(row => row.key === key)?.expanded ? `game-${key}-deck` : `game-${key}-toggle`
  }
  async function addQuickProfile(key: number) {
    const signal = lifetime.current?.signal
    if (profile.busy || !signal) return
    // The member picker cannot be dismissed while pending; the operation token
    // additionally fences any response that no longer belongs to the open slot.
    const operation = {}
    profileOperation.current = operation
    // Snapshot the slot's assignment: an empty slot and "Mitglied ändern" on an
    // assigned card are both valid targets as long as nothing superseded them.
    const target = rowsRef.current.find(row => row.key === key)
    const snapshot = target && { userId: target.userId, deckId: target.deckId }
    setProfile({ busy: true, error: '' })
    try {
      const created = await createQuickProfile(group.id, signal)
      if (signal.aborted) return
      // A saved profile always joins the roster, even if its slot was superseded.
      setAddedMembers(current => [...current, created])
      const current = rowsRef.current.find(row => row.key === key)
      if (profileOperation.current !== operation || !snapshot || !current || current.userId !== snapshot.userId || current.deckId !== snapshot.deckId) {
        setProfile({ busy: false, error: '' })
        return
      }
      update(key, row => ({ ...row, userId: created.userId, deckId: '', outcome: {}, expanded: true, added: false }))
      setPicker(null)
      setNested({ key, userId: created.userId })
      setProfile({ busy: false, error: '' })
    } catch (error) {
      if (signal.aborted) return
      if (profileOperation.current === operation) profileOperation.current = null
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) { onAccessError(error); return }
      setProfile({ busy: false, error: 'Das Schnellprofil wurde nicht bestätigt und könnte bereits gespeichert sein. Prüfe die Mitglieder der Playgroup, bevor du es erneut versuchst.' })
    }
  }
  function finishNestedDeck(created?: Deck) {
    const target = nested
    setNested(null)
    if (!target) return
    if (!created) { openPicker({ kind: 'deck', key: target.key }); return }
    const selection: DeckSelection = { id: created.id, name: created.name, commanders: created.commanders, colorIdentity: created.colorIdentity,
      ...(created.companion !== undefined ? { companion: created.companion } : {}) }
    setCreatedDecks(current => ({ ...current, [target.userId]: [...(current[target.userId] ?? []), selection] }))
    update(target.key, row => ({ ...row, deckId: created.id, expanded: false }))
    focusNext.current = `game-${target.key}-toggle`
  }
  function setResult(key: number, value: OutcomeValue) {
    if (!winMode) return
    settle()
    setRows(current => current.map(row => row.key === key ? { ...row, outcome: withOutcome(row.outcome, winMode, value) }
      // A new winner leaves the former winner at an unknown rank: never two first places.
      : value === 1 && outcomeValue(row.outcome, winMode) === 1 ? { ...row, outcome: withOutcome(row.outcome, winMode, undefined) } : row))
  }

  function assess(list: Assignment[]) {
    const errors = new Map<number, string>()
    for (const row of list) {
      if (!row.userId && !row.deckId) continue
      if (list.some(other => other.key !== row.key && other.userId && sameId(other.userId, row.userId))) errors.set(row.key, 'Dieser Spieler ist bereits ausgewählt. Bitte ein anderes Mitglied wählen.')
      else if (!active(row.userId) && !original(row.userId)) errors.set(row.key, 'Bitte ein aktives Gruppenmitglied auswählen.')
      else if (!row.deckId) errors.set(row.key, running ? 'Deck gelöscht, bitte ein anderes wählen.' : 'Bitte ein Deck auswählen oder den Spieler entfernen.')
      else if (!selectedDeck(row)) errors.set(row.key, 'Dieses Deck ist nicht verfügbar. Bitte ein gültiges eigenes Deck wählen.')
    }
    const complete = list.filter(row => valid(row, list))
    const countError = complete.length < 2 || complete.length > MAX_PLAYERS ? 'Bitte 2–6 Spieler mit Deck auswählen. Leere Karten werden nicht gespeichert.' : ''
    return { errors, complete, countError, outcome: starting ? { error: '' as const, partial: false } : checkOutcome((running ? list : complete).map(row => row.outcome), mode) }
  }
  const { errors, complete, countError, outcome } = assess(rows)
  // Every seat of a running game counts, also while its deck is missing (#581).
  const seated = running ? rows : complete

  // The server dates an unchanged running game itself: with the day of its start, in the zone of that start (#581).
  const startDate = running !== undefined && playedOn === running.game.startedOn
  function validateDate() {
    if (startDate) { setDateError(''); return { error: '', zone: undefined } }
    const currentToday = localToday()
    setToday(currentToday)
    const zone = playedOn ? browserTimeZone() : undefined
    const error = playedOn && !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(playedOn) ? invalidPlayedOn
      : playedOn && playedOn > currentToday ? futurePlayedOn : playedOn && !zone ? missingPlayedOnZone : ''
    setDateError(error)
    if (error) focusNext.current = 'game-played-on'
    return { error, zone }
  }
  function send(winnerOnly: boolean, players = complete, version = running?.game.version) {
    const { error, zone } = validateDate()
    if (error) return
    const input: GameInput = { ...(startDate ? {} : { playedOn }), ...(zone ? { playedOnTimeZone: zone } : {}), result: mode === 'DRAW' ? 'DRAW' : 'WIN', alternateWinCon: mode === 'ALTERNATE',
      participants: players.map(({ userId, deckId, outcome: draft }, index) => ({ userId, deckId, startPosition: index + 1, ...outcomeFields(draft, mode, winnerOnly) })) }
    if (version === undefined) onSubmit(input)
    else onSubmit(input, version)
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked || running?.paused) return
    // #548: a save while a picker still rolls up includes the deck chosen in it.
    settle()
    const current = rowsRef.current
    const { errors, complete, countError, outcome } = assess(current)
    // A fresh render on every attempt applies the first-error focus, even when already attempted.
    setAttempts(value => value + 1)
    if (!starting && validateDate().error) return
    if (errors.size || countError || outcome.error) {
      const first = current.find(row => errors.has(row.key))
      if (first) {
        update(first.key, row => ({ ...row, expanded: true }))
        const formerPair = !active(first.userId) && original(first.userId)
        focusNext.current = !formerPair && (!first.deckId || !selectedDeck(first)) ? `game-${first.key}-deck` : `game-${first.key}-member`
      } else focusNext.current = 'game-errors'
      return
    }
    if (starting && start) {
      const zone = browserTimeZone()
      setStartZoneError(zone ? '' : missingStartZone)
      if (zone) start.onStart({ participants: complete.map(({ userId, deckId }, index) => ({ userId, deckId, startPosition: index + 1 })), playedOnTimeZone: zone })
      else focusNext.current = 'game-start-zone'
      return
    }
    if (outcome.partial) { setPartialVersion(running?.game.version); setConfirmPartial(true); return }
    send(false, complete)
  }
  function saveWinnerOnly() {
    // #462: a stale click while the dialog's sheet rolls up saves nothing.
    if (!winMode || !confirmPartial) return
    if (validateDate().error) { setConfirmPartial(false); return }
    // Discard every extra rank and, for alternate wins, every opponent status.
    setRows(current => current.map(row => outcomeValue(row.outcome, winMode) === 1 ? row : { ...row, outcome: withOutcome(row.outcome, winMode, undefined) }))
    setConfirmPartial(false)
    send(true, complete, partialVersion)
  }

  // #462: dialogs that outlive the nested deck form or a picker switch, so their sheets can roll up.
  const dialogs = <Pickers store={pickers} onCommit={moveFocus} onSettle={keepFocus}>{picker => {
    const row = picker ? rows.find(row => row.key === picker.key) : undefined
    const pickerSlot = row ? rows.indexOf(row) + 1 : 0
    const chained = picker?.turnAt !== undefined
    const standalone = picker?.kind === 'deck' && !chained
    const userId = row?.userId ?? ''
    const choice = choices[userId]
    const status = userId && original(userId) && !active(userId) ? 'ready' : choice?.status ?? 'loading'
    const leaveDecks = (destination: 'editor' | 'members') => {
      if (!picker) return
      if (chained && status === 'loading') setChoices(current => ({ ...current, [userId]: null }))
      if (destination === 'editor') closeDeckPicker(picker.key)
      else if (standalone && !reducedMotion) setPicker({ kind: 'returning', key: picker.key })
      else setPicker({ kind: 'member', key: picker.key, turnAt: standalone ? undefined : performance.now() })
    }
    return <Lingering switching={picker?.kind === 'returning'} continuing={picker?.continuing} onExited={() => {
      if (pendingDeck.current) afterSheetLeft()
      setPicker(current => current?.kind === 'returning' ? { ...current, kind: 'member', continuing: true } : current)
    }}>
      {picker && row && picker.kind !== 'returning' ? <PickerDialog deck={picker.kind === 'deck'} standalone={standalone} turnAt={picker.turnAt} onReturned={returned}
        pending={standalone && status === 'loading'} locked={profile.busy}
        onClose={picker.kind === 'member' ? closeMemberPicker : () => leaveDecks('editor')}>
        {!standalone && <MemberPicker groupName={group.name} slot={pickerSlot} busy={profile.busy} error={profile.error}
          selected={chained ? userId : undefined}
          people={people.filter(person => !rows.some(other => other.key !== row.key && other.userId && sameId(other.userId, person.userId)))
            .map(person => ({ userId: person.userId, name: label(person.userId),
              kind: member(person.userId)?.quickProfile ? 'Schnellprofil' : !active(person.userId) ? 'Ehemaliges Mitglied · nur erfasste Zuordnung'
                : sameId(person.userId, currentUserId) ? 'Mit Benutzerkonto · Du' : 'Mit Benutzerkonto' }))}
          onChoose={(id, time) => chooseMember(row.key, id, time)} onCreateProfile={() => { void addQuickProfile(row.key) }} />}
        {(standalone || chained) && <DeckPicker key={userId} chained={chained} name={label(userId)}
          kind={member(userId)?.quickProfile ? 'Schnellprofil' : 'Mit Benutzerkonto'} decks={decks(row)} selectedId={row.deckId}
          historicalId={original(userId)?.deckId ?? undefined} status={status} memberFixed={Boolean(running)}
          error={choice?.error} mayCreate={mayCreateDeck(userId)}
          onRetry={() => setRetries(values => ({ ...values, [userId]: (values[userId] ?? 0) + 1 }))}
          onChoose={deckId => chooseDeck(row.key, deckId)} onOtherMember={() => leaveDecks('members')}
          onCreate={() => { setPicker(null); setNested({ key: row.key, userId }) }} />}
      </PickerDialog> : null}
    </Lingering>
  }}</Pickers>
  const leaveDialog = <>
    <ParchmentDialog open={nestedLeave !== null} onClose={() => setNestedLeave(null)} aria-labelledby="nested-discard-title" aria-describedby="nested-discard-description"
      paperSx={dialogPaper} onEntered={() => document.getElementById('nested-discard-stay')?.focus()}>
      <DialogTitle id="nested-discard-title">Änderungen verwerfen?</DialogTitle>
      <DialogContent><DialogContentText id="nested-discard-description">
        Das neue Deck wird nicht gespeichert. Deine Spielangaben bleiben erhalten.
      </DialogContentText></DialogContent>
      <DialogSealActions seal={<DialogSeal symbol="trash" label="Verwerfen und zurück" onClick={() => {
        const leave = nestedLeave
        // A stale click while the sheet rolls up finds no pending leave and discards nothing.
        if (!leave) return
        setNestedLeave(null)
        leave()
      }} />}>
        <Button id="nested-discard-stay" variant="outlined" autoFocus color="secondary" onClick={() => setNestedLeave(null)}>Im Editor bleiben</Button>
      </DialogSealActions>
    </ParchmentDialog>
  </>

  if (nested) {
    const name = label(nested.userId)
    const quick = Boolean(member(nested.userId)?.quickProfile)
    const context: DeckFormContext = {
      title: `Deck für ${name} erstellen`,
      create: quick ? (input, signal, key) => createQuickProfileDeck(group.id, nested.userId, input, signal, key) : createDeck,
      list: quick ? signal => listQuickProfileDecks(group.id, nested.userId, signal) : listDecks,
      onExit: finishNestedDeck,
    }
    return <><Stack sx={{ gap: 2, minWidth: 0 }}>
      {header && <ParchmentSheet>{header}</ParchmentSheet>}
      <Typography sx={{ color: 'text.secondary' }}>Deine Spielangaben bleiben erhalten. Nach dem Erstellen wird das Deck für {name} ausgewählt.</Typography>
      <EditorGuard.Provider value={nestedRegister}>
        <EditorLeave.Provider value={askNestedLeave}>
          <DeckForm parchment context={context} onUnauthorized={() => onAccessError(new ApiError('Session expired.', 401))} />
        </EditorLeave.Provider>
      </EditorGuard.Provider>
    </Stack>{dialogs}{leaveDialog}</>
  }

  return <><Stack component="form" aria-label={running ? 'Ergebnis eintragen' : game ? 'Spiel bearbeiten' : 'Spiel erfassen'} onSubmit={submit} noValidate
    sx={{ gap: 2, minWidth: 0, color: 'text.primary', '& .MuiCard-root': { overflowWrap: 'break-word' },
      '& :focus-visible': focusOutline,
      '& .MuiNativeSelect-select:disabled': { bgcolor: 'action.disabledBackground', opacity: 1 },
      '& .MuiNativeSelect-select:focus-visible': { outline: 'none' },
    }}>
    {[...new Set(rows.map(row => row.userId).filter(id => id && active(id) && choices[id] !== null))].map(userId =>
      <DeckLoader key={`${userId}:${retries[userId] ?? 0}`} groupId={group.id} userId={userId} onLoaded={loaded} onAccessError={onAccessError} />)}
    {running && <>
      <ParchmentSheet>{header}</ParchmentSheet>
      <ParchmentSheet>{running.time}</ParchmentSheet>
    </>}
    {/* Header, date and outcome share one continuous sheet on the table. */}
    <ParchmentSheet>
    <Stack sx={{ gap: 2 }}>
    {!running && header}
    {start && <Box sx={{ display: 'grid', gap: 1 }}>
      <ToggleButtonGroup exclusive fullWidth value={starting ? 'START' : 'FINISHED'} disabled={locked} aria-label="Spiel nachtragen oder starten"
        aria-describedby={starting ? 'game-start-hint' : undefined}
        onChange={(_event, value: 'START' | 'FINISHED' | null) => {
          if (!value) return
          setStarting(value === 'START')
          setAttempts(0)
          setStartZoneError('')
        }} sx={inkOutcome}>
        <ToggleButton value="FINISHED">Fertiges Spiel</ToggleButton>
        <ToggleButton value="START">Jetzt starten</ToggleButton>
      </ToggleButtonGroup>
      {starting && <Typography id="game-start-hint" sx={{ color: 'text.secondary' }}>Datum und Ergebnis trägst du nach dem Spiel ein.</Typography>}
    </Box>}
    {!starting && <><Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
      <Typography component="label" htmlFor="game-played-on" sx={{ fontWeight: 700, fontSize: '1.2rem' }}>Spieldatum</Typography>
      <Box sx={{ textAlign: 'right' }}>
        <TextField id="game-played-on" type="date" size="small" value={playedOn ?? ''} disabled={locked}
          error={Boolean(shownDateError)}
          helperText={shownDateError || undefined}
          slotProps={{ htmlInput: { max: today, 'aria-describedby': [shownDateError ? 'game-played-on-helper-text' : '', !playedOn ? 'game-played-on-unknown' : ''].filter(Boolean).join(' ') || undefined } }}
          onFocus={() => setToday(localToday())}
          onChange={event => { setPlayedOn(event.target.value || null); setDateError('') }} sx={inkDateField} />
        {!playedOn && <Typography id="game-played-on-unknown" variant="body2" sx={{ color: 'text.secondary', fontWeight: 600, mt: 0.5 }}>Spieldatum unbekannt</Typography>}
      </Box>
    </Box>
    <Box component="fieldset" sx={{ p: 0, m: 0, border: 'none', display: 'grid', gap: 1.5, minWidth: 0 }}>
      <Typography component="legend" sx={{ fontWeight: 700, fontSize: '1.2rem', float: 'left', mb: 1.5, p: 0 }}>Spielausgang</Typography>
      <ToggleButtonGroup exclusive fullWidth value={mode === 'DRAW' ? 'DRAW' : 'WIN'} disabled={locked} aria-label="Spielausgang"
        onChange={(_event, value: 'WIN' | 'DRAW' | null) => { if (value) setMode(value === 'DRAW' ? 'DRAW' : lastWinMode) }}
        sx={inkOutcome}>
        <ToggleButton value="WIN">Sieg</ToggleButton>
        <ToggleButton value="DRAW">Unentschieden</ToggleButton>
      </ToggleButtonGroup>
      {mode !== 'DRAW' && <FormControlLabel labelPlacement="start" label="Alternative Siegbedingung" disabled={locked}
        sx={{ m: 0, justifyContent: 'space-between', pt: 1, borderTop: '1px solid', borderColor: 'divider' }}
        control={<Switch checked={mode === 'ALTERNATE'} onChange={event => {
          const next = event.target.checked ? 'ALTERNATE' : 'WIN'
          setMode(next)
          setLastWinMode(next)
        }} />} />}
    </Box></>}
    </Stack>
    </ParchmentSheet>
    <ParchmentSheet>
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
      <Typography component="h3" variant="h6" id="game-players-heading" ref={playersHeading} tabIndex={-1} sx={{ fontWeight: 700 }}>Spieler</Typography>
      {!running && <>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>2–6 Teilnehmer</Typography>
        <Typography id="game-reorder-hint" variant="body2" sx={{ color: 'text.secondary', width: '100%' }}>
          Reihenfolge: Griff links ziehen oder antippen (Pfeiltasten hoch/runter)
        </Typography>
      </>}
    </Box>
    </ParchmentSheet>
    <Typography role="status" aria-live="polite" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>{movement}</Typography>
    {takenBack.length > 0 && <Alert severity="warning">{takenBack.map(seat => <Typography key={seat.userId}>
      {label(seat.userId)} ist nicht mehr in der Gruppe. Eingetragen ist wieder das Deck vom Start: {commanderLabel(seat.deck!)}. Deine Ergebnisse bleiben erhalten.
    </Typography>)}</Alert>}
    {/* Positioned list: drag measurements are relative to its top edge; no scroll anchoring while previews shift. */}
    <Box ref={attachList} sx={{ position: 'relative', display: 'grid', gap: 2, minWidth: 0, overflowAnchor: 'none' }}>
    {rows.map((row, index) => {
      const deck = selectedDeck(row)
      const done = valid(row)
      const name = label(row.userId)
      const recorded = original(row.userId)
      return <Box key={row.key} ref={attachSlot(row.key)} data-seat-placeholder={placeholder(row.key) || undefined}
        style={slotStyle(row.key)} sx={seatSlotSx}>
      <PlayerSeatCard key={row.key} seatKey={row.key} position={index + 1} count={rows.length}
        name={row.userId ? name : undefined} deck={deck} done={done} expanded={row.expanded || (Boolean(row.userId) && !done)}
        former={Boolean(row.userId && !active(row.userId) && recorded)} archived={Boolean(deck && recorded?.deckId === row.deckId && recorded.deck?.archived)}
        startSeat={seated.indexOf(row) + 1} error={attempted ? errors.get(row.key) : undefined} busy={locked}
        fixed={running && { ...(!deck && { deletedDeck: running.game.participants[index]?.startedCommanders ?? [] }) }}
        result={starting ? undefined : { mode, draft: row.outcome, count: seated.length, hasWinner: winMode !== null && seated.some(other => outcomeValue(other.outcome, winMode) === 1) }}
        grip={{
          ...seatGrip(row.key),
          onKeyDown: event => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
            event.preventDefault()
            move(row.key, index + (event.key === 'ArrowUp' ? -1 : 1))
          },
        }}
        onSelect={() => openMemberPicker(row.key)}
        onToggle={() => update(row.key, current => ({ ...current, expanded: !current.expanded }))}
        onChangeMember={() => openMemberPicker(row.key)}
        onChangeDeck={() => openPicker({ kind: 'deck', key: row.key })}
        onMoveUp={() => move(row.key, index - 1)} onMoveDown={() => move(row.key, index + 1)}
        onRemove={() => remove(row.key)}
        onDraw={value => update(row.key, current => ({ ...current, outcome: { ...current.outcome, draw: value } }))}
        onResult={value => setResult(row.key, value)}
        unroll={unrolling.has(row.key)} onUnrolled={() => unrolled(row.key)} />
      </Box>
    })}
    </Box>
    {seatOverlay}
    {writeError && <Alert id="game-write-error" tabIndex={-1} severity="error">{writeError}</Alert>}
    {attempted && (errors.size > 0 || countError || outcome.error) && <Alert id="game-errors" tabIndex={-1} severity="error">
      Bitte die markierten Angaben korrigieren. {!running && countError} {outcome.error}
      {rows.filter(row => errors.has(row.key)).map(row => <Typography key={row.key}>Spieler {rows.indexOf(row) + 1}: {errors.get(row.key)}</Typography>)}
    </Alert>}
    {starting && startZoneError && <Alert id="game-start-zone" tabIndex={-1} severity="error">{startZoneError}</Alert>}
    {atPlayerLimit && !running && <ParchmentSheet><Typography id="game-player-limit" variant="body2" sx={{ textAlign: 'center' }}>Maximal {MAX_PLAYERS} Spieler</Typography></ParchmentSheet>}
    {/* Approved action bar (#388): add player left, save right, at the end of the form. */}
    {unconfirmed ?? (running ? !running.paused && <Box sx={{ display: 'flex', justifyContent: 'center', pt: 2 }}>
      <WaxSealButton type="submit" symbol="save" label={busy ? 'Spiel wird gespeichert…' : 'Spiel speichern'} caption="Spiel speichern" size={88} busy={busy} />
    </Box> : <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: starting ? 'flex-start' : 'center', gap: 2, px: 1, pt: 2 }}>
      <WaxSealButton id="game-add-player" symbol="addPlayer" label="Spieler hinzufügen" size={88} disabled={locked || atPlayerLimit}
        aria-describedby={atPlayerLimit ? 'game-player-limit' : undefined}
        onClick={() => {
          const key = nextKey.current++
          settle()
          setRows(current => [...current, { key, userId: '', deckId: '', expanded: true, added: true, outcome: {} }])
          setProfile({ busy: false, error: '' })
          openPicker({ kind: 'member', key })
        }} />
      {starting ? <WaxSealButton type="submit" symbol="play" label={busy ? 'Spiel wird gestartet…' : 'Spiel starten'} caption="Spiel starten" size={88} busy={busy} />
        : <WaxSealButton type="submit" symbol="save" label={busy ? 'Spiel wird gespeichert…' : 'Spiel speichern'} size={88} busy={busy} />}
    </Box>)}
    {/* #462: a parchment dialog; "Anpassen" is the stamped seal and keeps the initial focus. */}
    <ParchmentDialog open={confirmPartial} onClose={() => setConfirmPartial(false)} aria-labelledby="partial-title" aria-describedby="partial-description partial-note"
      // #462: the initial focus is set once the dialog has opened, also where autoFocus loses to the focus trap.
      paperSx={dialogPaper} onEntered={() => document.getElementById('partial-adjust')?.focus()}>
      <DialogTitle id="partial-title" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box component="span" aria-hidden="true" sx={{ display: 'grid', placeItems: 'center', width: 28, height: 28, borderRadius: '50%', border: '1px solid', borderColor: 'interaction.border', fontWeight: 700 }}>!</Box>
        Fehlende Platzierungen
      </DialogTitle>
      <DialogContent>
        <DialogContentText id="partial-description" sx={{ color: 'text.primary' }}>Es gibt noch Spieler mit fehlenden Platzierungen. Möchtest du sie noch anpassen?</DialogContentText>
        <Typography id="partial-note" variant="body2" sx={{ mt: 2, p: 1.5, borderRadius: 1, bgcolor: 'background.raised', color: 'text.secondary' }}>
          Ohne Platzierungen speichern verwirft alle weiteren Plätze{mode === 'ALTERNATE' ? ' und Überlebensstatus' : ''}. Der Gewinner bleibt.
        </Typography>
      </DialogContent>
      <DialogSealActions seal={<DialogSeal id="partial-adjust" symbol="pencil" label="Anpassen" autoFocus onClick={() => { setConfirmPartial(false); focusNext.current = null }} />}>
        <Button variant="outlined" color="secondary" disabled={locked} onClick={saveWinnerOnly}>Spiel ohne Platzierungen speichern</Button>
      </DialogSealActions>
    </ParchmentDialog>
    {running && <DeckConflictDialog conflicts={running.conflicts} name={label} mayChoose={active} onConfirm={running.onConfirmDecks} onClose={running.onDismissConflicts}
      onChoose={userId => {
        running.onDismissConflicts()
        const row = rows.find(candidate => sameId(candidate.userId, userId))
        // The refused deck may come from an outdated list.
        setRetries(values => ({ ...values, [userId]: (values[userId] ?? 0) + 1 }))
        if (row) openPicker({ kind: 'deck', key: row.key })
      }} />}
  </Stack>{dialogs}{leaveDialog}</>
}

const dialogPaper = { m: 2, width: 'calc(100% - 32px)', maxWidth: 444, maxHeight: 'calc(100% - 32px)' } as const
/**
 * #554: a sheet that can continue to a member's decks is never shorter than the deck page needs for its heading,
 * search, two full deck rows and the back action, however few members are left. A short viewport still limits it.
 */
const chainedPaper = { ...dialogPaper, minHeight: 'min(440px, calc(100% - 32px))' } as const

/**
 * #462: keeps the last dialog element shown with `open={false}` after its owner stops rendering it, until its sheet
 * has rolled up. The element's content is inert meanwhile, so its stale handlers cannot run.
 */
type Lingered = { element: ReactElement; key: number }
type Lingers = { open: boolean; onExited?: () => void; switching?: boolean; continuing?: boolean }
/**
 * #548: whether a lingering picker is open, and how its closing copy leaves. Given by context rather than props, so
 * closing keeps the picker's element and React does not render its content again: the roll-up starts sooner.
 */
const LingerContext = createContext<Lingers>({ open: true })
const lingerOpen: Lingers = { open: true }
const continued: Lingers = { open: true, continuing: true }

/**
 * #462: keeps a closed picker mounted until its sheet rolled up. Each logical opening gets a fresh
 * instance, so a picker reopened during the roll-up starts with fresh state (for example an empty
 * search) while the closing copy keeps its own state until it has left.
 */
function Lingering({ children, switching, continuing, onExited }: { children: ReactElement | null; switching?: boolean; continuing?: boolean; onExited?: () => void }) {
  const [state, setState] = useState<{ open: Lingered | null; closing: Lingered | null; next: number }>(
    () => ({ open: children && { element: children, key: 0 }, closing: null, next: 1 }))
  if (children && children !== state.open?.element) {
    setState(state.open
      ? { ...state, open: { element: children, key: state.open.key } }
      : { open: { element: children, key: state.next }, closing: state.closing, next: state.next + 1 })
  } else if (!children && state.open) setState({ ...state, open: null, closing: state.open })
  const closing = state.closing
  // One keyed list, so an instance keeps its state when it moves from the open to the closing place.
  return [
    closing && <LingerContext.Provider key={closing.key} value={{ open: false, switching,
      onExited: () => {
        setState(current => current.closing?.key === closing.key ? { ...current, closing: null } : current)
        onExited?.()
      } }}>{closing.element}</LingerContext.Provider>,
    state.open && <LingerContext.Provider key={state.open.key} value={continuing ? continued : lingerOpen}>{state.open.element}</LingerContext.Provider>,
  ]
}

/**
 * Shows the sticky search only when the unfiltered list overflows the dialog. The list mounts inside the dialog's
 * portal after the picker itself, so it is measured once its element exists, not at the picker's first commit.
 */
function useOverflow(content: string) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [mounted, setMounted] = useState(false)
  const [overflow, setOverflow] = useState(false)
  useLayoutEffect(() => {
    const element = ref.current
    if (!overflow && element && element.scrollHeight > element.clientHeight + 1) setOverflow(true)
  }, [overflow, content, mounted])
  const attach = useCallback((element: HTMLDivElement | null) => { ref.current = element; setMounted(element !== null) }, [])
  return [attach, overflow] as const
}

const pickerId = (deck: boolean, unique: string) => `${deck ? 'deck' : 'member'}-picker${unique}`
const PickerContext = createContext({ unique: '', deck: false })

/** The member page sizes the sheet throughout the visit, down to the minimum of `chainedPaper`. The deck page
 * occupies those same bounds, even while data loads or a filter shortens the deck list. */
function PickerDialog({ deck, standalone, turnAt, onReturned, pending, locked, onClose, children }: {
  deck: boolean; standalone: boolean; turnAt?: number; onReturned: () => void; pending: boolean; locked: boolean; onClose: () => void; children: ReactNode
}) {
  const { open, onExited, switching, continuing } = useContext(LingerContext)
  const unique = useId()
  const id = pickerId(deck, unique)
  const context = useMemo(() => ({ unique, deck }), [unique, deck])
  const pages = usePickerTransition(deck, turnAt, open, onReturned)
  // MUI list items also dispatch selection directly from Enter/Space.
  const guard = (event: React.MouseEvent | React.KeyboardEvent) => {
    if (event.currentTarget.hasAttribute('data-turning') || (event.target as Element).closest('[inert]')) {
      event.preventDefault()
      event.stopPropagation()
    }
  }
  const guardKey = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') guard(event)
  }
  return <ParchmentDialog open={open} pending={pending} switching={switching} continuing={continuing} onExited={onExited}
    onClose={() => { if (!locked) onClose() }} aria-labelledby={`${id}-title`} aria-describedby={`${id}-subtitle`}
    fullWidth maxWidth="xs" scroll="paper" disableRestoreFocus paperSx={standalone ? dialogPaper : chainedPaper}>
    <IconButton aria-label="Schließen" disabled={locked} onClick={onClose} sx={{ position: 'absolute', top: 16, right: 16, width: 48, height: 48, zIndex: 2 }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </IconButton>
    <Box ref={pages} sx={{ position: 'relative', display: 'flex', flexDirection: 'column', flexGrow: 1, minHeight: 0,
      '&[data-turning]': turningSx }}
      onClickCapture={guard} onKeyDownCapture={guardKey} onKeyUpCapture={guardKey}>
      <PickerContext.Provider value={context}>{children}</PickerContext.Provider>
      {turnAt !== undefined && <Box component="svg" aria-hidden="true" data-trail="" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%',
        pointerEvents: 'none', color: 'parchment.edge', '@media (forced-colors: active)': { display: 'none' } }}>
        <path pathLength="1" stroke="currentColor" strokeWidth="1.5" strokeDasharray="1" fill="none" opacity="0" />
        {Array.from({ length: 10 }, (_, i) => <circle key={i} r={i % 3 ? 1.4 : 2.2} fill="currentColor" opacity="0" />)}
      </Box>}
    </Box>
  </ParchmentDialog>
}

function Medallion() {
  return <Box data-medallion="" aria-hidden="true" sx={{ display: 'grid', placeItems: 'center', width: 42, height: 42, flexShrink: 0,
    borderRadius: '50%', border: '1px solid', borderColor: 'divider', outline: '1px solid', outlineColor: 'parchment.edge',
    outlineOffset: -4, color: 'primary.main', bgcolor: 'parchment.wash' }}>
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 1 22 7V17L12 23 2 17V7Z M2 7 12 9 22 7 16 17H8L2 7 M12 1 8 17 12 23 16 17 12 1 M2 17H8 M16 17H22" />
    </svg>
  </Box>
}

function PickerPage({ deck = false, name, title, subtitle, hint, search, children, actions }: {
  deck?: boolean; name?: string; title: string; subtitle: string; hint: string; search?: ReactNode; children: ReactNode; actions?: ReactNode
}) {
  const { unique, deck: showingDeck } = useContext(PickerContext)
  const id = pickerId(deck, unique)
  const hidden = deck !== showingDeck
  return <Box data-page={deck ? 'deck' : 'member'} inert={hidden} aria-hidden={hidden || undefined}
    sx={{ display: 'flex', flexDirection: 'column', flexGrow: 1, minHeight: 0, overflowWrap: 'anywhere',
      visibility: hidden ? 'hidden' : 'visible', ...(name && { position: 'absolute', inset: 0, overflowY: 'auto', '& [data-name]': { transformOrigin: 'top left' } }),
      ...(name && { '& > .MuiDialogContent-root': { minHeight: 64, borderTop: 0 } }),
      '@media (max-height: 450px)': deck && !name ? {} : {
        '& [data-hint]': { display: 'none' }, '& > .MuiDialogActions-root': { py: 0.5 }, '& > [data-search]': { pt: 0 },
      },
    }}>
    {name ? <Box sx={{ textAlign: 'center', pt: 2 }}>
      <Box id={`${id}-subtitle`} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1.5, px: 6.5 }}>
        <Medallion />
        <Typography data-name="" component="h2" sx={{ fontWeight: 700, fontSize: name.length > 16 ? '1.18rem' : '1.5rem',
          lineHeight: 1.2, color: 'primary.main', minWidth: 0 }}>{name}</Typography>
      </Box>
      <Typography data-ink="" variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>{subtitle}</Typography>
      <Typography data-ink="" id={`${id}-title`} component="h3" tabIndex={-1} aria-describedby={`${id}-subtitle`}
        sx={{ fontSize: '0.8rem', fontWeight: 700, color: 'primary.main', textTransform: 'uppercase', letterSpacing: '0.12em', mt: 0.5 }}>{title}</Typography>
      <Box component="svg" data-divider="" viewBox="0 0 330 20" aria-hidden="true" sx={{ display: 'block', width: '90%', height: 22, mx: 'auto', color: 'secondary.main', '& circle': { color: 'parchment.edge' } }}>
        <path stroke="currentColor" fill="none" d="M1 10H134Q139 10 146 6C157 0 158 15 147 10M329 10H196Q191 10 184 6C173 0 172 15 183 10M134 10Q147 18 159 10M196 10Q183 18 171 10" />
        <path fill="currentColor" d="M165 2 167 8 173 10 167 12 165 18 163 12 157 10 163 8Z M28 7 34 10 28 13 22 10Z M302 7 308 10 302 13 296 10Z" />
        <circle cx="165" cy="10" r="4" fill="currentColor" opacity="0" />
      </Box>
    </Box> : <Box data-ink="" sx={{ p: 2, pr: 8, pb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
      <Typography component="h2" variant="h6" id={`${id}-title`} sx={{ fontSize: { xs: '1.25rem', sm: undefined } }}>{title}</Typography>
      <Typography id={`${id}-subtitle`} sx={{ color: 'text.secondary' }}>{subtitle}</Typography>
      <Typography data-hint="" variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>{hint}</Typography>
    </Box>}
    {search && <Box data-ink="" data-search="" sx={{ px: 2, pt: 1.5 }}>{search}</Box>}
    {children}
    {actions && <DialogActions data-ink="" sx={{ px: 2, pb: name ? 1 : 2, flexWrap: 'wrap', gap: 1 }}>{actions}</DialogActions>}
  </Box>
}

const listArrow = <Box component="span" aria-hidden="true" sx={{ color: 'text.secondary', fontSize: 24, ml: 'auto', pl: 1 }}>›</Box>

function MemberPicker({ selected, groupName, slot, people, busy, error, onChoose, onCreateProfile }: {
  selected?: string; groupName: string; slot: number; people: { userId: string; name: string; kind: string }[]; busy: boolean; error: string
  onChoose: (id: string, time: number) => void; onCreateProfile: () => void
}) {
  const [query, setQuery] = useState('')
  const [content, overflow] = useOverflow(`${people.length}:${error}`)
  const shown = people.filter(person => person.name.toLocaleLowerCase('de').includes(query.trim().toLocaleLowerCase('de')))
  return <PickerPage title="Gruppenmitglied auswählen" subtitle={`${groupName} · Spieler ${slot}`}
    hint="Mitglied antippen öffnet direkt die Deckauswahl."
    search={overflow && <TextField type="search" size="small" fullWidth label="Mitglied suchen" value={query} onChange={event => setQuery(event.target.value)} />}
    actions={<Button variant="outlined" color="secondary" disabled={busy} onClick={onCreateProfile}>
      <Box component="span" aria-hidden="true" sx={{ mr: 1 }}>+</Box>{busy ? 'Schnellprofil wird erstellt…' : 'Schnellprofil erstellen'}
    </Button>}>
    <DialogContent ref={content} dividers sx={{ p: 0 }}>
      {error && <Alert severity="error" sx={{ m: 2 }}>{error}</Alert>}
      {people.length === 0 ? <Typography sx={{ p: 2 }}>Alle Mitglieder sind bereits ausgewählt. Erstelle ein Schnellprofil oder entferne einen Spieler.</Typography>
        : shown.length === 0 ? <Typography role="status" sx={{ p: 2 }}>Kein Mitglied gefunden.</Typography>
          : <List aria-label="Gruppenmitglieder" disablePadding>
            {shown.map(person => <ListItemButton key={person.userId} disabled={busy}
              data-chosen={person.userId === selected || undefined}
              onClick={() => onChoose(person.userId, performance.now())} aria-label={`${person.name} · ${person.kind}`}
              sx={{ gap: 2, minHeight: 64, borderBottom: '1px solid', borderColor: 'divider', '&.Mui-focusVisible': { ...focusOutline, outlineOffset: -3 } }}>
              <Medallion />
              <Box sx={{ minWidth: 0 }}>
                <Typography data-name="" sx={{ fontWeight: 700 }}>{person.name}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>{person.kind}</Typography>
              </Box>
              {listArrow}
            </ListItemButton>)}
          </List>}
    </DialogContent>
  </PickerPage>
}

function DeckPicker({ chained, memberFixed, name, kind, decks, selectedId, historicalId, status, error, mayCreate, onRetry, onChoose, onOtherMember, onCreate }: {
  /** #581: the player of a running game cannot be replaced. */
  memberFixed: boolean
  chained: boolean; name: string; kind: string; decks: DeckSelection[]; selectedId: string; historicalId?: string; status: Choice['status']; error?: string; mayCreate: boolean
  onRetry: () => void; onChoose: (deckId: string) => void; onOtherMember: () => void; onCreate: () => void
}) {
  const [query, setQuery] = useState('')
  const [content, overflow] = useOverflow(`${status}:${decks.length}`)
  const needle = query.trim().toLocaleLowerCase('de')
  const shown = decks.filter(deck => `${commanderNames(deck)} ${deck.name}`.toLocaleLowerCase('de').includes(needle))
  const create = mayCreate && status === 'ready' && <Button variant="outlined" color="secondary" onClick={onCreate}>
    <Box component="span" aria-hidden="true" sx={{ mr: 1 }}>+</Box>Deck erstellen
  </Button>
  return <PickerPage deck name={chained ? name : undefined} title="Deck auswählen" subtitle={chained ? kind : `${name} · ${kind}`}
    hint="Deck antippen → Spielerkarte wird kompakt."
    search={overflow && (!chained || (status === 'ready' && decks.length > 0)) && <TextField type="search" size="small" fullWidth label="Deck suchen" value={query} onChange={event => setQuery(event.target.value)} />}
    actions={chained ? <Button onClick={onOtherMember} sx={{ width: '100%', fontWeight: 700, fontSize: '0.875rem', px: 0.5 }}>
      <span aria-hidden="true">←&nbsp;</span>Anderes Mitglied auswählen
    </Button> : create}>
    <DialogContent ref={content} dividers sx={{ p: 0 }}>
      {status === 'loading' && <Typography role="status" sx={{ p: 2 }}>Decks für {name} werden geladen…</Typography>}
      {status === 'error' && <Alert severity="error" sx={{ m: 2 }}>Deckauswahl fehlgeschlagen: {error}
        <Button color="secondary" onClick={onRetry} sx={{ display: 'block', mt: 1 }}>Decks erneut laden</Button>
      </Alert>}
      {status === 'ready' && decks.length === 0 && (mayCreate
        ? <Typography sx={{ p: 2 }}>Noch keine verfügbaren Decks. Erstelle ein Deck für {name}.</Typography>
        : <Box sx={{ p: 2, display: 'grid', gap: 1 }}>
          <Typography component="h3" sx={{ fontWeight: 700 }}>Keine Decks verfügbar</Typography>
          <Typography sx={{ color: 'text.secondary' }}>Nur {name} kann für das eigene Benutzerkonto ein Deck erstellen.</Typography>
          {!chained && !memberFixed && <Button color="secondary" variant="outlined" sx={{ justifySelf: 'start' }} onClick={onOtherMember}>Anderes Mitglied auswählen</Button>}
        </Box>)}
      {status === 'ready' && decks.length > 0 && (shown.length === 0 ? <Typography role="status" sx={{ p: 2 }}>Kein Deck gefunden.</Typography>
        : <List aria-label={`Decks von ${name}`} disablePadding>
          {shown.map(deck => <ListItemButton key={deck.id} selected={sameId(deck.id, selectedId)} onClick={() => onChoose(deck.id)}
            aria-label={`${commanderLabel(deck)} · ${deck.name}${historicalId && sameId(deck.id, historicalId) ? ' · Erfasste Zuordnung' : ''}`}
            sx={{ gap: 2, minHeight: 80, borderBottom: '1px solid', borderColor: 'divider', '&.Mui-focusVisible': { ...focusOutline, outlineOffset: -3 } }}>
            <CommanderSignet deck={deck} />
            <Box sx={{ minWidth: 0 }}>
              <CommanderText deck={deck} deckName={deck.name} />
              {historicalId && sameId(deck.id, historicalId) && <Typography variant="body2" sx={{ color: 'text.secondary' }}>Erfasste Zuordnung</Typography>}
            </Box>
            {listArrow}
          </ListItemButton>)}
        </List>)}
      {chained && create && <Box sx={{ textAlign: 'center', p: 1 }}>{create}</Box>}
    </DialogContent>
  </PickerPage>
}
