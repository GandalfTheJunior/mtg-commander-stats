import type { Page } from '@playwright/test'

// Id of the stone wall's firelight animations (#451): `FIRELIGHT_ANIMATION` in
// `src/shared/ui/StoneBackdrop.tsx`, whose unit test pins the same value.
const FIRELIGHT_ANIMATION = 'stone-firelight'

/**
 * Waits until every transition on the page has finished, so captures show the final state. The
 * firelight on the stone wall (#451) never ends and is skipped.
 */
export async function transitionsFinished(page: Page) {
  await page.evaluate(firelight => Promise.all(document.getAnimations()
    .filter(animation => animation.id !== firelight)
    .map(animation => animation.finished.catch(() => undefined))), FIRELIGHT_ANIMATION)
}
