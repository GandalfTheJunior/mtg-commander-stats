import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { transitionsFinished } from './animations.ts'
import { listEntries } from './groupList.ts'

// #199 read-only member decks with synthetic, non-sensitive API responses and generated artwork.
const id = (value: number) => `cccccccc-cccc-4ccc-8ccc-${String(value).padStart(12, '0')}`
const groupId = id(100)
const base = `/api/groups/${groupId}`
type Member = { userId: string; username: string; role: 'OWNER' | 'ADMIN' | 'MEMBER'; quickProfile?: boolean }
const viewer: Member = { userId: id(1), username: 'Gandalf', role: 'OWNER' }
const frodo: Member = { userId: id(4), username: 'Frodo', role: 'MEMBER' }
const quick: Member = { userId: id(5), username: 'Flinker Waschbär', role: 'MEMBER', quickProfile: true }
const roster: Member[] = [viewer, { userId: id(2), username: 'Saruman', role: 'ADMIN' }, { userId: id(3), username: 'Aragorn', role: 'MEMBER' }, quick, frodo]

let oracle = 400
const art = (name: string) => `https://cards.scryfall.io/art_crop/front/synthetic/${encodeURIComponent(name)}.svg`
const card = (name: string, colors: string[], position = 1) => {
  const printing = id(oracle + 200)
  return { name, position, oracleId: id(oracle++), selectionRef: { scryfallCardId: printing }, scryfallCardId: printing,
    canBeSoleCommander: true, requiresChosenColor: false, chosenColor: null, colorIdentity: colors, effectiveColorIdentity: colors,
    artworkFaceIndex: null, artCropUrl: art(name), illustrationId: null, artist: 'Synthetic artist', scryfallUri: null,
    pairing: { roles: [], partnerWith: [], variants: [] },
    cardFaces: [{ faceIndex: null, name, typeLine: 'Legendary Creature — Synthetic', oracleText: 'Synthetic rules text for screenshots.', imageUrl: null }] }
}
const companion = (name: string, colors: string[]) => {
  const { position: _position, pairing: _pairing, canBeSoleCommander: _sole, requiresChosenColor: _requires, chosenColor: _chosen, effectiveColorIdentity: _effective, ...rest } = card(name, colors)
  void [_position, _pairing, _sole, _requires, _chosen, _effective]
  return rest
}
const dragons = { id: id(201), name: 'Drachenpakt', colorIdentity: ['W', 'U', 'B', 'R', 'G'], companion: null,
  commanders: [card('The Ur-Dragon', ['W', 'U', 'B', 'R', 'G'])], manaBoxUrl: 'https://manabox.app/decks/Synthetic-Dragons_1' }
const elves = { id: id(202), name: 'Elfenrat', colorIdentity: ['B', 'G'], companion: null, commanders: [card('Lathril, Blade of the Elves', ['B', 'G'])] }
const partners = { id: id(203), name: 'Partnerkombo', colorIdentity: ['W', 'U', 'B', 'G'], companion: null,
  commanders: [card('Tymna the Weaver', ['W', 'B']), card('Thrasios, Triton Hero', ['U', 'G'], 2)] }
const superfriends = { id: id(204), name: 'Superfriends', colorIdentity: ['W', 'U', 'B', 'G'],
  commanders: [card("Atraxa, Praetors' Voice", ['W', 'U', 'B', 'G'])], companion: companion('Lurrus of the Dream-Den', ['W', 'B']) }
const extra = Array.from({ length: 6 }, (_, index) => ({ id: id(210 + index), name: `Testdeck mit langem Namen ${index + 1}`, colorIdentity: ['R'], companion: null,
  commanders: [card(`Synthetic Commander with a Long Name ${index + 1}`, ['R'])] }))
const short = [dragons, partners, superfriends]
const long = [dragons, elves, partners, superfriends, ...extra]

