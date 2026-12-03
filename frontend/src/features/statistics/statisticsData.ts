import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/http/client'
import { getGroupStatistics, type GroupStatistics, type PlayerCount } from './api'

export type StatisticsLoad = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: GroupStatistics }

const percent = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 })
/** API percentages, never recomputed or rounded further. */
export const formatRate = (value: number) => `${percent.format(value)} %`
export const countsText = (games: number, wins: number) =>
  `${games} ${games === 1 ? 'Spiel' : 'Spiele'} · ${wins} ${wins === 1 ? 'Sieg' : 'Siege'}`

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
export type AllStatisticsLoad = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: Record<FilterKey, GroupStatistics> }

/** All six player-count filters of a report, read in parallel on each route entry
 * or retry (#411), so switching the filter needs no further request and shows no
 * loading state. Any failure fails the whole set; 401/403/404 abort the remaining
 * reads and are handed to the group page, as for a single read. */
export function useAllGroupStatistics(groupId: string, onAccessError: (error: unknown) => void) {
  const [revision, setRevision] = useState(0)
  const key = `${groupId}|${revision}`
  const [result, setResult] = useState<{ key: string; load: AllStatisticsLoad } | null>(null)
  const [currentKey, setCurrentKey] = useState(key)
  if (currentKey !== key) {
    setCurrentKey(key)
    setResult(null)
  }
  const accessError = useRef(onAccessError)
  useEffect(() => { accessError.current = onAccessError })
  useEffect(() => {
    const controller = new AbortController()
    Promise.all(playerCountFilters.map(playerCount => getGroupStatistics(groupId, controller.signal, playerCount))).then(reads => {
      if (controller.signal.aborted) return
      const data = Object.fromEntries(reads.map((read, index) => [filterKey(playerCountFilters[index]), read])) as Record<FilterKey, GroupStatistics>
      setResult({ key, load: { status: 'ready', data } })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      controller.abort()
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) accessError.current(error)
      else setResult({ key, load: { status: 'error' } })
    })
    return () => controller.abort()
  }, [groupId, key])
  const load: AllStatisticsLoad = result?.key === key ? result.load : { status: 'loading' }
  return { load, retry: () => setRevision(value => value + 1) }
}
