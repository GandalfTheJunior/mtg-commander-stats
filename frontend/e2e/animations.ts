import type { Locator, Page } from '@playwright/test'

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

/**
 * #462: skips a parchment dialog's unroll. The sheet is usable at once, but while it unrolls its clip hides part of
 * it, so a pointer click would wait for Playwright's hit test to retry. For flows that are not about the animation.
 */
export async function unrolled(dialog: Locator) {
  await dialog.evaluate(paper => paper.getAnimations({ subtree: true })
    .filter(animation => (animation.effect as KeyframeEffect).target === paper)
    .forEach(animation => animation.finish()))
}

/**
 * #462: waits, frame by frame, until every parchment dialog has rolled up and left; until then a closing dialog's
 * backdrop still takes raw pointer input.
 */
export async function parchmentDialogsLeft(page: Page) {
  await page.waitForFunction(() => !document.querySelector('[data-parchment-dialog]'))
}
