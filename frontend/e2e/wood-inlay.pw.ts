import { expect, test } from '@playwright/test'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'

// Synthetic, non-sensitive fixtures; every API read is intercepted.
const id = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, '0')}`
const group = { id: id(10), name: 'Die Gefährten', role: 'OWNER', members: [{ userId: id(1), username: 'Demo', role: 'OWNER', quickProfile: false }] }

for (const width of [320, 390, 1280]) {
  test(`editor headings and hints share parchment sheets with readable ink at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.route('**/api/**', async route => {
      if (await fulfillNoOwnershipTransfer(route)) return
      const path = new URL(route.request().url()).pathname
      if (path === '/api/me') return route.fulfill({ json: { id: id(1), username: 'Demo' } })
      if (path === `/api/groups/${group.id}`) return route.fulfill({ json: group })
      return route.fulfill({ json: [] })
    })
    await page.goto(`/playgroups/${group.id}/games/new`)
    const title = page.getByRole('heading', { level: 2, name: `Spiel erfassen: ${group.name}`, exact: true })
    const hint = page.locator('#game-reorder-hint')
    // The first render of the editor in a freshly started WebKit took up to about five seconds
    // in CI with or without the inlay (#410 burn-in: 3.2s cold vs 0.3s warm after the group
    // response); this test can be the first in that browser, so allow for the cold start.
    await expect(hint).toBeVisible({ timeout: 15_000 })
    // The page purpose is announced, not shown: the visible heading text is only the group name.
    const prefix = title.getByText('Spiel erfassen:')
    await expect(prefix).toHaveCSS('position', 'absolute')
    expect((await prefix.boundingBox())!.width).toBeLessThanOrEqual(1)
    expect(await title.evaluate(element => [...element.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim())).toBe(group.name)
    const header = page.locator('[data-parchment-sheet]').filter({ has: title })
    await expect(title).toHaveCSS('text-align', 'center')
    const headingBox = (await title.boundingBox())!
    const sheetBox = (await header.boundingBox())!
    expect(Math.abs(headingBox.x + headingBox.width / 2 - sheetBox.x - sheetBox.width / 2)).toBeLessThan(1)
    await expect(header.getByLabel('Spieldatum', { exact: true })).toBeVisible()
    await expect(header.getByRole('button', { name: 'Unentschieden', exact: true })).toBeVisible()
    await expect(header.getByRole('link', { name: 'Zur Spielehistorie' })).toHaveAttribute('href', `/playgroups/${group.id}/games`)
    for (const locator of [title, page.getByRole('heading', { level: 3, name: 'Spieler' }), hint, page.getByText('2–6 Teilnehmer')]) {
      expect(await locator.evaluate(element => Boolean(element.closest('[data-parchment-sheet]')))).toBe(true)
      expect(await locator.evaluate(element => getComputedStyle(element).color)).not.toBe('rgba(0, 0, 0, 0)')
      expect(await locator.evaluate(element => getComputedStyle(element).backgroundClip)).not.toBe('text')
    }
    // #469: the entry focuses the player section; its focus outline is in dark ink on the sheet.
    const players = page.getByRole('heading', { level: 3, name: 'Spieler' })
    await expect(players).toBeFocused()
    await expect(players).toHaveCSS('outline-color', 'rgb(88, 44, 28)')
    // No divider under the title or above the wax-seal action bar.
    expect(await title.evaluate(element => getComputedStyle(element.parentElement!).borderBottomStyle)).toBe('none')
    const bar = page.getByRole('button', { name: 'Spiel speichern' }).locator('xpath=..')
    expect(await bar.evaluate(element => getComputedStyle(element).borderTopStyle)).toBe('none')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}