type DeckReply = unknown[] | { status: number }
async function mockApi(page: Page, decks: Record<string, DeckReply>, members = roster) {
  await page.route('https://cards.scryfall.io/**', async route => {
    const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop()!.replace(/\.svg$/, ''))
    let hash = 0
    for (const character of name) hash = (hash * 31 + character.charCodeAt(0)) % 360
    await route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="220" viewBox="0 0 300 220">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hash},45%,55%)"/><stop offset="1" stop-color="hsl(${(hash + 60) % 360},40%,25%)"/></linearGradient></defs>
      <rect width="300" height="220" fill="url(#g)"/><circle cx="210" cy="70" r="38" fill="hsl(${(hash + 180) % 360},50%,75%)" opacity=".7"/>
      <path d="M0 180 L80 110 L150 160 L220 90 L300 150 L300 220 L0 220Z" fill="rgba(0,0,0,.35)"/></svg>` })
  })
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    const deckEntry = Object.entries(decks).find(([memberId]) => path === `${base}/members/${memberId}/decks`)
    if (path === '/api/me') await route.fulfill({ json: { id: viewer.userId, username: viewer.username } })
    else if (path === '/api/csrf') await route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'demo' } })
    else if (path === '/api/groups') await route.fulfill({ json: listEntries([{ id: id(101), name: 'Freitagsrunde', role: 'MEMBER' }, { id: id(102), name: 'Spielabend', role: 'ADMIN' }]) })
    else if (path === base) await route.fulfill({ json: { id: groupId, name: 'Commander-Runde', role: viewer.role, members } })
    else if (path === `${base}/ownership-transfer`) await route.fulfill({ status: 404, json: {} })
    else if (deckEntry) {
      const reply = deckEntry[1]
      await route.fulfill(Array.isArray(reply) ? { json: reply } : { status: reply.status, json: {} })
    } else await route.fulfill({ json: [] })
  })
}
async function shot(page: Page, info: TestInfo, name: string) {
  await transitionsFinished(page)
  // Wait only for artwork inside the viewport. Lazy images below a scroll region never load, and WebKit's decode()
  // on such an image never settles; load/error events with a bound keep the capture deterministic in both engines.
  await page.evaluate(() => Promise.all([...document.images].filter(image => {
    const box = image.getBoundingClientRect()
    return !image.complete && box.bottom > 0 && box.top < innerHeight && box.width > 0
  }).map(image => Promise.race([
    new Promise(done => { image.addEventListener('load', done, { once: true }); image.addEventListener('error', done, { once: true }) }),
    new Promise(done => setTimeout(done, 5000)),
  ]))))
  await page.screenshot({ path: info.outputPath(`${name}.png`) })
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/${name}.png` })
}
const noHorizontalOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
const pageOverflows = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1)
/** #319: the page is the only scroller; the deck region never scrolls on its own. */
async function expectSinglePageScroller(page: Page) {
  expect(await pageOverflows(page)).toBe(true)
  expect(await page.getByTestId('member-decks-region').evaluate(element =>
    getComputedStyle(element).overflowY === 'visible' && element.scrollHeight <= element.clientHeight + 1)).toBe(true)
}
const deckUrl = (member: Member) => `/playgroups/${groupId}/members/${member.userId}/decks`
/** #505: the page lies on the stone wall, and every visible text and control sits on a parchment sheet or card. */
async function expectOnStoneWithParchment(page: Page) {
  await expect(page.locator('[data-stone-backdrop]')).toHaveCount(1)
  await expect(page.locator('[data-stone-firelight]')).toHaveCount(1)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundImage.includes('url('))).toBe(true)
  const loose = await page.locator('section[aria-labelledby="member-decks-heading"]').evaluate(section => {
    const onParchment = (element: Element | null) => Boolean(element?.closest('[data-parchment-sheet], [data-parchment-card]'))
    const visible = (element: Element) => {
      const box = element.getBoundingClientRect()
      return box.width > 1 && box.height > 1 && getComputedStyle(element).visibility !== 'hidden'
    }
    const found: string[] = []
    const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement
      if (node.textContent?.trim() && parent && visible(parent) && !onParchment(parent)) found.push(node.textContent.trim())
    }
    for (const control of section.querySelectorAll('a[href],button,input,svg,img')) {
      if (visible(control) && !onParchment(control)) found.push(control.outerHTML.slice(0, 80))
    }
    return found
  })
  expect(loose).toEqual([])
}

