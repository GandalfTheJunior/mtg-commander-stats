import { expect, test, type Page } from '@playwright/test'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'

// #492: headings, dialog sheets and other non-interactive targets that scripts focus for
// assistive technology never show a focus frame; interactive controls keep their keyboard outline.
const id = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, '0')}`
const group = { id: id(1), name: 'Friday Night Commander', role: 'ADMIN',
  members: [{ userId: id(2), username: 'Gandalf', role: 'OWNER' }, { userId: id(3), username: 'Saruman', role: 'ADMIN' }] }

async function open(page: Page, path = '') {
  await page.route('https://cards.scryfall.io/**', route => route.abort())
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()).pathname
    if (url === '/api/me') return route.fulfill({ json: { id: id(3), username: 'Saruman' } })
    if (url === '/api/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'demo' } })
    if (url === `/api/groups/${group.id}`) return route.fulfill({ json: group })
    if (await fulfillNoOwnershipTransfer(route)) return
    if (url.endsWith('/history')) return route.fulfill({ json: { games: [], nextCursor: null } })
    return route.fulfill({ json: [] })
  })
  await page.goto(`/playgroups/${group.id}${path}`)
}

const heading = (page: Page) => page.getByRole('heading', { name: group.name, level: 2 })

test('the playgroup name is focused on load without a frame, while keyboard focus on its controls stays visible', async ({ page }) => {
  await open(page)
  await expect(heading(page)).toBeFocused()
  await expect(heading(page)).toHaveCSS('outline-style', 'none')
  // Keyboard navigation from the heading reaches controls that still draw their outline.
  await page.keyboard.press('Shift+Tab')
  const back = page.getByRole('link', { name: 'Zurück zu Playgroups' })
  await expect(back).toBeFocused()
  await expect(back).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('Tab')
  await expect(heading(page)).not.toBeFocused() // The heading stays out of the tab order.
  const record = page.getByRole('link', { name: 'Spiel erfassen' })
  await expect(record).toBeFocused()
  await expect(record).toHaveCSS('outline-style', 'solid')
})

test('a dialog sheet focused on opening shows no frame', async ({ page }) => {
  await open(page, '/members')
  await expect(heading(page)).toHaveCSS('outline-style', 'none')
  await page.getByRole('button', { name: 'Playgroup verlassen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Playgroup verlassen?' })
  await expect(dialog).toBeFocused()
  await expect(dialog).toHaveCSS('outline-style', 'none')
})
