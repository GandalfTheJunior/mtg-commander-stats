import { useCallback, useRef } from 'react'

// Longer than any roll-up of a parchment dialog.
const LIMIT = 600

/**
 * Lets a confirmed dialog roll up before its page leaves (#581). The wait is bounded: a dialog reopened at the very
 * moment its previous roll-up ends does not report its next one, and the page must not stay behind then.
 */
export function useRollUp() {
  const waiting = useRef<(() => void) | null>(null)
  const wait = useCallback(() => new Promise<void>(resolve => {
    const timer = setTimeout(done, LIMIT)
    function done() {
      clearTimeout(timer)
      if (waiting.current === done) waiting.current = null
      resolve()
    }
    waiting.current = done
  }), [])
  /** For `onExited`: whether a page was waiting for this roll-up. */
  const exited = useCallback(() => {
    if (!waiting.current) return false
    waiting.current()
    return true
  }, [])
  return { wait, exited }
}
