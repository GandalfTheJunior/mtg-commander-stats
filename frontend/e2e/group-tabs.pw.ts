import { expect, test, type Page } from '@playwright/test'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'
import * as ink from './inkIndicator.ts'
import { SLIDE_MS, stepNames } from './inkIndicator.ts'

// Ink shadow and quill underline of the playgroup tabs (#461).
const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`
const group = { id: id(1), name: 'Friday Night Commander', role: 'OWNER', members: [{ userId: id(2), username: 'Demo', role: 'OWNER' }] }
const stats = {
  players: [{ userId: id(2), username: 'Demo', deleted: false, deletedNumber: null, games: 3, wins: 1, winRatePercent: 33 }], decks: [],
  startPositions: [2, 3, 4, 5, 6].map(playerCount => ({ playerCount, seats: Array.from({ length: playerCount }, (_, i) => ({ startPosition: i + 1, games: 0, wins: 0, winRatePercent: null })) })),
  manaColors: ['W', 'U', 'B', 'R', 'G', 'C'].map(color => ({ color, games: 0, wins: 0, winRatePercent: null })),
  duration: { games: 0, measuredGames: 0, medianMillis: null, averageMillis: null },
}
const names = ['Overview', 'Games', 'Statistics', 'Members']
async function open(page: Page, width: number, path = '') {
  await page.setViewportSize({ width, height: 700 })
  await ink.recordInkSteps(page)
  await page.route('https://cards.scryfall.io/**', route => route.abort())
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()).pathname
    if (url === '/api/me') return route.fulfill({ json: { id: id(2), username: 'Demo' } })
    if (url === `/api/groups/${group.id}`) return route.fulfill({ json: group })
    if (await fulfillNoOwnershipTransfer(route)) return
    if (url.endsWith('/history')) return route.fulfill({ json: { games: [], nextCursor: null } })
    if (url.endsWith('/statistics')) return route.fulfill({ json: stats })
    return route.fulfill({ json: [] })
  })
  await page.goto(`/playgroups/${group.id}${path}`)
  await expect(page.getByRole('tablist', { name: 'Playgroup-Bereiche' })).toBeVisible()
}

// The Members tab also shows the member filters' indicator (#466): every probe stays on the tabs' own.
const underline = (page: Page) => ink.underline(page, 'tabs')
const shadow = (page: Page) => ink.shadow(page, 'tabs')
const decorationAnimations = (page: Page) => ink.decorationAnimations(page, 'tabs')
const steps = (page: Page) => ink.steps(page, 'tabs')
const clearSteps = ink.clearSteps
const drawing = (page: Page) => ink.phaseReached(page, 'tabs', 'drawing')

/** Asserts the underline lies under the selected label's word and the shadow stays inside its own tab cell. */
async function expectUnder(page: Page, name: string, { withShadow = true } = {}) {
  const tab = page.getByRole('tab', { name, selected: true })
  const word = (await tab.locator('[data-ink-label]').boundingBox())!
  const cell = (await tab.boundingBox())!
  const line = (await underline(page).boundingBox())!
  expect(Math.abs(line.x - word.x)).toBeLessThan(1)
  expect(Math.abs(line.width - word.width)).toBeLessThan(1)
  expect(line.y).toBeGreaterThanOrEqual(word.y + word.height)
  expect(line.y + line.height).toBeLessThanOrEqual(cell.y + cell.height)
  if (!withShadow) return
  const shade = (await shadow(page).boundingBox())!
  expect(shade.x).toBeGreaterThanOrEqual(cell.x - 0.5)
  expect(shade.x + shade.width).toBeLessThanOrEqual(cell.x + cell.width + 0.5)
  expect(shade.x).toBeLessThanOrEqual(word.x)
  expect(shade.x + shade.width).toBeGreaterThanOrEqual(word.x + word.width)
  // Neither part reaches a neighboring label.
  for (const other of names.filter(other => other !== name)) {
    const label = (await page.getByRole('tab', { name: other }).locator('[data-ink-label]').boundingBox())!
    for (const box of [line, shade]) expect(box.x + box.width <= label.x || box.x >= label.x + label.width ||
      box.y + box.height <= label.y || box.y >= label.y + label.height).toBe(true)
  }
}

/** Waits until the decoration rests, complete, under the named tab. */
async function settled(page: Page, name: string, options?: { withShadow?: boolean }) {
  await expect(page.getByRole('tab', { name, selected: true })).toBeVisible()
  await expect(async () => {
    expect(await decorationAnimations(page)).toEqual([])
    await expect(underline(page)).toHaveAttribute('data-phase', 'drawn', { timeout: 0 })
    await expectUnder(page, name, options)
  }).toPass()
}

async function capture(page: Page, name: string) {
  await page.locator('[data-parchment-sheet]').first().screenshot({ path: `${process.env.MTG_SCREENSHOTS}/${name}.png` })
}

for (const width of [320, 390, 1280]) {
  test(`the selected tab shows its shadow and complete underline at once, then a switch slides and draws at ${width}px`, async ({ page }) => {
    await open(page, width)
    const cells = await page.getByRole('tab').evaluateAll(tabs => tabs.map(tab => tab.getBoundingClientRect()))
    expect(new Set(cells.map(cell => cell.y)).size).toBe(width <= 360 ? 2 : 1)
    expect(cells.every(cell => cell.width >= 44 && cell.height >= 44)).toBe(true)
    // First render: complete, nothing animating.
    await settled(page, 'Overview')
    expect(stepNames(await steps(page))).toEqual(['drawn'])
    await expect(underline(page)).toHaveAttribute('aria-hidden', 'true')
    await expect(shadow(page)).toHaveAttribute('aria-hidden', 'true')

    await clearSteps(page)
    await page.getByRole('tab', { name: 'Statistics' }).click()
    await settled(page, 'Statistics')
    // The old underline goes at once and the shadow slides; only then does the new stroke draw.
    const log = await steps(page)
    expect(stepNames(log)).toEqual(['hidden', 'slide', 'drawing', 'draw', 'drawn'])
    // The draw waits for the whole slide, from the frame the slide started in.
    expect(log[2].at - log[1].at).toBeGreaterThanOrEqual(SLIDE_MS)
    // The focus outline stays the tab's own, and the page does not overflow.
    await expect(page.getByRole('tab', { name: 'Statistics', selected: true })).toBeFocused()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}

test('a change during a slide or a draw restarts towards the latest tab without ghost lines', async ({ page }) => {
  await open(page, 390)
  await settled(page, 'Overview')
  await clearSteps(page)
  // Interrupt a slide, then a draw.
  await page.getByRole('tab', { name: 'Games' }).click()
  await page.getByRole('tab', { name: 'Members' }).click()
  // Members must have rendered first: until then the phase can still be the Games stroke's `drawing`.
  await expect(page.getByRole('tab', { name: 'Members', selected: true })).toBeVisible()
  await drawing(page)
  await page.getByRole('tab', { name: 'Overview' }).click()
  await settled(page, 'Overview')
  const log = stepNames(await steps(page)).filter(step => step !== 'slide' && step !== 'draw')
  // Never a finished stroke on the way: the half-drawn one is hidden at once and one stroke draws under the latest tab.
  expect(log.slice(-4)).toEqual(['drawing', 'hidden', 'drawing', 'drawn'])
  expect(log.slice(0, -1)).not.toContain('drawn')
  await expect(underline(page)).toHaveCount(1)
})

test('keyboard activation and Back/Forward run the same sequence', async ({ page }) => {
  await open(page, 1280)
  await settled(page, 'Overview')
  const sequence = ['hidden', 'slide', 'drawing', 'draw', 'drawn']
  await clearSteps(page)
  await page.getByRole('tab', { name: 'Overview' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Games' })).toBeFocused()
  await page.keyboard.press('Enter')
  await settled(page, 'Games')
  expect(stepNames(await steps(page))).toEqual(sequence)
  await clearSteps(page)
  await page.goBack()
  await settled(page, 'Overview')
  expect(stepNames(await steps(page))).toEqual(sequence)
  await clearSteps(page)
  await page.goForward()
  await settled(page, 'Games')
  expect(stepNames(await steps(page))).toEqual(sequence)
})

test('selecting the active Statistics tab from a report lands on the teaser without redrawing', async ({ page }) => {
  await open(page, 390, '/statistics/reports/players')
  await settled(page, 'Statistics')
  await clearSteps(page)
  await page.getByRole('tab', { name: 'Statistics' }).click()
  await expect(page).toHaveURL(new RegExp(`/playgroups/${group.id}/statistics$`))
  await expect(page.getByRole('heading', { name: 'Statistiken' })).toBeVisible()
  await settled(page, 'Statistics')
  expect(await steps(page)).toEqual([])
})

test('under reduced motion the shadow jumps and the complete underline appears at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, 390)
  await settled(page, 'Overview')
  await clearSteps(page)
  await page.getByRole('tab', { name: 'Members' }).click()
  await settled(page, 'Members')
  expect(stepNames(await steps(page))).toEqual(['drawn'])
})

test('under forced colors there is no shadow and a solid system-color underline', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'forced-colors emulation is Chromium-only')
  await page.emulateMedia({ forcedColors: 'active' })
  await open(page, 390)
  await expect(shadow(page)).toBeHidden()
  const style = await underline(page).evaluate(element => {
    const computed = getComputedStyle(element)
    return { mask: computed.maskImage, clip: computed.clipPath, height: computed.height }
  })
  expect(style).toEqual({ mask: 'none', clip: 'none', height: '2px' })
  await page.getByRole('tab', { name: 'Games' }).click()
  await settled(page, 'Games', { withShadow: false })
  if (process.env.MTG_SCREENSHOTS) await capture(page, 'tabs-forced-colors-390')
})

/**
 * Label contrast at the darkest shadow point (#461): with the label text made transparent, the
 * screenshot of each selected label's box (where the shadow is densest) is read back in the page.
 * The darkest pixel there, crease strokes included, must keep 4.5:1 against the label's color.
 */
for (const width of [320, 1280]) {
  test(`selected labels keep 4.5:1 over the darkest part of the shadow at ${width}px`, async ({ page }, info) => {
    await open(page, width)
    const results: string[] = []
    for (const name of names) {
      // Overview is selected on arrival; clicking it again would only start a touch ripple over the label.
      if (name !== 'Overview') await page.getByRole('tab', { name }).click()
      await settled(page, name)
      // The resting state: no tab interaction animation (MUI's touch ripple) may still darken the label's background.
      await page.getByRole('tablist').evaluate(list => Promise.all(list.getAnimations({ subtree: true })
        .map(animation => animation.finished.catch(() => undefined))))
      await expect.poll(() => page.getByRole('tablist').evaluate(list => list.querySelectorAll('.MuiTouchRipple-child').length)).toBe(0)
      const label = page.getByRole('tab', { name, selected: true }).locator('[data-ink-label]')
      const { min, p2 } = await ink.contrastUnderLabel(page, label)
      results.push(`${name}: darkest pixel ${min.toFixed(2)}:1, second percentile ${p2.toFixed(2)}:1`)
      expect(min, name).toBeGreaterThanOrEqual(4.5)
    }
    await info.attach(`contrast-${width}`, { body: results.join('\n') })
    if (process.env.MTG_PRINT_CONTRAST) console.log(`${info.project.name} ${width}px\n${results.join('\n')}`)
  })
}

// Evidence for the PO (MTG_SCREENSHOTS=<dir>): rest states and frames during the slide and the draw.
test.describe('PO evidence', () => {
  test.use({ deviceScaleFactor: 2 })
  test('screenshots of the rest states and mid-animation frames', async ({ page }) => {
    test.skip(!process.env.MTG_SCREENSHOTS, 'only when screenshots are requested')
    for (const width of [390, 1280]) {
      await open(page, width)
      await settled(page, 'Overview')
      await capture(page, `tabs-rest-overview-${width}`)
      await page.getByRole('tab', { name: 'Statistics' }).click()
      await page.waitForTimeout(SLIDE_MS / 2)
      await capture(page, `tabs-mid-slide-${width}`)
      await drawing(page)
      await page.waitForTimeout(150)
      await capture(page, `tabs-mid-draw-${width}`)
      await settled(page, 'Statistics')
      await capture(page, `tabs-rest-statistics-${width}`)
    }
  })
})
