import type { Locator, Page } from '@playwright/test'

// Shared probes for the ink selection indicator (#461 playgroup tabs, #466 member filters). Each
// indicator sits in its own `[data-ink-indicator="<scope>"]` container, so the Members tab, which shows
// both, keeps them apart.

/** `SLIDE_MS` in src/features/groups/InkTabIndicator.tsx. */
export const SLIDE_MS = 300

export type InkScope = 'tabs' | 'member-filters'
export type Step = { step: string, at: number }
declare global { interface Window { inkSteps: Record<string, Step[]> } }

const container = (scope: InkScope) => `[data-ink-indicator="${scope}"]`

/**
 * Records, per indicator, each phase of the underline and each started slide or draw, so a sequence is
 * checked after the fact instead of racing a short animation window. Call before the page loads.
 */
export async function recordInkSteps(page: Page) {
  await page.addInitScript(() => {
    window.inkSteps = {}
    const log = (target: Element, step: string, at = performance.now()) => {
      const scope = target.closest('[data-ink-indicator]')?.getAttribute('data-ink-indicator')
      if (scope) (window.inkSteps[scope] ??= []).push({ step, at })
    }
    new MutationObserver(records => records.forEach(record => log(record.target as Element, (record.target as HTMLElement).dataset.phase ?? '')))
      .observe(document, { subtree: true, attributes: true, attributeFilter: ['data-phase'] })
    // The slide and the draw are Web Animations: log each at the time it actually started running
    // (its start time is on the same clock as performance.now()).
    const animate = Element.prototype.animate
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
      const animation = animate.apply(this, args)
      const step = this.matches('[data-ink-shadow]') ? 'slide' : this.matches('[data-ink-underline]') ? 'draw' : null
      if (step) animation.ready.then(() => log(this, step, Number(animation.startTime)), () => undefined)
      return animation
    }
  })
}

export const underline = (page: Page, scope: InkScope) => page.locator(`${container(scope)} [data-ink-underline]`)
export const shadow = (page: Page, scope: InkScope) => page.locator(`${container(scope)} [data-ink-shadow]`)
export const steps = (page: Page, scope: InkScope) => page.evaluate(scope => window.inkSteps[scope] ?? [], scope)
export const stepNames = (log: Step[]) => log.map(({ step }) => step)
export const clearSteps = (page: Page) => page.evaluate(() => { window.inkSteps = {} })

/** Running animations of one indicator's decoration (shadow slide, underline draw). */
export const decorationAnimations = (page: Page, scope: InkScope) => page.evaluate(selector => document.getAnimations()
  .filter(animation => animation.effect instanceof KeyframeEffect && (animation.effect.target as Element | null)?.matches(`${selector} [data-ink-shadow], ${selector} [data-ink-underline]`))
  .map(animation => ((animation.effect as KeyframeEffect).target as HTMLElement).hasAttribute('data-ink-shadow') ? 'slide' : 'draw'), container(scope))

/** Waits, in the page's frames, until one indicator's underline reaches `phase`. */
export const phaseReached = (page: Page, scope: InkScope, phase: string) => page.waitForFunction(
  ({ selector, phase }) => document.querySelector<HTMLElement>(`${selector} [data-ink-underline]`)?.dataset.phase === phase,
  { selector: container(scope), phase }, { polling: 'raf' })

/**
 * Label contrast at the darkest shadow point: with the label text made transparent, the screenshot of
 * the label's box (where the shadow is densest) is read back in the page. Returns the darkest pixel's
 * and the second percentile's contrast ratio against the label's own color, crease strokes included.
 */
export async function contrastUnderLabel(page: Page, label: Locator) {
  const color = await label.evaluate(element => getComputedStyle(element).color)
  await label.evaluate(element => { element.style.color = 'transparent' })
  const box = (await label.boundingBox())!
  const png = await page.screenshot({ clip: box, scale: 'css' })
  await label.evaluate(element => { element.style.color = '' })
  return page.evaluate(async ({ data, color }) => {
    const channel = (value: number) => { const c = value / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
    const luminance = (r: number, g: number, b: number) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')!
    context.drawImage(bitmap, 0, 0)
    const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data
    const [r, g, b] = color.match(/\d+/g)!.map(Number)
    const text = luminance(r, g, b)
    const ratios: number[] = []
    for (let i = 0; i < pixels.length; i += 4) {
      const background = luminance(pixels[i], pixels[i + 1], pixels[i + 2])
      ratios.push((Math.max(background, text) + 0.05) / (Math.min(background, text) + 0.05))
    }
    ratios.sort((a, b) => a - b)
    return { min: ratios[0], p2: ratios[Math.floor(ratios.length * 0.02)] }
  }, { data: png.toString('base64'), color })
}
