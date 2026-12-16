import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'
import { expectNoMidWordBreaks } from './wordBreaks.ts'
import { listEntries } from './groupList.ts'

// #471: wax seals for the selected create, invite and game-recording entry actions, with synthetic data.
const id = (n: number) => `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`
const longName = 'Donnerstagsrunde der unerschütterlichen Kommandantinnen und Kommandanten'
const groups = [
  { id: id(1), name: longName, role: 'OWNER' },
  { id: id(2), name: 'Friday Commander', role: 'MEMBER' },
]
const group = { ...groups[0], members: [{ userId: id(9), username: 'Demo', role: 'OWNER' }] }

async function mockApi(page: Page) {
  await page.route('**/api/**', async route => {
    if (await fulfillNoOwnershipTransfer(route)) return
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { id: id(9), username: 'Demo' } })
    if (path === '/api/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'demo' } })
    if (path === '/api/groups') return route.fulfill({ json: listEntries(groups) })
    if (path === `/api/groups/${group.id}`) return route.fulfill({ json: group })
    if (path.endsWith('/history')) return route.fulfill({ json: { games: [], nextCursor: null } })
    if (path.endsWith('/statistics')) return route.fulfill({ status: 503, json: {} })
    return route.fulfill({ json: [] })
  })
}

const noHorizontalOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

/** Every seal: a large enough target, the seal graphic and, where captioned, a caption wholly inside the target. */
async function expectSeal(seal: Locator, caption: string | null) {
  await expect(seal).toBeVisible()
  await expect(seal.locator('svg.wax-seal')).toBeVisible()
  const box = (await seal.boundingBox())!
  expect(box.width).toBeGreaterThanOrEqual(44)
  expect(box.height).toBeGreaterThanOrEqual(44)
  if (caption === null) {
    await expect(seal.locator('.wax-caption')).toHaveCount(0)
    return
  }
  const text = seal.locator('.wax-caption')
  await expect(text).toHaveText(caption)
  const captionBox = (await text.boundingBox())!
  expect(captionBox.x).toBeGreaterThanOrEqual(box.x - 0.5)
  expect(captionBox.x + captionBox.width).toBeLessThanOrEqual(box.x + box.width + 0.5)
  expect(captionBox.y + captionBox.height).toBeLessThanOrEqual(box.y + box.height + 0.5)
}

async function capture(page: Page, info: TestInfo, name: string) {
  expect(await noHorizontalOverflow(page)).toBe(true)
  await expectNoMidWordBreaks(page, [longName])
  await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true })
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/${name}.png`, fullPage: true })
}

for (const width of [320, 390, 1280]) {
  test(`entry seals on every route keep their places, captions and targets at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 })
    await mockApi(page)

    // Playgroups: icon-only create seal in the heading and, since #538, an uncaptioned record seal beside every card action.
    await page.goto('/playgroups')
    const section = page.getByRole('region', { name: 'Meine Playgroups', exact: true })
    const create = section.getByRole('button', { name: 'Playgroup erstellen', exact: true })
    await expectSeal(create, null)
    const heading = (await section.getByRole('heading', { name: 'Meine Playgroups' }).boundingBox())!
    const createBox = (await create.boundingBox())!
    expect(heading.x + heading.width).toBeLessThan(createBox.x)
    const cards = section.getByRole('listitem')
    await expect(cards).toHaveCount(2)
    for (const [index, card] of (await cards.all()).entries()) {
      const record = card.getByRole('link', { name: `Spiel erfassen: ${groups[index].name}, ${groups[index].id}` })
      await expectSeal(record, null)
      await expect(record).toHaveAttribute('href', `/playgroups/${groups[index].id}/games/new`)
      const overview = (await card.getByRole('button').boundingBox())!
      const recordBox = (await record.boundingBox())!
      expect(recordBox.x).toBeGreaterThanOrEqual(overview.x + overview.width - 0.5)
    }
    await capture(page, info, `seals-playgroups-${width}`)

    // Decks: icon-only create seal in the heading and the captioned seal of the empty collection.
    await page.goto('/decks')
    await expectSeal(page.getByRole('button', { name: 'Deck erstellen', exact: true }), null)
    await expectSeal(page.getByRole('button', { name: 'Erstes Deck erstellen' }), 'Erstes Deck erstellen')
    await capture(page, info, `seals-decks-empty-${width}`)

    // The compact record seal shares the action row above the full-width name.
    await page.goto(`/playgroups/${group.id}`)
    const record = page.getByRole('link', { name: 'Spiel erfassen', exact: true })
    await expectSeal(record, 'Spiel erfassen')
    await expect(record).toHaveAttribute('href', `/playgroups/${group.id}/games/new`)
    await expect(record.locator('svg.wax-seal')).toHaveCSS('width', '40px')
    const groupHeading = page.getByRole('heading', { name: longName })
    // This word should fit on one line even at the narrowest viewport.
    const firstWordLines = await groupHeading.evaluate(heading => {
      const firstWord = heading.textContent!.split(' ')[0]
      const range = document.createRange()
      range.setStart(heading.firstChild!, 0)
      range.setEnd(heading.firstChild!, firstWord.length)
      return range.getClientRects().length
    })
    expect(firstWordLines).toBe(1)
    const title = (await groupHeading.boundingBox())!
    const seal = (await record.boundingBox())!
    expect(Math.abs(title.x + title.width / 2 - width / 2)).toBeLessThan(1)
    expect(await groupHeading.evaluate(h => getComputedStyle(h).textAlign)).toBe('center')
    expect(seal.x + seal.width).toBeLessThanOrEqual(width)
    expect(seal.y + seal.height).toBeLessThanOrEqual(title.y)
    const graphic = (await record.locator('.wax-seal').boundingBox())!
    const label = (await record.locator('.wax-caption').boundingBox())!
    expect(graphic.x + graphic.width).toBeLessThanOrEqual(label.x)
    const back = (await page.getByRole('link', { name: 'Zurück zu Playgroups' }).boundingBox())!
    expect(back.height).toBeGreaterThanOrEqual(44)
    expect(back.y + back.height).toBeLessThanOrEqual(title.y + 0.5)
    expect(back.x + back.width).toBeLessThanOrEqual(seal.x)
    expect(seal.y).toBeLessThan(back.y + back.height)
    await capture(page, info, `seals-overview-${width}`)

    // Games: the record seal above the empty history.
    // The overview shows the same empty-history text, so wait for the Games panel itself before measuring its seal.
    await page.getByRole('tab', { name: 'Games' }).click()
    await expect(page.getByRole('tab', { name: 'Games', selected: true })).toBeVisible()
    const games = page.getByRole('tabpanel', { name: 'Games' })
    await expect(games.getByText(/Tamiyo hat noch keine Aufzeichnungen/)).toBeVisible()
    await expect(page.getByRole('tabpanel', { name: 'Overview' })).toHaveCount(0)
    await expectSeal(record, 'Spiel erfassen')
    await capture(page, info, `seals-games-empty-${width}`)

    // Members: invitation and quick profile side by side, without overlapping targets.
    await page.getByRole('tab', { name: 'Members' }).click()
    await expect(page.getByRole('tab', { name: 'Members', selected: true })).toBeVisible()
    const invite = page.getByRole('button', { name: 'Spieler einladen', exact: true })
    const profile = page.getByRole('button', { name: 'Schnellprofil erstellen', exact: true })
    await expectSeal(invite, 'Spieler einladen')
    await expectSeal(profile, 'Schnellprofil erstellen')
    const inviteBox = (await invite.boundingBox())!
    const profileBox = (await profile.boundingBox())!
    expect(inviteBox.x + inviteBox.width).toBeLessThanOrEqual(profileBox.x)
    await capture(page, info, `seals-members-${width}`)
  })
}

