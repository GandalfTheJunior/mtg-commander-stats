import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { expectNoMidWordBreaks } from './wordBreaks.ts'
import { transitionsFinished } from './animations.ts'

// #198 Members directory with synthetic, non-sensitive API responses.
const id = (value: number) => `bbbbbbbb-bbbb-4bbb-8bbb-${String(value).padStart(12, '0')}`
const groupId = id(100)
const base = `/api/groups/${groupId}`
type Member = { userId: string; username: string; role: 'OWNER' | 'ADMIN' | 'MEMBER'; quickProfile?: boolean }
const owner: Member = { userId: id(1), username: 'Gandalf', role: 'OWNER' }
const admin: Member = { userId: id(2), username: 'Saruman', role: 'ADMIN' }
const roster: Member[] = [owner, admin,
  { userId: id(3), username: 'Aragorn', role: 'MEMBER' },
  { userId: id(4), username: 'Bilbo', role: 'MEMBER' },
  { userId: id(5), username: 'Flinker Waschbär', role: 'MEMBER', quickProfile: true },
  { userId: id(6), username: 'Frodo', role: 'MEMBER' }]
const longRoster: Member[] = [owner, admin, ...Array.from({ length: 22 }, (_, i): Member =>
  ({ userId: id(10 + i), username: `Spieler mit einem recht langen Anzeigenamen ${String(i + 1).padStart(2, '0')}`, role: 'MEMBER' }))]
const transfer = { id: id(70), groupId, requesterId: owner.userId, requesterUsername: owner.username, targetUserId: admin.userId,
  targetUsername: admin.username, state: 'PENDING', createdAt: '2026-11-01T10:00:00Z', resolvedAt: null }

