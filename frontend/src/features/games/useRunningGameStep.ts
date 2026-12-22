import { useRef, useState } from 'react'
import { ApiError } from '../../shared/http/client'
import { changeRunningGame, isRejected, type RunningGame, type RunningGameStep } from './runningGames'
import type { useRunningGame } from './useRunningGame'

const reached = { stop: 'AWAITING_RESULT', resume: 'RUNNING', cancel: 'CANCELLED' } as const

/**
 * Stop, resume and cancel (#581). A step counts as done only once the server confirmed it: with its response, or, after
 * a conflict, by the state read again. `unconfirmed` names a step without either. It always sends the version last
 * read, so repeating it cannot apply it twice, and any newer version settles it.
 */
export function useRunningGameStep(running: ReturnType<typeof useRunningGame>, onUnauthorized: () => void) {
  const [busy, setBusy] = useState<RunningGameStep | null>(null)
  const [open, setOpen] = useState<{ kind: RunningGameStep; version: number } | null>(null)
  /** Another device changed the game to a state other than the requested one. */
  const [moved, setMoved] = useState(false)
  const pending = useRef(false)

  async function step(kind: RunningGameStep): Promise<RunningGame | null> {
    const signal = running.signal()
    if (pending.current || running.view.status !== 'ready' || !signal || signal.aborted) return null
    const { groupId, id, version } = running.view.game
    pending.current = true
    setBusy(kind)
    setMoved(false)
    try {
      const game = await changeRunningGame(groupId, id, kind, version, signal)
      if (signal.aborted) return null
      setOpen(null)
      running.apply(game)
      return game
    } catch (error) {
      if (signal.aborted) return null
      if (error instanceof ApiError && error.status === 401) { onUnauthorized(); return null }
      if (!isRejected(error)) {
        setOpen({ kind, version })
        // A denial may mean a lost group or starter role: read again, never repeat the step.
        if (error instanceof ApiError && [403, 404].includes(error.status)) await running.read()
        return null
      }
      setOpen(null)
      const read = await running.read()
      if (signal.aborted || !read) return null
      const { game } = read
      if (game.state === reached[kind]) return game
      setMoved(true)
      return null
    } finally {
      pending.current = false
      if (!signal.aborted) setBusy(null)
    }
  }
  const unconfirmed = open && running.view.status === 'ready' && running.view.game.version === open.version ? open.kind : null
  return { step, busy, unconfirmed, moved }
}
