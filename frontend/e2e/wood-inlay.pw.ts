import { expect, test } from '@playwright/test'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'

// Synthetic, non-sensitive fixtures; every API read is intercepted.
const id = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, '0')}`
const group = { id: id(10), name: 'Die Gefährten', role: 'OWNER', members: [{ userId: id(1), username: 'Demo', role: 'OWNER', quickProfile: false }] }

test('the text on the wood table is inlaid in maple without dividers (#409)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/**', async route => {
    if (await fulfillNoOwnershipTransfer(route)) return
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { id: id(1), username: 'Demo' } })
    if (path === `/api/groups/${group.id}`) return route.fulfill({ json: group })
    return route.fulfill({ json: [] })
  })
  await page.goto(`/playgroups/${group.id}/games/new`)
  const title = page.getByRole('heading', { level: 2, name: 'Spiel erfassen' })
  const hint = page.locator('#game-reorder-hint')
  // The first render of the editor in a freshly started WebKit took up to about five seconds
  // in CI with or without the inlay (#410 burn-in: 3.2s cold vs 0.3s warm after the group
  // response); this test can be the first in that browser, so allow for the cold start.
  await expect(hint).toBeVisible({ timeout: 15_000 })
  const style = (locator: typeof title) => locator.evaluate(element => {
    const s = getComputedStyle(element)
    return { font: s.fontFamily, weight: s.fontWeight, clip: s.backgroundClip || s.webkitBackgroundClip, colour: s.color, fill: s.backgroundImage }
  })
  // Maple letters: every wood layer is clipped to the serif glyphs and the text colour itself is transparent;
  // the wood must be there, ending in the solid maple base (`inlay.base`, #E2C79B), or the text would be invisible.
  for (const [locator, weight] of [[title, '700'], [page.getByRole('heading', { level: 3, name: 'Spieler' }), '700'], [hint, '400'], [page.getByText('2–6 Teilnehmer'), '400']] as const) {
    expect(await style(locator)).toEqual({ font: expect.stringContaining('Georgia'), weight, clip: expect.stringMatching(/^(-webkit-)?text(, (-webkit-)?text)*$/), colour: 'rgba(0, 0, 0, 0)',
      fill: expect.stringMatching(/linear-gradient\(rgb\(226, 199, 155\), rgb\(226, 199, 155\)\)$/) })
  }
  // No divider under the title or above the wax-seal action bar.
  expect(await title.evaluate(element => getComputedStyle(element.parentElement!).borderBottomStyle)).toBe('none')
  const bar = page.getByRole('button', { name: 'Spiel speichern' }).locator('xpath=..')
  expect(await bar.evaluate(element => getComputedStyle(element).borderTopStyle)).toBe('none')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