async function mockApi(page: Page, viewer: Member, members: Member[], pending: typeof transfer | null = null) {
  const role = viewer.role
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/me') await route.fulfill({ json: { id: viewer.userId, username: viewer.username } })
    else if (path === '/api/csrf') await route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'demo' } })
    else if (path === base) await route.fulfill({ json: { id: groupId, name: 'Commander-Runde', role, members } })
    else if (path === `${base}/ownership-transfer`) await route.fulfill(pending ? { json: pending } : { status: 404, json: {} })
    else if (path === `${base}/ownership-transfer/notices`) await route.fulfill({ json: [] })
    else if (path === `${base}/quick-profiles` && request.method() === 'POST')
      await route.fulfill({ status: 201, json: { userId: id(9), username: 'Hairy Zombie', role: 'MEMBER', quickProfile: true } })
    else await route.fulfill({ json: [] })
  })
}
async function shot(page: Page, info: TestInfo, name: string) {
  // Overlays are captured in the viewport after their transitions, so the fixed bottom bar stays in place.
  await transitionsFinished(page)
  const fullPage = await page.getByRole('dialog').or(page.getByRole('menu')).count() === 0
  await expectNoMidWordBreaks(page) // #449: dialogs, menus, tabs and filters keep their words whole.
  await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage })
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/${name}.png`, fullPage })
}
const noHorizontalOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

for (const width of [320, 375, 390, 1280]) {
  test(`Members directory layout, menus and dialogs at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 })
    await mockApi(page, owner, roster)
    await page.goto(`/playgroups/${groupId}/members`)
    const list = page.getByRole('list', { name: 'Aktive Mitglieder' })
    await expect(list.getByRole('listitem')).toHaveCount(6)
    const invite = (await page.getByRole('button', { name: /Spieler einladen/ }).boundingBox())!
    const create = (await page.getByRole('button', { name: /Schnellprofil erstellen/ }).boundingBox())!
    expect(Math.abs(invite.y - create.y)).toBeLessThan(1)
    // #471: both actions are equally sized wax seals side by side (formerly a wider primary button).
    const seals = await page.locator('button .wax-seal').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().width))
    expect(seals).toHaveLength(2)
    expect(seals[0]).toBe(seals[1])
    expect(invite.x + invite.width).toBeLessThanOrEqual(create.x)
    expect(create.height).toBeGreaterThanOrEqual(44)
    await expect(page.getByRole('searchbox')).toHaveCount(0)
    const trigger = page.getByRole('button', { name: 'Aktionen für Saruman' })
    const box = (await trigger.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(await noHorizontalOverflow(page)).toBe(true)
    // #429: separate parchment cards, inset in the scroll area so edges, shadows and focus outlines are not clipped.
    const listBox = (await list.boundingBox())!
    const [first, second] = [(await list.getByRole('listitem').nth(0).boundingBox())!, (await list.getByRole('listitem').nth(1).boundingBox())!]
    expect(second.y - (first.y + first.height)).toBeGreaterThanOrEqual(8)
    expect(first.x - listBox.x).toBeGreaterThanOrEqual(8)
    expect(listBox.x + listBox.width - (first.x + first.width)).toBeGreaterThanOrEqual(8)
    expect(first.y - listBox.y).toBeGreaterThanOrEqual(8)
    await shot(page, info, `members-01-directory-${width}`)

    await trigger.click()
    await expect(page.getByRole('menuitem')).toHaveText(['Zum Mitglied zurückstufen', 'Eigentümerschaft übertragen'])
    await expect(page).toHaveURL(new RegExp(`/playgroups/${groupId}/members$`))
    await shot(page, info, `members-02a-admin-menu-${width}`)
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    await page.getByRole('button', { name: 'Aktionen für Flinker Waschbär' }).click()
    // #247 appends the OWNER/ADMIN claim invitation entry.
    await expect(page.getByRole('menuitem')).toHaveText(['Schnellprofil umbenennen', 'Deck erstellen', 'Schnellprofil löschen', 'Zur Profilübernahme einladen'])
    await shot(page, info, `members-02c-quick-profile-menu-${width}`)
    await page.getByRole('menuitem', { name: 'Schnellprofil löschen' }).click()
    await expect(page.getByRole('dialog', { name: 'Schnellprofil löschen?' })).toBeVisible()
    expect(await noHorizontalOverflow(page)).toBe(true)
    await shot(page, info, `members-03c-delete-dialog-${width}`)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Aktionen für Frodo' }).click()
    await page.getByRole('menuitem', { name: 'Zum Admin ernennen' }).click()
    await expect(page.getByRole('dialog', { name: 'Zum Admin ernennen?' })).toBeVisible()
    await shot(page, info, `members-03a-promote-dialog-${width}`)
    await page.getByRole('button', { name: 'Abbrechen' }).click()

    await page.getByRole('button', { name: /Schnellprofil erstellen/ }).click()
    await expect(page.getByRole('dialog', { name: 'Schnellprofil erstellt' })).toContainText('„Hairy Zombie“')
    await shot(page, info, `members-04a-created-${width}`)
    await page.getByRole('button', { name: 'Namen ändern' }).click()
    const field = page.getByRole('textbox', { name: 'Profilname' })
    await expect(field).toHaveAttribute('placeholder', 'Hairy Zombie')
    await shot(page, info, `members-04b-rename-before-focus-${width}`)
    await field.focus()
    await expect(page.getByRole('button', { name: 'Speichern' })).toBeDisabled()
    await shot(page, info, `members-04c-rename-focused-${width}`)
    await page.getByRole('button', { name: 'Abbrechen' }).click()

    await page.getByRole('button', { name: 'Nur Schnellprofile' }).click()
    await expect(page.getByRole('list', { name: 'Aktive Mitglieder' }).getByRole('listitem')).toHaveCount(1)
  })
}

