import { act, waitFor } from '@testing-library/react'
import { holdClosed, inkIn, sheetUp, waitPrepared } from '../shared/ui/parchmentUnroll'
import { expect, onTestFinished, vi } from 'vitest'

const motion = window.matchMedia

/**
 * #462: closed parchment pickers stay mounted for their roll-up (450ms, #548). Editor integration tests run their
 * steps faster than that, so every query would also search the closing sheets. Files that only need the
 * results prefer reduced motion; the dialogs' motion has its own unit and browser tests, and a test about it
 * calls `allowMotion()`. Undone by `vi.unstubAllGlobals()`.
 */
export function preferReducedMotion() {
  vi.stubGlobal('matchMedia', (query: string) => query.includes('prefers-reduced-motion: reduce') ? { ...motion(query), matches: true } : motion(query))
}

export function allowMotion() {
  vi.stubGlobal('matchMedia', motion)
}

/**
 * #509: a parchment dialog's opening follows its animations through the Web Animations API, which jsdom lacks, so there
 * it opens at rest. Tests about the opening phases provide the API (reporting no running animation, so the sheet moves
 * on by its own events or fallback timers) for the rest of the test.
 */
export function animateDialogs() {
  Object.defineProperty(document, 'getAnimations', { configurable: true, value: () => [] })
  onTestFinished(() => { delete (document as { getAnimations?: unknown }).getAnimations })
}

/** #509: the animation that ends each opening phase of a parchment dialog, and where it runs. */
const phaseEnds: Record<string, [{ name: string }, (sheet: Element) => Element]> = {
  waiting: [waitPrepared, sheet => sheet],
  closed: [holdClosed, sheet => sheet],
  travel: [sheetUp, sheet => sheet],
  reveal: [inkIn, sheet => Array.from(sheet.children).find(child => !child.hasAttribute('data-roll-track'))!],
}

/**
 * #509: finishes the opening of every open parchment dialog, as a browser reports each phase's animation ending (jsdom
 * runs no CSS animations, so a sheet would otherwise only follow its fallback timers), then waits until closing sheets
 * that were still blank have left. Until it rests, a dialog's content is transparent and takes no input.
 */
export async function dialogsSettled() {
  const unsettled = () => Array.from(document.querySelectorAll('[data-parchment-dialog] [data-phase]:not([data-phase="open"])'))
  for (let round = 0; round < 8; round++) {
    const opening = unsettled().filter(sheet => !sheet.hasAttribute('data-rolling-up'))
    if (opening.length === 0) break
    act(() => {
      for (const sheet of opening) {
        const [animation, target] = phaseEnds[sheet.getAttribute('data-phase')!]
        const event = new Event('animationend', { bubbles: true })
        Object.defineProperty(event, 'animationName', { value: animation.name })
        target(sheet).dispatchEvent(event)
      }
    })
    await act(async () => {})
  }
  await waitFor(() => expect(unsettled()).toEqual([]), { timeout: 3000 })
}
