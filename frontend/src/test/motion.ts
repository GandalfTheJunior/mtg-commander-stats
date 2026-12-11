import { vi } from 'vitest'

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