test('long rosters reveal a sticky search and Back restores filter, search and scroll', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page, owner, longRoster)
  await page.goto(`/playgroups/${groupId}/members`)
  const search = page.getByRole('searchbox', { name: 'Mitglieder suchen' })
  await expect(search).toBeVisible()
  const list = page.getByRole('list', { name: 'Aktive Mitglieder' })
  // #437: the search lies on its own parchment strip, separate from the members sheet.
  const strip = page.locator('[data-parchment-sheet]').filter({ has: search })
  await expect(strip.getByRole('group', { name: 'Mitglieder filtern' })).toHaveCount(0)
  const sheet = page.locator('[data-parchment-sheet]').filter({ has: page.getByRole('heading', { name: 'Mitglieder', exact: true }) })
  await expect(sheet.getByRole('group', { name: 'Mitglieder filtern' })).toBeVisible()
  await expect(sheet.getByRole('searchbox')).toHaveCount(0)
  // The strip keeps the search's sticky positioning; the roster itself scrolls inside its own box.
  await expect(strip.locator('..')).toHaveCSS('position', 'sticky')
  await expect(strip.locator('..')).toHaveCSS('top', '0px')
  // The search field keeps its ink outline; the filters read as labels and carry the ink indicator (#466, member-filters.pw.ts).
  await expect(search.locator('xpath=..').locator('fieldset')).toHaveCSS('border-top-color', 'rgb(78, 56, 34)')
  await expect(page.locator('[data-ink-indicator="member-filters"] [data-ink-underline]')).toHaveAttribute('data-phase', 'drawn')
  // Long names wrap to at most two lines.
  const nameHeight = await list.getByRole('listitem').nth(3).locator('span').first().evaluate(element => element.getBoundingClientRect().height)
  const lineHeight = await list.getByRole('listitem').nth(3).locator('span').first().evaluate(element => parseFloat(getComputedStyle(element).lineHeight))
  expect(nameHeight).toBeLessThanOrEqual(lineHeight * 2 + 1)
  expect(await noHorizontalOverflow(page)).toBe(true)
  await page.getByRole('button', { name: 'Nur registrierte Nutzer' }).click()
  await search.fill('Anzeigenamen')
  await list.evaluate(element => { element.scrollTop = 400 })
  const scrolled = await list.evaluate(element => element.scrollTop)
  expect(scrolled).toBeGreaterThan(0)
  await shot(page, info, 'members-long-roster-search-390')
  const target = list.getByRole('listitem').nth(12)
  const memberId = await target.getAttribute('data-member')
  // Clicking scrolls the row into view first; the offset at activation is what Back must restore.
  await target.scrollIntoViewIfNeeded()
  const atClick = await list.evaluate(element => element.scrollTop)
  expect(atClick).toBeGreaterThan(0)
  await target.getByRole('button').first().click()
  await expect(page).toHaveURL(new RegExp(`/members/${memberId}/decks$`))
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Nur registrierte Nutzer' })).toHaveAttribute('aria-pressed', 'true')
  await expect(search).toHaveValue('Anzeigenamen')
  await expect.poll(async () => Math.abs(await list.evaluate(element => element.scrollTop) - atClick)).toBeLessThanOrEqual(1)
  await search.fill('Darth Vader')
  await expect(page.getByText('Keine Mitglieder gefunden')).toBeVisible()
  await shot(page, info, 'members-07a-no-results-390')
})

// #429: the search appears exactly when the unfiltered cards (with their gaps and the list's padding) overflow.
for (const count of [6, 7]) test(`search visibility matches list overflow with ${count} short-name members at 390×950`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 950 })
  await mockApi(page, owner, [...roster, { userId: id(7), username: 'Gimli', role: 'MEMBER' } as Member].slice(0, count))
  await page.goto(`/playgroups/${groupId}/members`)
  const list = page.getByRole('list', { name: 'Aktive Mitglieder' })
  await expect(list.getByRole('listitem')).toHaveCount(count)
  const overflowing = await list.evaluate(element => element.scrollHeight > element.clientHeight)
  await expect(page.getByRole('searchbox', { name: 'Mitglieder suchen' })).toHaveCount(overflowing ? 1 : 0)
  if (count === 7) expect(overflowing).toBe(true)
})

