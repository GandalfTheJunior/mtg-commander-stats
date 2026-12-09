import { expect, test } from '@playwright/test'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'

// Synthetic, non-sensitive fixtures; every API read is intercepted.
const id = (n: number) => `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`

for (const username of ['Demo', 'Catherine']) {
  test(`felt header keeps the wordmark and the account button "${username}" on one row at 390px (#406)`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 640 })
    await page.route('**/api/**', async route => {
      if (await fulfillNoOwnershipTransfer(route)) return
      const path = new URL(route.request().url()).pathname
      if (path === '/api/me') return route.fulfill({ json: { id: id(1), username } })
      return route.fulfill({ json: [] })
    })
    await page.goto('/playgroups')
    const header = page.getByRole('banner')
    const wordmark = header.getByRole('heading', { level: 1, name: 'MTG Commander Stats' })
    const account = header.getByRole('button', { name: username })
    await expect(account).toBeVisible()
    const mark = (await wordmark.boundingBox())!, button = (await account.boundingBox())!
    // Same row: the button starts above the wordmark's lower edge and to its right.
    expect(button.y).toBeLessThan(mark.y + mark.height)
    expect(button.x).toBeGreaterThanOrEqual(mark.x + mark.width)
    // One row of 48px controls plus 16px padding above and below, as on main.
    expect((await header.boundingBox())!.height).toBeLessThanOrEqual(80)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}
