import { waitFor } from '@testing-library/react'
import { expect, vi } from 'vitest'

const motion = window.matchMedia

/**
 * #462: closed parchment pickers stay mounted for their 350ms roll-up. Editor integration tests run their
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
 * #509: waits until every parchment dialog has unrolled its blank sheet and shown its content (jsdom has no CSS
 * animations, so the sheet follows its timers). Until then the content is transparent and takes no pointer input.
 */
export async function dialogsSettled() {
  await waitFor(() => expect(document.querySelector('[data-parchment-dialog] [data-phase]:not([data-phase="open"])')).toBeNull(), { timeout: 3000 })
}
