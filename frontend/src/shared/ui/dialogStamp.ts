import { createContext, useContext, useState } from 'react'

/** #509: the content of a parchment dialog fades in on the settled sheet and out again before it rolls down. */
export const INK_FADE = 120

/** A content reveal that needs no waiting: a dialog that opened at rest (reduced motion). */
export const REVEALED_AT_REST = Number.NEGATIVE_INFINITY

/**
 * The moment (`performance.now()`) the current opening's content started to fade in, null before, undefined outside
 * a parchment dialog (#509).
 */
export const RevealedAt = createContext<number | null | undefined>(undefined)

/**
 * The stamp delay of a wax seal in a parchment dialog (#457, #509): undefined (unstamped) until the content of the
 * current opening is revealed. A seal that waited on the blank sheet starts its stamp in the same frame as the
 * content fade, so it waits for all of it; a seal that appears later waits only for the rest, or is stamped at once.
 * `offset` staggers a second seal. Outside a parchment dialog a seal is not stamped.
 */
export function useStampDelay(offset = 0): number | undefined {
  const revealedAt = useContext(RevealedAt)
  const [delay, setDelay] = useState(() => typeof revealedAt === 'number'
    ? Math.max(0, Math.round(revealedAt + INK_FADE - performance.now())) + offset : undefined)
  if (delay === undefined && typeof revealedAt === 'number') setDelay(INK_FADE + offset)
  return delay
}