for (const width of [320, 390, 1280]) {
  test(`member decks, search and empty/unavailable states at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 })
    await mockApi(page, { [frodo.userId]: short, [quick.userId]: [], [id(3)]: long, [id(9)]: { status: 404 }, [id(2)]: [elves] })
    // A single deck always fits: no search field.
    await page.goto(`/playgroups/${groupId}/members/${id(2)}/decks`)
    await expect(page.getByRole('list', { name: 'Decks von Saruman' }).getByRole('listitem')).toHaveCount(1)
    await expect(page.getByRole('searchbox')).toHaveCount(0)
    await page.goto(deckUrl(frodo))
    const list = page.getByRole('list', { name: 'Decks von Frodo' })
    await expect(list.getByRole('listitem')).toHaveCount(3)
    await expect(page.getByRole('heading', { level: 2, name: 'Frodos Decks' })).toBeVisible()
    await expect(page.getByText('Playgroup: Commander-Runde')).toBeVisible()
    // Search is offered exactly when the complete list makes the page scroll (#319; at 320px it already does).
    const overflows = await pageOverflows(page)
    await expect(page.getByRole('searchbox')).toHaveCount(overflows ? 1 : 0)
    const link = page.getByRole('link', { name: 'Drachenpakt: Deck in ManaBox ansehen (öffnet einen neuen Tab)' })
    await expect(link).toHaveAttribute('href', dragons.manaBoxUrl)
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    await expect(list.getByRole('link')).toHaveCount(1)
    for (const button of await list.getByRole('button').all()) {
      const box = (await button.boundingBox())!
      expect(box.width).toBeGreaterThanOrEqual(44)
      expect(box.height).toBeGreaterThanOrEqual(44)
    }
    expect(await noHorizontalOverflow(page)).toBe(true)
    await expectOnStoneWithParchment(page)
    await shot(page, info, `member-decks-01-overview-${width}`)

    // #525: the signet opens the shared full-card viewer at the first card; its tabs switch to the partner; closing
    // returns focus to the signet.
    const signet = list.getByRole('button', { name: 'Karten anzeigen: Tymna the Weaver, Thrasios, Triton Hero', exact: true })
    await signet.click()
    await expect(page.getByRole('dialog', { name: 'Tymna the Weaver' })).toBeVisible()
    await page.getByRole('tab', { name: 'Thrasios, Triton Hero, Commander 2 von 2' }).click()
    const dialog = page.getByRole('dialog', { name: 'Thrasios, Triton Hero' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('tab', { selected: true })).toHaveAccessibleName('Thrasios, Triton Hero, Commander 2 von 2')
    await shot(page, info, `member-decks-01b-card-viewer-${width}`)
    await dialog.getByRole('button', { name: 'Schließen' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(signet).toBeFocused()

    // 02a: the complete list makes the page scroll, so search appears in the heading sheet (#319, #505).
    await page.goto(`/playgroups/${groupId}/members/${id(3)}/decks`)
    const longList = page.getByRole('list', { name: 'Decks von Aragorn' })
    await expect(longList.getByRole('listitem')).toHaveCount(long.length)
    const search = page.getByRole('searchbox', { name: 'Deckname oder Commander suchen' })
    await expect(search).toBeVisible()
    await expectSinglePageScroller(page)
    expect(await noHorizontalOverflow(page)).toBe(true)
    await expectOnStoneWithParchment(page)
    await shot(page, info, `member-decks-02a-long-list-${width}`)
    // The shared viewer leaves the page's scroll position untouched.
    const scrolledArt = longList.getByRole('button', { name: 'Karten anzeigen: Tymna the Weaver, Thrasios, Triton Hero', exact: true })
    await page.evaluate(() => window.scrollTo(0, 200))
    const before = await page.evaluate(() => window.scrollY)
    expect(before).toBe(200)
    await scrolledArt.click()
    await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await page.evaluate(() => window.scrollY)).toBe(before)

    // 02b: Commander match keeps the search visible with one result.
    await search.fill('thrasios')
    await expect(longList.getByRole('listitem')).toHaveCount(1)
    await expect(search).toBeVisible()
    await shot(page, info, `member-decks-02b-commander-search-${width}`)
    // 02c: no results.
    await search.fill('Meerjungfrau')
    await expect(page.getByText('Keine Decks gefunden')).toBeVisible()
    await expectOnStoneWithParchment(page)
    await shot(page, info, `member-decks-02c-no-results-${width}`)
    await page.getByRole('button', { name: 'Suche zurücksetzen' }).click()
    await expect(search).toHaveValue('')
    await expect(search).toBeFocused()
    await expect(longList.getByRole('listitem')).toHaveCount(long.length)

    // 03a: zero eligible decks, with no create action even for a quick profile.
    await page.goto(deckUrl(quick))
    await expect(page.getByText('Keine verfügbaren Decks')).toBeVisible()
    await expect(page.getByRole('button', { name: /Deck erstellen/ })).toHaveCount(0)
    // #505: the heading sheet's back control is the only back action.
    await expect(page.getByRole('button', { name: 'Zurück zu Mitglieder' })).toHaveCount(1)
    expect(await noHorizontalOverflow(page)).toBe(true)
    await expectOnStoneWithParchment(page)
    await shot(page, info, `member-decks-03a-empty-${width}`)

    // 03b: target no longer in the fresh roster.
    await page.goto(`/playgroups/${groupId}/members/${id(9)}/decks`)
    await expect(page.getByText('Mitglied nicht mehr verfügbar')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Mitglieder-Decks' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Zurück zu Mitglieder' })).toHaveCount(1)
    await expectOnStoneWithParchment(page)
    await shot(page, info, `member-decks-03b-unavailable-${width}`)
  })
}

// #319: approximate iPhone Safari layout viewports with toolbars shown (and a 320px phone), plus desktop.
for (const [width, height] of [[320, 568], [375, 548], [390, 664], [1280, 800]]) {
  test(`many decks use the page as single scroller with search in the heading sheet at ${width}x${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height })
    await mockApi(page, { [id(3)]: long })
    await page.goto(`/playgroups/${groupId}/members/${id(3)}/decks`)
    const list = page.getByRole('list', { name: 'Decks von Aragorn' })
    await expect(list.getByRole('listitem')).toHaveCount(long.length)
    const search = page.getByRole('searchbox', { name: 'Deckname oder Commander suchen' })
    await expect(search).toBeVisible()
    await expectSinglePageScroller(page)
    const nav = page.getByRole('navigation', { name: 'Main navigation' })
    const fixedNav = await nav.evaluate(element => getComputedStyle(element).position === 'fixed')
    const navTop = fixedNav ? (await nav.boundingBox())!.y : height
    // #505: the search belongs to the heading sheet and scrolls away with it instead of sticking to the top.
    expect(await search.evaluate(element => Boolean(element.closest('[data-parchment-sheet]')?.contains(
      document.querySelector('#member-decks-heading'))))).toBe(true)
    await page.evaluate(() => window.scrollTo(0, 500))
    await expect(page.getByRole('heading', { level: 2, name: 'Aragorns Decks' })).not.toBeInViewport()
    await expect(search).not.toBeInViewport()
    await shot(page, info, `member-decks-04a-scrolled-${width}x${height}`)
    // The last deck and the image credit end above the fixed navigation.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const last = (await list.getByRole('listitem').last().boundingBox())!
    expect(last.y + last.height).toBeLessThanOrEqual(navTop)
    const credit = (await page.getByText('Illustrationen © Wizards of the Coast · Scryfall').boundingBox())!
    expect(credit.y + credit.height).toBeLessThanOrEqual(navTop)
    expect(await noHorizontalOverflow(page)).toBe(true)
    await expectOnStoneWithParchment(page)
    await shot(page, info, `member-decks-04b-end-${width}x${height}`)
    // Keyboard focus on a card control is never hidden above the viewport or behind the fixed navigation.
    const focusStaysClear = async (key: string) => {
      let checked = 0
      for (let step = 0; step < long.length + 2; step++) {
        await page.keyboard.press(key)
        const inList = await page.evaluate(() => Boolean(document.activeElement!.closest('#member-decks-results')))
        if (!inList) continue
        checked++
        // Focus scrolling can still be in progress (WebKit): re-read the focus geometry until it settles.
        await expect(async () => {
          const focused = await page.evaluate(() => {
            const box = document.activeElement!.getBoundingClientRect()
            return { top: box.top, bottom: box.bottom }
          })
          expect(focused.top).toBeGreaterThanOrEqual(-1)
          expect(focused.bottom).toBeLessThanOrEqual(navTop + 1)
        }).toPass({ timeout: 2000 })
      }
      expect(checked).toBeGreaterThan(3)
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await search.focus()
    await focusStaysClear('Tab')
    await focusStaysClear('Shift+Tab')
    // #505: the no-match reset action in the heading sheet stays clear of the fixed navigation when reached by keyboard.
    await search.fill('zzzz')
    const reset = page.getByRole('button', { name: 'Suche zurücksetzen' })
    await expect(reset).toBeVisible()
    await search.focus()
    for (let step = 0; step < 4 && !await reset.evaluate(element => element === document.activeElement); step++) await page.keyboard.press('Tab')
    await expect(reset).toBeFocused()
    await expect(async () => {
      const box = (await reset.boundingBox())!
      expect(box.y).toBeGreaterThanOrEqual(-1)
      expect(box.y + box.height).toBeLessThanOrEqual(navTop + 1)
    }).toPass({ timeout: 2000 })
    await page.keyboard.press('Enter')
    await expect(search).toHaveValue('')
    await expect(search).toBeFocused()
    await expect(list.getByRole('listitem')).toHaveCount(long.length)
    // Filtering keeps the search available and the page usable.
    await search.fill('thrasios')
    await expect(list.getByRole('listitem')).toHaveCount(1)
    await expect(search).toBeInViewport()
    // Rotation / resize keeps the single scroller and the search.
    await page.setViewportSize({ width: height, height: width })
    await search.fill('')
    await expect(list.getByRole('listitem')).toHaveCount(long.length)
    await expect(search).toBeVisible()
    expect(await noHorizontalOverflow(page)).toBe(true)
  })
}

