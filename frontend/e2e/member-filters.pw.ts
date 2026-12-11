import { expect, test, type Page } from '@playwright/test'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'
import * as ink from './inkIndicator.ts'
import { SLIDE_MS, stepNames } from './inkIndicator.ts'

// The Members filters carry the playgroup tab ink indicator (#466), with synthetic, non-sensitive data.
const id = (n: number) => `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`
const groupId = id(100)
const members = [
  { userId: id(1), username: 'Gandalf', role: 'OWNER' },
  { userId: id(2), username: 'Aragorn', role: 'MEMBER' },
  { userId: id(3), username: 'Flinker Waschbär', role: 'MEMBER', quickProfile: true },
]
const names = ['Alle', 'Nur registrierte Nutzer', 'Nur Schnellprofile']

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 })
  await ink.recordInkSteps(page)
  await page.route('https://cards.scryfall.io/**', route => route.abort())
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { id: members[0].userId, username: 'Gandalf' } })
    if (path === '/api/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'demo' } })
    if (path === `/api/groups/${groupId}`) return route.fulfill({ json: { id: groupId, name: 'Commander-Runde', role: 'OWNER', members } })
    if (await fulfillNoOwnershipTransfer(route)) return
    return route.fulfill({ json: [] })
  })
  await page.goto(`/playgroups/${groupId}/members`)
  await expect(filters(page)).toBeVisible()
}

const filters = (page: Page) => page.getByRole('group', { name: 'Mitglieder filtern' })
const filter = (page: Page, name: string) => filters(page).getByRole('button', { name, exact: true })
const underline = (page: Page) => ink.underline(page, 'member-filters')
const shadow = (page: Page) => ink.shadow(page, 'member-filters')
const steps = (page: Page) => ink.steps(page, 'member-filters')

/** Asserts the underline lies under the pressed filter's label and the shadow stays inside its own cell. */
async function expectUnder(page: Page, name: string, { withShadow = true } = {}) {
  const button = filter(page, name)
  await expect(button).toHaveAttribute('aria-pressed', 'true', { timeout: 0 })
  const word = (await button.locator('[data-ink-label]').boundingBox())!
  const cell = (await button.boundingBox())!
  const line = (await underline(page).boundingBox())!
  expect(Math.abs(line.x - word.x)).toBeLessThan(1)
  expect(Math.abs(line.width - word.width)).toBeLessThan(1)
  expect(line.y).toBeGreaterThanOrEqual(word.y + word.height)
  expect(line.y + line.height).toBeLessThanOrEqual(cell.y + cell.height)
  if (!withShadow) return
  const shade = (await shadow(page).boundingBox())!
  expect(shade.x).toBeGreaterThanOrEqual(cell.x - 0.5)
  expect(shade.x + shade.width).toBeLessThanOrEqual(cell.x + cell.width + 0.5)
  expect(shade.y).toBeGreaterThanOrEqual(cell.y - 0.5)
  expect(shade.y + shade.height).toBeLessThanOrEqual(cell.y + cell.height + 0.5)
  expect(shade.x).toBeLessThanOrEqual(word.x)
  expect(shade.x + shade.width).toBeGreaterThanOrEqual(word.x + word.width)
  // Neither part reaches a neighboring label.
  for (const other of names.filter(other => other !== name)) {
    const label = (await filter(page, other).locator('[data-ink-label]').boundingBox())!
    for (const box of [line, shade]) expect(box.x + box.width <= label.x || box.x >= label.x + label.width).toBe(true)
  }
}

/** Waits until the decoration rests, complete, under the named filter. */
async function settled(page: Page, name: string, options?: { withShadow?: boolean }) {
  await expect(async () => {
    expect(await ink.decorationAnimations(page, 'member-filters')).toEqual([])
    await expect(underline(page)).toHaveAttribute('data-phase', 'drawn', { timeout: 0 })
    await expectUnder(page, name, options)
  }).toPass()
}

async function capture(page: Page, name: string) {
  await page.locator('[data-parchment-sheet]').filter({ has: filters(page) }).screenshot({ path: `${process.env.MTG_SCREENSHOTS}/${name}.png` })
}

