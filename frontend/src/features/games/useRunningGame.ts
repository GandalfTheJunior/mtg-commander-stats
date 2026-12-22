import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError, isUuid } from '../../shared/http/client'
import type { Notice } from '../../app/App'
import { getGroup, type GroupDetails } from '../groups/api'
import { groupUnavailable } from '../groups/groupNavigation'
import { getRunningGame, type RunningGame } from './runningGames'
import { useForeground } from './useForeground'

export type RunningGameView = { status: 'loading' | 'error' | 'missing' } | { status: 'ready'; group: GroupDetails; game: RunningGame }

/**
 * One running game with its freshly authorized group (#581), shared by its page and the result form. It reads again when
 * the page returns to the foreground; while `paused` (a write is open) such a read is ignored. Transient failures of a
 * later read keep the shown state and only set `stale`.
 */
export function useRunningGame({ groupId, id, paused, onUnauthorized, onNotice }: {
  groupId: string; id: string; paused: boolean; onUnauthorized: () => void; onNotice: (notice: Notice) => void
}) {
  const navigate = useNavigate()
  const [view, setView] = useState<RunningGameView>({ status: 'loading' })
  const [stale, setStale] = useState(false)
  const latest = useRef({ paused, onUnauthorized, onNotice, navigate })
  useEffect(() => { latest.current = { paused, onUnauthorized, onNotice, navigate } })
  const life = useRef<AbortController | null>(null)
  const order = useRef(0)

  /** An older read or response never replaces a newer version. */
  const apply = useCallback((game: RunningGame, group?: GroupDetails) => setView(current =>
    current.status !== 'ready' ? group ? { status: 'ready', group, game } : current
      : { status: 'ready', group: group ?? current.group, game: game.version >= current.game.version ? game : current.game }), [])

  const accessLost = useCallback(() => {
    setView({ status: 'loading' })
    latest.current.onNotice({ kind: 'error', message: groupUnavailable })
    void latest.current.navigate('/playgroups', { replace: true, state: null })
  }, [])

  /** Reads the authoritative state. Null if access is gone, the read failed or it was superseded. */
  const read = useCallback(async (background = false): Promise<{ group: GroupDetails; game: RunningGame } | null> => {
    const signal = life.current?.signal
    if (!signal || signal.aborted) return null
    const turn = ++order.current
    const current = () => !signal.aborted && turn === order.current && !(background && latest.current.paused)
    const transient = () => {
      setStale(true)
      setView(shown => shown.status === 'ready' ? shown : { status: 'error' })
      return null
    }
    let game: RunningGame | null = null
    try {
      let group = await getGroup(groupId, signal)
      if (!current()) return null
      try {
        game = await getRunningGame(groupId, id, signal)
      } catch (error) {
        if (!current()) return null
        if (!(error instanceof ApiError) || ![403, 404].includes(error.status)) throw error
        // Only a fresh membership read tells a missing game from a lost group.
        group = await getGroup(groupId, signal)
        if (error.status !== 404 && current()) return transient()
      }
      if (!current()) return null
      setStale(false)
      if (!game) { setView({ status: 'missing' }); return null }
      apply(game, group)
      return { group, game }
    } catch (error) {
      if (!current()) return null
      if (error instanceof ApiError && error.status === 401) latest.current.onUnauthorized()
      else if (error instanceof ApiError && [400, 403, 404].includes(error.status)) accessLost()
      else return transient()
      return null
    }
  }, [groupId, id, apply, accessLost])

  useEffect(() => {
    const controller = new AbortController()
    life.current = controller
    void Promise.resolve().then(() => {
      if (controller.signal.aborted) return
      if (!isUuid(groupId)) accessLost()
      else if (!isUuid(id)) setView({ status: 'missing' })
      else void read()
    })
    return () => controller.abort()
  }, [groupId, id, read, accessLost])
  useForeground(() => { if (!latest.current.paused && isUuid(groupId) && isUuid(id)) void read(true) })

  const retry = useCallback(() => {
    setView(shown => shown.status === 'ready' ? shown : { status: 'loading' })
    void read()
  }, [read])
  const signal = useCallback(() => life.current?.signal, [])
  return { view, stale, read, retry, apply, signal }
}
