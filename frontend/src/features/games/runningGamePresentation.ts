import { useEffect, useState } from 'react'
import { publicName, sameId } from './gamePresentation'
import type { GroupDetails } from '../groups/api'
import type { RunningGame, RunningGameStep, RunningSeat } from './runningGames'

export const runningGameUrl = (groupId: string, id: string) => `/playgroups/${encodeURIComponent(groupId)}/games/running/${encodeURIComponent(id)}`
export const runningGameResultUrl = (groupId: string, id: string) => `${runningGameUrl(groupId, id)}/result`
export const notMeasured = 'Zeit nicht gemessen'
export const unconfirmedHint = 'Prüfe deine Verbindung und versuche es erneut.'
export const unconfirmedSteps: Record<RunningGameStep, { title: string; text: string }> = {
  stop: { title: 'Ende nicht bestätigt', text: 'Die Zeit läuft weiter, bis das Ende bestätigt ist.' },
  resume: { title: 'Weiterspielen nicht bestätigt', text: 'Die Startzeit bleibt gleich.' },
  cancel: { title: 'Abbruch nicht bestätigt', text: 'Bis dahin ist offen, ob die Partie noch besteht.' },
}

/** Whole minutes, never negative: a phone clock may run behind the server. */
export function durationLabel(millis: number) {
  const minutes = Math.floor(Math.max(0, millis) / 60_000)
  if (minutes < 1) return 'unter 1 Min.'
  const hours = Math.floor(minutes / 60)
  return hours ? `${hours} Std. ${minutes % 60} Min.` : `${minutes} Min.`
}

const two = (value: number) => String(value).padStart(2, '0')
const clock = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`
const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
const shortDate = (date: Date) => `${two(date.getDate())}.${two(date.getMonth() + 1)}.`

/** "19:00" today, "gestern, 19:00", otherwise "20.11., 19:00", in the device's time zone. */
export function momentLabel(instant: string, now: number) {
  const date = new Date(instant)
  const today = new Date(now)
  if (day(date) === day(today)) return clock(date)
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1).getTime()
  return `${day(date) === yesterday ? 'gestern' : shortDate(date)}, ${clock(date)}`
}

/** "19:00 bis 20:25"; names the second day only if it differs. */
export function rangeLabel(from: string, to: string, now: number) {
  const end = new Date(to)
  if (day(new Date(from)) === day(end)) return `${momentLabel(from, now)} bis ${clock(end)}`
  return `${momentLabel(from, now)} bis ${day(end) === day(new Date(now)) ? `heute, ${clock(end)}` : momentLabel(to, now)}`
}

export function deadlineLabel(game: RunningGame) {
  const date = new Date(game.expiresAt)
  return `Ergebnis bis ${shortDate(date)}, ${clock(date)} eintragen`
}

/** Past the 12-hour limit no end can produce a valid duration any more. */
export const measurable = (game: RunningGame, now: number) => now <= Date.parse(game.measuredUntil)
export const unmeasured = (game: RunningGame, now: number) =>
  game.state === 'RUNNING' ? !measurable(game, now) : game.durationMillis === null
/** After the end only the server's duration counts, before it the time since the server's start. */
export const playedMillis = (game: RunningGame, now: number) => game.durationMillis ?? now - Date.parse(game.startedAt)

/** Own games first, then those of others, each with the oldest start on top. */
export function sortRunningGames(games: RunningGame[], userId: string) {
  return games.toSorted((a, b) => Number(sameId(b.starterId, userId)) - Number(sameId(a.starterId, userId)) ||
    Date.parse(a.startedAt) - Date.parse(b.startedAt))
}

type People = { userId: string; username: string }[]
export const peopleOf = (group: GroupDetails, seats: RunningSeat[]): People =>
  [...group.members, ...seats.filter(seat => !group.members.some(member => sameId(member.userId, seat.userId)))]
export function starterName(game: RunningGame, people: People) {
  const starter = people.find(person => sameId(person.userId, game.starterId))
  return starter ? publicName(starter, people) : 'einem ehemaligen Mitglied'
}
export const isMember = (group: GroupDetails, userId: string) => group.members.some(member => sameId(member.userId, userId))

/** The current time for relative labels; refreshed often enough that a minute never appears late. */
export function useNow(active = true) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const refresh = () => setNow(Date.now())
    const timer = window.setInterval(refresh, 10_000)
    document.addEventListener('visibilitychange', refresh)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [active])
  return now
}