test('the whole member card opens the decks, including its padding and chevron', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 })
  await mockApi(page, owner, roster)
  await page.goto(`/playgroups/${groupId}/members`)
  const card = page.getByRole('list', { name: 'Aktive Mitglieder' }).getByRole('listitem').nth(1)
  const box = (await card.boundingBox())!
  const decks = new RegExp(`/members/${admin.userId}/decks$`)
  // Just inside the top edge, outside the row button's own text box.
  await page.mouse.click(box.x + box.width / 2, box.y + 4)
  await expect(page).toHaveURL(decks)
  await page.goBack()
  await expect(card).toBeVisible()
  // The chevron at the right end.
  await page.mouse.click(box.x + box.width - 16, box.y + box.height / 2)
  await expect(page).toHaveURL(decks)
  await page.goBack()
  // The actions button still opens its menu instead of the decks.
  await card.getByRole('button', { name: 'Aktionen für Saruman' }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/playgroups/${groupId}/members$`))
})

for (const width of [320, 390]) test(`ownership transfer: OWNER pending status and recipient banner below the group header sheet at ${width}px`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 900 })
  await mockApi(page, owner, roster.slice(0, 3), transfer)
  await page.goto(`/playgroups/${groupId}/members`)
  await expect(page.getByText('Angebot an Saruman · Antwort ausstehend')).toBeVisible()
  await shot(page, info, `members-05b-owner-pending-${width}`)

  await page.unrouteAll()
  await mockApi(page, admin, roster.slice(0, 3), transfer)
  await page.goto(`/playgroups/${groupId}/members`)
  const banner = page.getByRole('region', { name: 'Eigentümerübertragung' })
  await expect(banner).toBeVisible()
  // #437: the banner renders directly below the parchment sheet holding the name and the tabs.
  const header = page.locator('[data-parchment-sheet]').filter({ has: page.getByRole('tablist') })
  const headerBox = (await header.boundingBox())!
  expect((await banner.boundingBox())!.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height)
  const decline = (await banner.getByRole('button', { name: 'Ablehnen' }).boundingBox())!
  const accept = (await banner.getByRole('button', { name: 'Annehmen' }).boundingBox())!
  expect(Math.abs(decline.width - accept.width)).toBeLessThan(1)
  expect(await noHorizontalOverflow(page)).toBe(true)
  await shot(page, info, `members-06a-recipient-banner-${width}`)
  await banner.getByRole('button', { name: 'Was bedeutet das?' }).click()
  await shot(page, info, `members-06b-info-${width}`)
  await page.getByRole('button', { name: 'Verstanden' }).click()
  await banner.getByRole('button', { name: 'Annehmen' }).click()
  await expect(page.getByRole('dialog', { name: 'Eigentümerschaft übernehmen?' })).toBeVisible()
  await shot(page, info, `members-06c-accept-confirm-${width}`)
  await page.getByRole('button', { name: 'Abbrechen' }).click()
  await page.getByRole('tab', { name: 'Statistics' }).click()
  await expect(banner).toBeVisible()
  await page.getByRole('tab', { name: 'Members' }).click()
  await page.getByRole('button', { name: 'Nur Schnellprofile' }).click()
  await expect(page.getByText('Keine Schnellprofile vorhanden')).toBeVisible()
  await shot(page, info, `members-07b-no-quick-profiles-${width}`)
  await page.getByRole('button', { name: 'Playgroup verlassen' }).click()
  await expect(page.getByRole('dialog', { name: 'Playgroup verlassen?' })).toBeVisible()
  await shot(page, info, `members-07c-leave-${width}`)
})

// #468: the actions unroll on a parchment scroll; the roll travels from the bottom edge to its resting place on top.
const menuPaper = (page: Page) => page.locator('.MuiMenu-paper')
async function scrollState(page: Page, at?: number) {
  return menuPaper(page).evaluate((paper, time) => {
    const roll = paper.querySelector<HTMLElement>('[data-parchment-roll]')!
    // #543: the sheet carries the roll; its paint and list move against it.
    const animations = paper.getAnimations({ subtree: true }).filter(animation => {
      const target = (animation.effect as KeyframeEffect).target!
      return target === paper || target.parentElement === paper
    })
    if (time !== undefined) for (const animation of animations) { animation.pause(); animation.currentTime = time }
    const sheet = paper.getBoundingClientRect(), barrel = roll.getBoundingClientRect(), item = paper.querySelector('[role="menuitem"]')!.getBoundingClientRect()
    const shift = new DOMMatrixReadOnly(getComputedStyle(paper).transform).m42
    const round = (value: number) => Math.round(value * 100) / 100
    return { count: animations.length, rollTop: round(barrel.top - roll.parentElement!.getBoundingClientRect().top + shift), rollHeight: barrel.height, rollWidth: barrel.width, width: sheet.width,
      itemTop: round(item.top - (sheet.top - shift)),
      height: sheet.height, clip: getComputedStyle(paper).clipPath, transform: getComputedStyle(paper).transform, itemHeight: item.height, itemWidth: item.width }
  }, at)
}
/** Finishes the unroll and waits until the sheet rests (#543: it holds its last frame until the unroll has ended). */
async function finishScroll(page: Page) {
  await menuPaper(page).evaluate(paper => paper.getAnimations({ subtree: true }).forEach(animation => animation.finish()))
  await expect(menuPaper(page)).not.toHaveAttribute('data-unrolling')
}

for (const width of [320, 1280]) {
  test(`the actions menu unrolls from the bottom to the top at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 })
    await mockApi(page, owner, roster)
    await page.goto(`/playgroups/${groupId}/members`)
    const trigger = page.getByRole('button', { name: 'Aktionen für Flinker Waschbär' })
    await trigger.click()
    const menu = page.getByRole('menu', { name: 'Aktionen für Flinker Waschbär' })
    // Usable from the start: the first option has focus before the sheet has unrolled.
    await expect(menu.getByRole('menuitem').first()).toBeFocused()
    const start = await scrollState(page, 0)
    expect(start.count).toBe(4)
    expect(start.rollTop).toBeGreaterThan(start.height - 20)
    expect(start.clip).toContain('inset(')
    const middle = await scrollState(page, 225)
    expect(middle.rollTop).toBeGreaterThan(-7)
    expect(middle.rollTop).toBeLessThan(start.rollTop)
    await page.screenshot({ path: info.outputPath(`members-05a-menu-unroll-middle-${width}.png`) })
    if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/members-05a-menu-unroll-middle-${width}.png` })
    // #543: the list stays where it rests while the sheet carries the roll past it.
    expect(middle.itemTop).toBeCloseTo(start.itemTop, 1)
    await finishScroll(page)
    await expect.poll(() => scrollState(page)).toMatchObject({ count: 0, rollTop: -7, rollHeight: 18, clip: 'none', transform: 'none' })
    const rest = await scrollState(page)
    expect(rest.itemTop).toBeCloseTo(start.itemTop, 1)
    // 3px beyond the sheet's padding box on either side, like the dialog roll's caps.
    expect(rest.rollWidth).toBeCloseTo(rest.width - 2 + 6, 0)
    // The sheet only moves and clips; the options keep their size throughout (no scaling or stretching).
    expect(start.transform).toBe('matrix(1, 0, 0, 1, 0, 0)')
    expect(start).toMatchObject({ itemHeight: rest.itemHeight, itemWidth: rest.itemWidth, height: rest.height })
    await shot(page, info, `members-05b-menu-rest-${width}`)
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
  })
}

test('closing during the unroll and quickly reopening on another member shows a fresh, usable menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page, owner, roster)
  await page.goto(`/playgroups/${groupId}/members`)
  await page.getByRole('button', { name: 'Aktionen für Saruman' }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape')
  const frodo = page.getByRole('button', { name: 'Aktionen für Frodo' })
  await frodo.click()
  await expect(page.getByRole('menu')).toHaveCount(1)
  await expect(page.getByRole('menu', { name: 'Aktionen für Frodo' }).getByRole('menuitem')).toHaveText(['Zum Admin ernennen', 'Aus Gruppe entfernen'])
  expect((await scrollState(page)).count).toBe(4)
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: 'Aus Gruppe entfernen' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(frodo).toBeFocused()
  await expect(page).toHaveURL(new RegExp(`/playgroups/${groupId}/members$`))
})

for (const viewport of [{ width: 320, height: 360 }, { width: 1280, height: 400 }]) {
  test(`the actions menu stays reachable near viewport edges at ${viewport.width}×${viewport.height}`, async ({ page }, info) => {
    await page.setViewportSize(viewport)
    await mockApi(page, owner, [...longRoster.slice(0, 6), { userId: id(90), username: 'Schnellprofil mit einem außergewöhnlich langen Namen', role: 'MEMBER', quickProfile: true }])
    await page.goto(`/playgroups/${groupId}/members`)
    const trigger = page.getByRole('button', { name: /^Aktionen für Schnellprofil mit/ })
    await trigger.scrollIntoViewIfNeeded()
    await trigger.click()
    const menu = page.getByRole('menu')
    await expect(menu.getByRole('menuitem')).toHaveCount(4)
    await finishScroll(page)
    const sheet = (await menuPaper(page).boundingBox())!
    expect(sheet.x).toBeGreaterThanOrEqual(0)
    expect(sheet.x + sheet.width).toBeLessThanOrEqual(viewport.width)
    expect(sheet.y).toBeGreaterThanOrEqual(0)
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(viewport.height)
    expect(await noHorizontalOverflow(page)).toBe(true)
    // A short viewport makes the options scroll inside the sheet; the last one is reached by keyboard.
    if (viewport.height < 400) expect(await menu.evaluate(list => list.scrollHeight > list.clientHeight)).toBe(true)
    await page.keyboard.press('End')
    const last = menu.getByRole('menuitem', { name: 'Zur Profilübernahme einladen' })
    await expect(last).toBeFocused()
    // Fully shown, up to subpixel rounding (WebKit reports a ratio of 0.9996 for a fully scrolled-in option).
    await expect(last).toBeInViewport({ ratio: 0.99 })
    const item = (await last.boundingBox())!
    expect(item.y + item.height).toBeLessThanOrEqual(sheet.y + sheet.height + 0.5)
    await shot(page, info, `members-05c-menu-edge-${viewport.width}x${viewport.height}`)
  })
}

test('under reduced motion the actions menu opens at rest; forced colours keep a plain bordered menu', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockApi(page, owner, roster)
  await page.goto(`/playgroups/${groupId}/members`)
  await page.getByRole('button', { name: 'Aktionen für Frodo' }).click()
  expect(await scrollState(page)).toMatchObject({ count: 0, rollTop: -7, clip: 'none' })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' })
  await page.getByRole('button', { name: 'Aktionen für Frodo' }).click()
  const forced = await menuPaper(page).evaluate(paper => ({ roll: getComputedStyle(paper.querySelector('[data-parchment-roll]')!).display,
    grain: getComputedStyle(paper, '::before').display, border: getComputedStyle(paper).borderTopWidth }))
  expect(forced).toEqual({ roll: 'none', grain: 'none', border: '1px' })
  await expect(page.getByRole('menuitem', { name: 'Zum Admin ernennen' })).toBeFocused()
  await shot(page, info, 'members-05d-menu-forced-colors-390')
})
