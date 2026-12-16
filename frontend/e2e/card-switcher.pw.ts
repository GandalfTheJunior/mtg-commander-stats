import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

// #525: the full card view switches between a deck's Commanders and Companion. Synthetic game details data; the card
// images are plain SVG stand-ins.
const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`
const image = (name: string) => `https://cards.scryfall.io/normal/${encodeURIComponent(name)}.svg`
const card = (name: string, n: number, position = 1) => ({ name, position, oracleId: id(400 + n), selectionRef: { scryfallCardId: id(300 + n) },
  scryfallCardId: id(300 + n), canBeSoleCommander: true, requiresChosenColor: false, chosenColor: null, colorIdentity: [], effectiveColorIdentity: [],
  artworkFaceIndex: null, artCropUrl: `https://cards.scryfall.io/art_crop/${n}.svg`, illustrationId: null, artist: null, scryfallUri: null,
  pairing: { roles: [], partnerWith: [], variants: [] },
  // Long rules text makes the phone dialog scroll below the card image.
  cardFaces: [{ faceIndex: null, name, typeLine: `Legendary Creature — Test ${n}`,
    oracleText: Array.from({ length: 12 }, (_, line) => `${name} rules, ability ${line + 1}.`).join('\n'), imageUrl: image(name) }] })
const LONG = 'Sakashima of a Thousand Faces, an Unusually Long Synthetic Commander Name'
const decks = {
  partners: { commanders: [card('Tymna the Weaver', 1), card('Kraum, Ludevic’s Opus', 2, 2)], companion: card('Jegantha, the Wellspring', 3) },
  long: { commanders: [card(LONG, 4), card('Krark, the Thumbless', 5, 2)], companion: card('Lutri, the Spellchaser', 6) },
  single: { commanders: [card('Atraxa, Praetors’ Voice', 7)], companion: null },
}

async function details(page: Page) {
  const group = { id: id(10), name: 'Friday Night Commander', role: 'MEMBER', members: [1, 2, 3].map(n => ({ userId: id(n), username: `Player ${n}`, role: 'MEMBER' })) }
  const game = { id: id(20), groupId: group.id, creatorId: id(2), recordedAt: '2026-11-01T08:14:00Z', playedOn: '2026-10-31', result: 'WIN',
    winnerUserId: id(1), alternateWinCon: false,
    participants: Object.values(decks).map((deck, i) => ({ userId: id(i + 1), username: `Player ${i + 1}`, startPosition: i + 1, placement: i + 1,
      stillInGame: i === 0, deckId: id(100 + i), deck: { id: id(100 + i), name: `Deck ${i + 1}`, colorIdentity: [], archived: false, manaBoxUrl: null, ...deck } })),
  }
  await page.route('**/api/**', route => {
    const pathname = new URL(route.request().url()).pathname
    const json = pathname === '/api/me' ? { id: id(1), username: 'Demo viewer' }
      : pathname === `/api/groups/${group.id}` ? group : pathname.endsWith(`/games/${game.id}`) ? game : []
    return route.fulfill({ json })
  })
  await page.route('https://cards.scryfall.io/**', route => {
    const art = route.request().url().includes('/art_crop/')
    const hue = Number(new URL(route.request().url()).pathname.replace(/\D/g, '').slice(-1) || 0) * 40
    return route.fulfill({ contentType: 'image/svg+xml', body: art
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="626" height="457"><rect width="626" height="457" fill="hsl(${hue} 45% 55%)"/></svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#ddd"/><rect x="24" y="24" width="440" height="320" fill="hsl(${hue} 45% 55%)"/></svg>` })
  })
  await page.goto(`/playgroups/${group.id}/games/${game.id}`)
  await expect(page.getByRole('heading', { name: 'Spieldetails' })).toBeVisible()
}

async function capture(page: Page, info: TestInfo, label: string) {
  // Only the sheet's own motion: the stone wall's firelight runs endlessly.
  await page.evaluate(() => Promise.all([...document.querySelectorAll('[data-parchment-dialog] .MuiDialog-paper, [data-parchment-dialog] .MuiDialog-paper > *, [data-parchment-roll]')]
    .flatMap(element => element.getAnimations()).map(animation => animation.finished.catch(() => undefined))))
  const directory = process.env.MTG_SCREENSHOTS ?? info.outputPath('screenshots')
  await mkdir(directory, { recursive: true })
  await page.screenshot({ path: path.join(directory, `${info.project.name}-${label}.png`) })
}

const frame = (page: Page, first: string) => page.getByRole('list', { name: 'Teilnehmende und Decks' })
  .getByRole('button', { name: new RegExp(`^Karten? anzeigen: ${first.replace(/[()]/g, '\\$&')}`) })
/** Waits until the sheet has unrolled and its content accepts input (#509). The dialog's name follows the selected card. */
async function opened(page: Page, name: string) {
  await expect(page.getByRole('dialog', { name })).toBeVisible()
  await expect(page.locator('[data-parchment-dialog] [data-phase]')).toHaveAttribute('data-phase', 'open')
  return page.getByRole('dialog')
}

/** #533: the card image strip of the open dialog, and a wait until its slide or spring-back has ended. */
const strip = (page: Page) => page.locator('[data-card-swipe] > div').first()
const settled = (page: Page) => strip(page).evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished.catch(() => undefined))))

