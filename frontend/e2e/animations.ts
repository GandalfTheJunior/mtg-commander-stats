import { expect, type Locator, type Page } from '@playwright/test'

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
 * #462, #509: skips a parchment dialog's opening and waits until its content shows at rest and its seals are stamped
 * on. Until then the content takes no activation, so a click would be swallowed or wait for Playwright's hit test. For flows
 * that are not about the animation. Needs the page's real timers: the closed roll and the content fade are timed.
 */
export async function unrolled(dialog: Locator) {
  await dialog.evaluate(async paper => {
    while (paper.getAttribute('data-phase') !== 'open') {
      for (const animation of paper.getAnimations({ subtree: true }).filter(animation => (animation.effect as KeyframeEffect).target === paper)) animation.finish()
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    // A seal takes no activation until its stamp has made it visible (#509).
    while (Array.from(paper.querySelectorAll('.wax-seal')).some(seal => Number(getComputedStyle(seal).opacity) < 1)) {
      await new Promise(resolve => setTimeout(resolve, 10))
    }
  })
}

/**
 * #509: waits until a parchment dialog's content rests and its seals are stamped on, without finishing animations or
 * using the page's timers (it also works under a fake clock). Until then nothing in it can be activated, not even by a
 * click dispatched straight to a control.
 */
export async function readyForInput(dialog: Locator) {
  await expect(dialog).toHaveAttribute('data-phase', 'open')
  await expect.poll(() => dialog.evaluate(paper => Array.from(paper.querySelectorAll('.wax-seal'))
    .every(seal => Number(getComputedStyle(seal).opacity) === 1))).toBe(true)
}

/**
 * Seek only the dialog's sheet and paint, which carry the roll, leaving seal stamps and content alone. Seeking waits
 * until the blank sheet travels (#509): the closed roll before it is static.
 */
export function unrollAt(dialog: Locator, at?: number) {
  return dialog.evaluate(async (paper, time) => {
    const roll = paper.querySelector('[data-parchment-roll]')!
    if (time !== undefined) while (paper.getAttribute('data-phase') === 'closed') await new Promise(resolve => setTimeout(resolve, 5))
    const animations = paper.getAnimations({ subtree: true }).filter(animation => (animation.effect as KeyframeEffect).target === paper)
    if (time !== undefined) for (const animation of animations) { animation.pause(); animation.currentTime = time }
    const sheet = paper.getBoundingClientRect(), barrel = roll.getBoundingClientRect()
    const shift = new DOMMatrixReadOnly(getComputedStyle(paper).transform).m42
    const ink = Array.from(paper.children).filter(child => !child.hasAttribute('data-roll-track'))
    // Rounded: the sheet's offsets are computed from its size, so they can differ from whole pixels in the last digits.
    const round = (value: number) => Math.round(value * 100) / 100
    return { count: animations.length, rollTop: round(barrel.top - roll.parentElement!.getBoundingClientRect().top + shift), height: sheet.height,
      width: sheet.width, rollWidth: barrel.width, rollHeight: barrel.height, viewportTop: barrel.top, clip: getComputedStyle(paper).clipPath,
      phase: paper.getAttribute('data-phase'), ink: Math.max(...ink.map(child => Number(getComputedStyle(child).opacity))) }
  }, at)
}

/**
 * Seek the roll-down in the same page task after React commits. A slow frame can outlast the exit timer. Times count
 * from the start of the roll-down, after a revealed sheet has faded its content (#509).
 */
export function rollUp(dialog: Locator) {
  return dialog.evaluate(async paper => {
    const title = paper.querySelector('.MuiDialogTitle-root')
    const restTop = title?.getBoundingClientRect().top
    paper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await new Promise(resolve => setTimeout(resolve, 0))
    // #543: halfway through the content fade of a revealed sheet, the title still stands where it rested, inside the
    // sheet's visible window (which starts 12px above the roll's far edge), and is still partly visible.
    for (const animation of paper.getAnimations({ subtree: true })) { animation.pause(); animation.currentTime = 60 }
    const sheet = paper.getBoundingClientRect()
    const titleBox = title?.getBoundingClientRect()
    const ink = title ? Array.from(paper.children).find(child => child.contains(title)) : undefined
    const fading = title && titleBox ? { shift: Math.round((titleBox.top - restTop!) * 100) / 100 + 0,
      inWindow: titleBox.top >= sheet.top + sheet.height - 12, opacity: Number(getComputedStyle(ink!).opacity) } : null
    const roll = paper.querySelector('[data-parchment-roll]')!
    // #543: the sheet and its paint carry the roll; positions count from where the sheet stands at rest.
    const animations = paper.getAnimations({ subtree: true }).filter(animation => (animation.effect as KeyframeEffect).target === paper)
    const rollAt = (time: number) => {
      for (const animation of animations) { animation.pause(); animation.currentTime = time + Number(animation.effect!.getTiming().delay) }
      const offset = roll.getBoundingClientRect().top - roll.parentElement!.getBoundingClientRect().top
        + new DOMMatrixReadOnly(getComputedStyle(paper).transform).m42
      return Math.round(offset * 100) / 100
    }
    const delay = Math.max(0, ...animations.map(animation => Number(animation.effect!.getTiming().delay)))
    // #548: the roll-up takes 450ms.
    return { count: animations.length, start: rollAt(0), middle: rollAt(225), end: rollAt(449), inert: paper.hasAttribute('inert'),
      mounted: paper.isConnected, height: paper.getBoundingClientRect().height, delay, fading }
  })
}

/**
 * #462: waits, frame by frame, until every parchment dialog has rolled up and left; until then a closing dialog's
 * backdrop still takes raw pointer input.
 */
export async function parchmentDialogsLeft(page: Page) {
  await page.waitForFunction(() => !document.querySelector('[data-parchment-dialog]'))
}

/**
 * #509: finishes the blank sheet's travel and, as its content starts to fade in, measures for each seal stamp how long
 * after the content fade ends the stamp begins (ms, on the document timeline). Negative values would mean a stamp
 * before the ink shows.
 */
export function stampsAfterInk(dialog: Locator) {
  return dialog.evaluate(async paper => {
    while (paper.getAttribute('data-phase') !== 'reveal') {
      for (const animation of paper.getAnimations({ subtree: true }).filter(animation => (animation.effect as KeyframeEffect).target === paper)) animation.finish()
      await new Promise(resolve => setTimeout(resolve, 5))
    }
    const ink = Array.from(paper.children).filter(child => !child.hasAttribute('data-roll-track'))
      .flatMap(child => child.getAnimations()).filter(animation => animation instanceof CSSAnimation)
    const stamps = Array.from(paper.querySelectorAll('.wax-seal')).flatMap(seal => seal.getAnimations()).filter(animation => animation instanceof CSSAnimation)
    await Promise.allSettled([...ink, ...stamps].map(animation => animation.ready))
    const started = (animation: Animation) => animation.startTime !== null
    const inkEnd = Math.max(...ink.filter(started).map(animation => Number(animation.startTime) + Number(animation.effect!.getComputedTiming().endTime)))
    return { inks: ink.filter(started).length,
      stamps: stamps.filter(started).map(animation => Number(animation.startTime) + Number(animation.effect!.getTiming().delay) - inkEnd) }
  })
}

