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
  await dialog.evaluate(paper => {
    const roll = paper.querySelector('[data-parchment-roll]')!
    for (const animation of [...paper.getAnimations(), ...roll.getAnimations()]) animation.finish()
  })
}

/** Seek only the dialog's clip and barrel, leaving seal stamps and content transitions alone. */
export function unrollAt(dialog: Locator, at?: number) {
  return dialog.evaluate((paper, time) => {
    const roll = paper.querySelector('[data-parchment-roll]')!
    const animations = [...paper.getAnimations(), ...roll.getAnimations()]
    if (time !== undefined) for (const animation of animations) { animation.pause(); animation.currentTime = time }
    const sheet = paper.getBoundingClientRect(), barrel = roll.getBoundingClientRect()
    return { count: animations.length, rollTop: barrel.top - roll.parentElement!.getBoundingClientRect().top, height: sheet.height,
      width: sheet.width, rollWidth: barrel.width, rollHeight: barrel.height, viewportTop: barrel.top, clip: getComputedStyle(paper).clipPath }
  }, at)
}

/** Seek the roll-up in the same page task after React commits. A slow frame can outlast the 350ms exit timer. */
export function rollUp(dialog: Locator) {
  return dialog.evaluate(async paper => {
    paper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await new Promise(resolve => setTimeout(resolve, 0))
    const roll = paper.querySelector('[data-parchment-roll]')!
    const animations = [...paper.getAnimations(), ...roll.getAnimations()]
    const rollAt = (time: number) => {
      for (const animation of animations) { animation.pause(); animation.currentTime = time }
      return roll.getBoundingClientRect().top - roll.parentElement!.getBoundingClientRect().top
    }
    return { count: animations.length, start: rollAt(0), middle: rollAt(175), end: rollAt(349), inert: paper.hasAttribute('inert'),
      mounted: paper.isConnected, height: paper.getBoundingClientRect().height }
  })
}

/**
 * #462: waits, frame by frame, until every parchment dialog has rolled up and left; until then a closing dialog's
 * backdrop still takes raw pointer input.
 */
export async function parchmentDialogsLeft(page: Page) {
  await page.waitForFunction(() => !document.querySelector('[data-parchment-dialog]'))
}