test('the seals keep still under reduced motion (#471)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockApi(page)
  await page.goto('/playgroups')
  const create = page.getByRole('button', { name: 'Playgroup erstellen', exact: true })
  await expect(create).toBeVisible()
  const motion = (seal: Locator) => seal.locator('svg.wax-seal').evaluate(svg => {
    const style = getComputedStyle(svg)
    return { transition: style.transitionDuration, animation: style.animationName }
  })
  expect(await motion(create)).toEqual({ transition: '0s', animation: 'none' })
  expect(await motion(page.getByRole('link', { name: /^Spiel erfassen: Friday Commander/ }))).toEqual({ transition: '0s', animation: 'none' })
})

test('forced colours keep the seal, its caption and the keyboard focus visible (#471)', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'chromium', 'forced-colors emulation is Chromium-only')
  await page.emulateMedia({ forcedColors: 'active' })
  await mockApi(page)
  await page.goto(`/playgroups/${group.id}/members`)
  const invite = page.getByRole('button', { name: 'Spieler einladen', exact: true })
  await expect(invite).toBeVisible()
  expect(await invite.locator('svg.wax-seal').evaluate(svg => getComputedStyle(svg).forcedColorAdjust)).toBe('none')
  const caption = invite.locator('.wax-caption')
  await expect(caption).toBeVisible()
  // A system text colour: not transparent and not the parchment ink of the normal mode.
  expect(await caption.evaluate(element => getComputedStyle(element).color)).not.toBe('rgba(0, 0, 0, 0)')
  await page.keyboard.press('Tab')
  await invite.focus()
  await expect(invite).toBeFocused()
  const outline = await invite.evaluate(element => { const style = getComputedStyle(element); return { style: style.outlineStyle, width: style.outlineWidth } })
  expect(outline).toEqual({ style: 'solid', width: '3px' })
  await page.screenshot({ path: info.outputPath('seals-members-forced-colors.png'), fullPage: true })
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/seals-members-forced-colors.png`, fullPage: true })
})

test('the shared seal opens the group recorder by keyboard from a statistics report', async ({ page }) => {
  await mockApi(page)
  const base = `/playgroups/${group.id}`
  await page.goto(`${base}/statistics/reports/players`)
  await expect(page.getByRole('heading', { name: longName })).toBeFocused()
  await page.keyboard.press('Tab')
  const record = page.getByRole('link', { name: 'Spiel erfassen', exact: true })
  await expect(record).toBeFocused()
  await expect(record).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(`${base}/games/new`)
  await expect(page.getByRole('form', { name: 'Spiel erfassen' })).toBeVisible()
})
