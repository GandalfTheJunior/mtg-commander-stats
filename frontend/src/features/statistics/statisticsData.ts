import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/http/client'
import { getGroupStatistics, type GroupStatistics, type PlayerCount } from './api'

export type StatisticsLoad = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: GroupStatistics }

const percent = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 })
/** API percentages, never recomputed or rounded further. */
export const formatRate = (value: number) => `${percent.format(value)} %`
export const countsText = (games: number, wins: number) =>
  `${games} ${games === 1 ? 'Spiel' : 'Spiele'} · ${wins} ${wins === 1 ? 'Sieg' : 'Siege'}`
/** The compact visible counts of the reports, "wins/games" (#496). */
export const shortCounts = (wins: number, games: number) => `${wins}/${games}`
/** The full wording of the compact counts for assistive technology (#496). */
export const fullCounts = (wins: number, games: number) =>
  `${wins} ${wins === 1 ? 'Sieg' : 'Siege'} aus ${games} ${games === 1 ? 'Spiel' : 'Spielen'}`

/** One authorized statistics read per group/filter/retry. A changed key shows
 * loading at once; aborts and the key check keep retired responses (including
 * access errors) from affecting the current screen. 401/403/404 are handed to
 * the group page, which retires private content and recovers safely. */
export function useGroupStatistics(groupId: string, playerCount: PlayerCount | undefined, onAccessError: (error: unknown) => void) {
  const [revision, setRevision] = useState(0)
  const key = `${groupId}|${playerCount ?? 'all'}|${revision}`
  const [result, setResult] = useState<{ key: string; load: StatisticsLoad } | null>(null)
  // Every key transition retires the shown result, so returning to an earlier
  // filter or retry cannot present its old data or error while a fresh read runs.
  const [currentKey, setCurrentKey] = useState(key)
  if (currentKey !== key) {
    setCurrentKey(key)
    setResult(null)
  }
  const accessError = useRef(onAccessError)
  useEffect(() => { accessError.current = onAccessError })
  useEffect(() => {
    const controller = new AbortController()
    getGroupStatistics(groupId, controller.signal, playerCount).then(data => {
      if (!controller.signal.aborted) setResult({ key, load: { status: 'ready', data } })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        controller.abort()
        accessError.current(error)
      } else setResult({ key, load: { status: 'error' } })
    })
    return () => controller.abort()
  }, [groupId, playerCount, key])
  const load: StatisticsLoad = result?.key === key ? result.load : { status: 'loading' }
  return { load, retry: () => setRevision(value => value + 1) }
}

export const playerCountFilters = [undefined, 2, 3, 4, 5, 6] as const
export type FilterKey = 'all' | PlayerCount
export const filterKey = (playerCount: PlayerCount | undefined): FilterKey => playerCount ?? 'all'
type FilterReads = { key: string; reads: Partial<Record<FilterKey, GroupStatistics>>; error: boolean }
/** Results of a retired group or retry never mix into the current set. */
const freshReads = (current: FilterReads, key: string): FilterReads => current.key === key ? current : { key, reads: {}, error: false }

/** All six player-count filters of a report (#411), so switching the filter needs no
 * further request and shows no loading state. The selected filter is read first and
 * shown as soon as it arrives; the other five follow in the background. (The server
 * serializes reads of one group, so reading all six at once would delay the first
 * result.) Any failure fails the whole set until retry; 401/403/404 abort the
 * remaining reads and are handed to the group page, as for a single read. */
export function useAllGroupStatistics(groupId: string, playerCount: PlayerCount | undefined, onAccessError: (error: unknown) => void) {
  const [revision, setRevision] = useState(0)
  const key = `${groupId}|${revision}`
  const [result, setResult] = useState<FilterReads>({ key, reads: {}, error: false })
  const accessError = useRef(onAccessError)
  const selected = useRef(playerCount)
  useEffect(() => { accessError.current = onAccessError; selected.current = playerCount })
  useEffect(() => {
    const controller = new AbortController()
    const read = (count: PlayerCount | undefined) => getGroupStatistics(groupId, controller.signal, count).then(data => {
      if (!controller.signal.aborted) setResult(current => { const set = freshReads(current, key); return { ...set, reads: { ...set.reads, [filterKey(count)]: data } } })
    })
    const first = selected.current
    read(first).then(() => Promise.all(playerCountFilters.filter(count => count !== first).map(read))).catch((error: unknown) => {
      if (controller.signal.aborted) return
      controller.abort()
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) accessError.current(error)
      else setResult(current => ({ ...freshReads(current, key), error: true }))
    })
    return () => controller.abort()
  }, [groupId, key])
  const current = freshReads(result, key)
  const data = current.reads[filterKey(playerCount)]
  const load: StatisticsLoad = current.error ? { status: 'error' } : data ? { status: 'ready', data } : { status: 'loading' }
  return { load, retry: () => setRevision(value => value + 1) }
}