test('lost viewer access returns to Playgroups with the notice and no deck content', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page, { [frodo.userId]: { status: 403 } })
  await page.goto(deckUrl(frodo))
  await expect(page).toHaveURL(/\/playgroups$/)
  await expect(page.getByText('Du hast keinen Zugriff mehr auf diese Playgroup.')).toBeVisible()
  await expect(page.getByText('Drachenpakt')).toHaveCount(0)
  await shot(page, info, 'member-decks-03c-access-lost-390')
})

test('a Members row opens the decks and Back restores filter, search and list scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 })
  const many: Member[] = [viewer, ...Array.from({ length: 18 }, (_, index): Member => ({ userId: id(20 + index), username: `Spieler ${String(index + 1).padStart(2, '0')}`, role: 'MEMBER' }))]
  await mockApi(page, Object.fromEntries(many.map(member => [member.userId, short])), many)
  await page.goto(`/playgroups/${groupId}/members`)
  const directory = page.getByRole('list', { name: 'Aktive Mitglieder' })
  await expect(directory.getByRole('listitem')).toHaveCount(many.length)
  const search = page.getByRole('searchbox', { name: 'Mitglieder suchen' })
  await search.fill('spieler 1')
  await expect(directory.getByRole('listitem')).toHaveCount(9)
  await directory.evaluate(element => { element.scrollTop = 120 })
  const scroll = await directory.evaluate(element => element.scrollTop)
  expect(scroll).toBeGreaterThan(0)
  await directory.getByRole('button', { name: /^Spieler 14/ }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Spieler 14s Decks' })).toBeVisible()
  await page.getByRole('button', { name: 'Zurück zu Mitglieder' }).click()
  await expect(search).toHaveValue('spieler 1')
  await expect.poll(() => directory.evaluate(element => element.scrollTop)).toBe(scroll)
  // Browser Back behaves the same.
  await directory.getByRole('button', { name: /^Spieler 15/ }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Spieler 15s Decks' })).toBeVisible()
  await page.goBack()
  await expect(search).toHaveValue('spieler 1')
})
