import { expect, test } from '@playwright/test'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'

// TEMPORARY diagnostic for the WebKit burn-in on #410; remove before merge.
// Loads the game editor with and without the maple inlay and logs how long the
// first editor render takes and the longest gap between animation frames.
const id = (n: number) => `eeeeeeee-eeee-4eee-8eee-${String(n).padStart(12, '0')}`
const group = { id: id(10), name: 'Die Gefährten', role: 'OWNER', members: [{ userId: id(1), username: 'Demo', role: 'OWNER', quickProfile: false }] }
const plain = 'main h2, main h3, main p { filter: none !important; background: none !important; -webkit-background-clip: border-box !important; background-clip: border-box !important; color: #E2C79B !important }'

for (const variant of ['inlay', 'plain']) {
  test(`diagnostic: editor first render with ${variant} text`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript(css => {
      const w = window as unknown as { gap: number }
      w.gap = 0
      let last = performance.now()
      const tick = (t: number) => { w.gap = Math.max(w.gap, t - last); last = t; requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
      if (css) addEventListener('DOMContentLoaded', () => { const style = document.createElement('style'); style.textContent = css; document.head.append(style) })
    }, variant === 'plain' ? plain : '')
    let groupAt = 0
    await page.route('**/api/**', async route => {
      if (await fulfillNoOwnershipTransfer(route)) return
      const path = new URL(route.request().url()).pathname
      if (path === '/api/me') return route.fulfill({ json: { id: id(1), username: 'Demo' } })
      if (path === `/api/groups/${group.id}`) { groupAt = Date.now(); return route.fulfill({ json: group }) }
      return route.fulfill({ json: [] })
    })
    const start = Date.now()
    await page.goto(`/playgroups/${group.id}/games/new`)
    await expect(page.locator('#game-reorder-hint')).toBeVisible({ timeout: 30_000 })
    const ready = Date.now()
    await page.waitForTimeout(300)
    const gap = Math.round(await page.evaluate(() => (window as unknown as { gap: number }).gap))
    const line = `DIAG ${variant} repeat=${info.repeatEachIndex} total=${ready - start}ms afterGroup=${ready - groupAt}ms longestFrameGap=${gap}ms`
    console.log(line)
    info.annotations.push({ type: 'diagnostic', description: line })
  })
}