for (const width of [320, 390, 1280]) {
  test(`tabs fit, keep long names inside and span the dialog at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width > 1000 ? 900 : 760 })
    await details(page)
    await page.screenshot({ path: path.join(process.env.MTG_SCREENSHOTS ?? info.outputPath('screenshots'), `${info.project.name}-details-${width}.png`), fullPage: true }).catch(() => undefined)
    for (const [deck, count] of [[decks.partners, 3], [decks.long, 3]] as const) {
      await frame(page, deck.commanders[0].name).click()
      const dialog = await opened(page, deck.commanders[0].name)
      const tabs = dialog.getByRole('tab')
      await expect(tabs).toHaveCount(count)
      const boxes = await Promise.all((await tabs.all()).map(async tab => (await tab.boundingBox())!))
      for (const box of boxes) {
        expect(box.height).toBeGreaterThanOrEqual(44)
        expect(Math.abs(box.width - boxes[0].width)).toBeLessThanOrEqual(1)
      }
      // Two clamped lines at most; nothing spills out of a tab or the dialog.
      expect(await dialog.getByRole('tablist').evaluate(list => [...list.querySelectorAll('[role="tab"]')].every(tab => tab.scrollWidth <= tab.clientWidth + 1)
        && list.scrollWidth <= list.clientWidth)).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      // The tab row spans the whole content width, above both columns on wide screens.
      const list = (await dialog.getByRole('tablist').boundingBox())!, panel = (await dialog.getByRole('tabpanel').boundingBox())!
      expect(Math.abs(list.width - panel.width)).toBeLessThanOrEqual(1)
      expect(list.y + list.height).toBeLessThanOrEqual(panel.y + 1)
      await capture(page, info, `card-switcher-${deck === decks.long ? 'long' : 'partners'}-${width}`)
      await dialog.getByRole('button', { name: 'Schließen' }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
    // One card: the unchanged view without tabs.
    await frame(page, decks.single.commanders[0].name).click()
    const single = await opened(page, decks.single.commanders[0].name)
    await expect(single.getByRole('tablist')).toHaveCount(0)
    await single.getByRole('button', { name: 'Schließen' }).click()
  })
}

test('keyboard: Tab reaches the active tab, arrows/Home/End switch, focus returns to the signet', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await details(page)
  const trigger = frame(page, 'Tymna')
  await trigger.focus()
  await page.keyboard.press('Enter')
  const dialog = await opened(page, 'Tymna the Weaver')
  await expect(dialog.getByRole('button', { name: 'Schließen' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('tab', { name: 'Tymna the Weaver, Commander 1 von 2' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('dialog', { name: 'Kraum, Ludevic’s Opus' })).toBeVisible()
  await expect(dialog.getByRole('tab', { name: 'Kraum, Ludevic’s Opus, Commander 2 von 2' })).toBeFocused()
  await expect(dialog.getByRole('img', { name: 'Vollständige Karte: Kraum, Ludevic’s Opus' })).toBeVisible()
  await page.keyboard.press('End')
  await expect(dialog.getByRole('tab', { name: 'Jegantha, the Wellspring, Companion' })).toBeFocused()
  await expect(dialog.getByRole('heading', { level: 3, name: 'Jegantha, the Wellspring' })).toBeVisible()
  await capture(page, info, 'card-switcher-keyboard-companion')
  await page.keyboard.press('Home')
  await expect(dialog.getByRole('tab', { selected: true })).toHaveAccessibleName('Tymna the Weaver, Commander 1 von 2')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

test('touch: a horizontal swipe on the card image switches without wrapping; a vertical swipe does not', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Raw touch sequences use the Chromium DevTools protocol.')
  await page.setViewportSize({ width: 390, height: 600 })
  await details(page)
  await frame(page, 'Tymna').tap()
  const dialog = await opened(page, 'Tymna the Weaver')
  const session = await page.context().newCDPSession(page)
  const swipe = async (dx: number, dy: number) => {
    // Start at rest (#533), on the visible part of the card image: a vertical swipe may have scrolled the panel.
    await settled(page)
    const box = (await dialog.getByRole('img', { name: /^Vollständige Karte/ }).boundingBox())!
    const view = (await dialog.getByRole('tabpanel').boundingBox())!
    const top = Math.max(box.y, view.y), bottom = Math.min(box.y + box.height, view.y + view.height)
    const x = box.x + box.width / 2, y = (top + bottom) / 2
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let step = 1; step <= 8; step++) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * step / 8, y: y + dy * step / 8 }] })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const current = () => dialog.getByRole('tab', { selected: true })
  await swipe(120, 0)
  await expect(current()).toHaveAccessibleName('Tymna the Weaver, Commander 1 von 2')
  await swipe(-20, -160)
  await expect(current()).toHaveAccessibleName('Tymna the Weaver, Commander 1 von 2')
  await swipe(-30, 0)
  await expect(current()).toHaveAccessibleName('Tymna the Weaver, Commander 1 von 2')
  await swipe(-120, 10)
  await expect(current()).toHaveAccessibleName('Kraum, Ludevic’s Opus, Commander 2 von 2')
  await swipe(-120, 0)
  await expect(current()).toHaveAccessibleName('Jegantha, the Wellspring, Companion')
  await swipe(-120, 0)
  await expect(current()).toHaveAccessibleName('Jegantha, the Wellspring, Companion')
  await swipe(120, 0)
  await expect(current()).toHaveAccessibleName('Kraum, Ludevic’s Opus, Commander 2 von 2')
  await expect(page.getByRole('dialog', { name: 'Kraum, Ludevic’s Opus' })).toBeVisible()
})

test('touch drag: the strip follows the finger with the neighbour attached and springs back below the threshold (#533)', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'chromium', 'Raw touch sequences use the Chromium DevTools protocol.')
  await page.setViewportSize({ width: 390, height: 760 })
  await details(page)
  await frame(page, 'Tymna').tap()
  const dialog = await opened(page, 'Tymna the Weaver')
  const session = await page.context().newCDPSession(page)
  const clip = (await page.locator('[data-card-swipe]').boundingBox())!
  const x = clip.x + clip.width / 2, y = clip.y + clip.height / 3
  const offset = () => strip(page).evaluate(element => new DOMMatrix(getComputedStyle(element).transform).m41)
  const neighbour = page.locator('[data-card-side="1"] img')
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  for (let step = 1; step <= 6; step++) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - step * 20, y }] })
  // Mid-drag: the strip sits 120px to the left and the Kraum image is partly visible inside the clipped column.
  await expect.poll(offset).toBe(-120)
  const peek = (await neighbour.boundingBox())!
  expect(peek.x).toBeLessThan(clip.x + clip.width)
  expect(peek.x).toBeGreaterThan(clip.x)
  await expect(neighbour).toHaveAttribute('src', /Kraum/)
  await page.screenshot({ path: path.join(process.env.MTG_SCREENSHOTS ?? info.outputPath('screenshots'), `${info.project.name}-card-switcher-mid-drag.png`) })
  // Back below the threshold and released: nothing switches and the strip returns to rest.
  for (let step = 1; step <= 4; step++) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 120 + step * 23, y }] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await settled(page)
  expect(await offset()).toBe(0)
  await expect(dialog.getByRole('tab', { selected: true })).toHaveAccessibleName('Tymna the Weaver, Commander 1 von 2')
  // Towards the missing previous card it only gives way damped (a quarter of the finger's way).
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  for (let step = 1; step <= 5; step++) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + step * 20, y }] })
  await expect.poll(offset).toBe(25)
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await settled(page)
  expect(await offset()).toBe(0)
  await expect(dialog.getByRole('tab', { selected: true })).toHaveAccessibleName('Tymna the Weaver, Commander 1 von 2')
})

test('a tab switch changes the text at once and slides the image in from the side of the card order (#533)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await details(page)
  await frame(page, 'Tymna').click()
  const dialog = await opened(page, 'Tymna the Weaver')
  // Record the strip's slides as they start, so a fast finish cannot hide them.
  await page.evaluate(() => {
    const record = window as unknown as { slides: string[] }
    record.slides = []
    const animate = Element.prototype.animate
    Element.prototype.animate = function (this: Element, keyframes, options) {
      if (this.parentElement?.hasAttribute('data-card-swipe')) record.slides.push(String((keyframes as Keyframe[])[0].transform))
      return animate.call(this, keyframes, options)
    }
  })
  const slides = () => page.evaluate(() => (window as unknown as { slides: string[] }).slides.map(from => Number(/translateX\((-?[\d.]+)px\)/.exec(from)![1])))
  await dialog.getByRole('tab', { name: 'Jegantha, the Wellspring, Companion' }).click()
  await expect(dialog.getByRole('heading', { level: 3, name: 'Jegantha, the Wellspring' })).toBeVisible()
  // Towards a later card the new image comes in from the right.
  expect((await slides())[0]).toBeGreaterThan(0)
  // The leaving Tymna, not the intermediate Kraum, waits on the left; nothing spills out of the image column.
  await expect(page.locator('[data-card-side="-1"] img')).toHaveAttribute('src', /Tymna/)
  expect(await page.locator('[data-card-swipe]').evaluate(element => getComputedStyle(element).overflow)).toBe('hidden')
  await settled(page)
  expect(await strip(page).evaluate(element => getComputedStyle(element).transform)).toBe('none')
  await dialog.getByRole('tab', { name: 'Tymna the Weaver, Commander 1 von 2' }).click()
  await expect.poll(async () => (await slides()).length).toBe(2)
  expect((await slides())[1]).toBeLessThan(0)
  await dialog.getByRole('button', { name: 'Schließen' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('reduced motion and forced colours keep the switcher usable and the active tab distinct', async ({ page, browserName }, info) => {
  await page.setViewportSize({ width: 390, height: 760 })
  // Playwright emulates forced colours in Chromium only; WebKit still checks reduced motion and the non-colour cues.
  await page.emulateMedia({ reducedMotion: 'reduce', ...(browserName === 'chromium' && { forcedColors: 'active' as const }) })
  await details(page)
  await frame(page, 'Tymna').tap()
  const dialog = await opened(page, 'Tymna the Weaver')
  await dialog.getByRole('tab', { name: 'Jegantha, the Wellspring, Companion' }).tap()
  await expect(page.getByRole('dialog', { name: 'Jegantha, the Wellspring' })).toBeVisible()
  // #533: the switch is instant under reduced motion.
  expect(await strip(page).evaluate(element => element.getAnimations().length)).toBe(0)
  const look = (name: string) => dialog.getByRole('tab', { name }).evaluate(tab => {
    const style = getComputedStyle(tab), line = tab.querySelector('[data-tab-underline]')
    return { border: style.borderTopWidth, color: style.borderTopColor, underline: line && getComputedStyle(line).borderBottomWidth }
  })
  const active = await look('Jegantha, the Wellspring, Companion'), idle = await look('Tymna the Weaver, Commander 1 von 2')
  // Not by colour alone: a thicker frame and an underline mark the active tab, also with system colours.
  expect(active).toMatchObject({ border: '2px', underline: '3px' })
  expect(idle).toMatchObject({ border: '1px', underline: null })
  expect(active.color).not.toBe(idle.color)
  // The tap's touch ripple is transient; capture the resting state.
  await expect(dialog.locator('.MuiTouchRipple-child')).toHaveCount(0)
  await capture(page, info, 'card-switcher-forced-colors')
})

test('a switch shows the new card from the top; Tab reaches the panel and Page Down scrolls it (review of #525)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 })
  await details(page)
  await frame(page, 'Tymna').tap()
  const dialog = await opened(page, 'Tymna the Weaver')
  const panel = dialog.getByRole('tabpanel')
  const scrollTop = () => panel.evaluate(element => element.scrollTop)
  // Scrolled down to the rules text, then a tab switches to another tall card.
  await panel.evaluate(element => { element.scrollTop = element.scrollHeight })
  expect(await scrollTop()).toBeGreaterThan(100)
  await dialog.getByRole('tab', { name: 'Kraum, Ludevic’s Opus, Commander 2 von 2' }).tap()
  await expect(page.getByRole('dialog', { name: 'Kraum, Ludevic’s Opus' })).toBeVisible()
  expect(await scrollTop()).toBe(0)
  await expect(dialog.getByRole('img', { name: 'Vollständige Karte: Kraum, Ludevic’s Opus' })).toBeInViewport()
  // Keyboard: the selected tab, then the panel itself (the card has no focusable content), which Page Down scrolls.
  await dialog.getByRole('tab', { selected: true }).focus()
  await page.keyboard.press('Tab')
  await expect(panel).toBeFocused()
  await page.keyboard.press('PageDown')
  await expect.poll(scrollTop).toBeGreaterThan(0)
})