for (const width of [320, 390, 1280]) {
  test(`the filters read as labels; a change slides the shadow and draws the underline at ${width}px`, async ({ page }) => {
    await open(page, width)
    // First render: complete, nothing animating.
    await settled(page, 'Alle')
    expect(stepNames(await steps(page))).toEqual(['drawn'])
    await expect(underline(page)).toHaveAttribute('aria-hidden', 'true')
    await expect(shadow(page)).toHaveAttribute('aria-hidden', 'true')
    // No borders, fills or ripple; at least 48px high; the selected label in the primary ink like the selected tab.
    for (const name of names) {
      const button = filter(page, name)
      await expect(button).toHaveCSS('border-top-width', '0px')
      await expect(button).toHaveCSS('border-left-width', '0px')
      await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(48)
    }
    const tabColor = (selected: boolean) => page.getByRole('tab', { name: selected ? 'Members' : 'Games' }).evaluate(element => getComputedStyle(element).color)
    await expect(filter(page, 'Alle')).toHaveCSS('color', await tabColor(true))
    await expect(filter(page, 'Nur Schnellprofile')).toHaveCSS('color', await tabColor(false))

    await ink.clearSteps(page)
    await filter(page, 'Nur registrierte Nutzer').hover()
    await expect(filter(page, 'Nur registrierte Nutzer')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    await filter(page, 'Nur registrierte Nutzer').click()
    await expect(filters(page).locator('.MuiTouchRipple-root, .MuiTouchRipple-child')).toHaveCount(0)
    await settled(page, 'Nur registrierte Nutzer')
    // The old underline goes at once and the shadow slides; only then does the new stroke draw.
    const log = await steps(page)
    expect(stepNames(log)).toEqual(['hidden', 'slide', 'drawing', 'draw', 'drawn'])
    expect(log[2].at - log[1].at).toBeGreaterThanOrEqual(SLIDE_MS)
    // The playgroup tabs' indicator stays where it is.
    expect(await ink.steps(page, 'tabs')).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    // Selecting the active filter again changes nothing.
    await ink.clearSteps(page)
    await filter(page, 'Nur registrierte Nutzer').click()
    await expect(filter(page, 'Nur registrierte Nutzer')).toHaveAttribute('aria-pressed', 'true')
    await settled(page, 'Nur registrierte Nutzer')
    expect(await steps(page)).toEqual([])
  })
}

for (const width of [320, 390]) {
  test(`on a narrow screen the long labels take at most two lines (exactly two at 320px) and the indicator follows them at ${width}px`, async ({ page }) => {
    await open(page, width)
    for (const name of ['Nur registrierte Nutzer', 'Nur Schnellprofile']) {
      await filter(page, name).click()
      await settled(page, name)
      const label = filter(page, name).locator('[data-ink-label]')
      // An inline element has one client rect per line it occupies.
      const lines = await label.evaluate(element => new Set([...element.getClientRects()].map(rect => Math.round(rect.top))).size)
      // At 320px both labels must wrap; at 390px a label may fit on one line, depending on the font, but never takes three.
      if (width === 320) expect(lines, `${name} lines`).toBe(2)
      else expect(lines, `${name} lines`).toBeLessThanOrEqual(2)
      // The shadow covers all lines and stays inside the cell vertically too; the underline runs under the last line (settled()).
      const word = (await label.boundingBox())!
      const cell = (await filter(page, name).boundingBox())!
      const shade = (await shadow(page).boundingBox())!
      expect(shade.y).toBeLessThanOrEqual(word.y)
      expect(shade.y + shade.height).toBeGreaterThanOrEqual(word.y + word.height)
      expect(shade.y).toBeGreaterThanOrEqual(cell.y - 0.5)
      expect(shade.y + shade.height).toBeLessThanOrEqual(cell.y + cell.height + 0.5)
    }
  })
}

test('keyboard activation runs the same sequence and keeps the focus outline separate from the shadow', async ({ page }) => {
  await open(page, 1280)
  await settled(page, 'Alle')
  await ink.clearSteps(page)
  // The group keeps its own roving focus: arrow keys move between filters, Space selects.
  await filter(page, 'Alle').focus()
  await page.keyboard.press('ArrowRight')
  await expect(filter(page, 'Nur registrierte Nutzer')).toBeFocused()
  await page.keyboard.press('Space')
  await settled(page, 'Nur registrierte Nutzer')
  expect(stepNames(await steps(page))).toEqual(['hidden', 'slide', 'drawing', 'draw', 'drawn'])
  await page.keyboard.press('ArrowRight')
  await expect(filter(page, 'Nur Schnellprofile')).toBeFocused()
  await expect(filter(page, 'Nur registrierte Nutzer')).toHaveAttribute('aria-pressed', 'true')
  await expect(filter(page, 'Nur Schnellprofile')).toHaveCSS('outline-style', 'solid')
  await expect(filter(page, 'Nur Schnellprofile')).toHaveCSS('outline-width', '3px')
  await expect(filters(page).locator('.MuiTouchRipple-root')).toHaveCount(0)
})

test('Back from a member\'s decks restores the filter with its complete indicator, without animation', async ({ page }) => {
  await open(page, 390)
  await filter(page, 'Nur Schnellprofile').click()
  await settled(page, 'Nur Schnellprofile')
  await page.getByRole('list', { name: 'Aktive Mitglieder' }).getByText('Flinker Waschbär').click()
  await expect(filters(page)).toHaveCount(0)
  await ink.clearSteps(page)
  await page.goBack()
  await settled(page, 'Nur Schnellprofile')
  expect(stepNames(await steps(page))).toEqual(['drawn'])
})

test('under reduced motion the shadow jumps and the complete underline appears at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, 390)
  await settled(page, 'Alle')
  await ink.clearSteps(page)
  await filter(page, 'Nur Schnellprofile').click()
  await settled(page, 'Nur Schnellprofile')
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
  await filter(page, 'Nur Schnellprofile').click()
  await settled(page, 'Nur Schnellprofile', { withShadow: false })
  if (process.env.MTG_SCREENSHOTS) await capture(page, 'filters-forced-colors-390')
})

// Label contrast at the darkest shadow point, also on the sheet's yellowed parts (the outer filters).
for (const width of [320, 1280]) {
  test(`selected filter labels keep 4.5:1 over the darkest part of the shadow at ${width}px`, async ({ page }, info) => {
    await open(page, width)
    const results: string[] = []
    for (const name of names) {
      if (name !== 'Alle') await filter(page, name).click()
      await settled(page, name)
      const { min, p2 } = await ink.contrastUnderLabel(page, filter(page, name).locator('[data-ink-label]'))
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
    for (const width of [320, 390, 1280]) {
      await open(page, width)
      await settled(page, 'Alle')
      await capture(page, `filters-rest-alle-${width}`)
      await filter(page, 'Nur registrierte Nutzer').click()
      await page.waitForTimeout(SLIDE_MS / 2)
      await capture(page, `filters-mid-slide-${width}`)
      await ink.phaseReached(page, 'member-filters', 'drawing')
      await page.waitForTimeout(150)
      await capture(page, `filters-mid-draw-${width}`)
      await settled(page, 'Nur registrierte Nutzer')
      await capture(page, `filters-rest-registrierte-${width}`)
    }
  })
})
