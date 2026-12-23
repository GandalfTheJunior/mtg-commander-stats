import { expect, test, type Locator, type Page } from '@playwright/test'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'
import { expectNoMidWordBreaks } from './wordBreaks.ts'

// Synthetic, non-sensitive fixtures for the #197 statistics landing, chooser and reports.
const id = (n: number) => `bbbbbbbb-bbbb-4bbb-8bbb-${String(n).padStart(12, '0')}`
function commander(name: string, n: number, position = 1, colors: string[] = []) {
  return { name, position, oracleId: id(400 + n), selectionRef: { scryfallCardId: id(300 + n) }, scryfallCardId: id(300 + n),
    canBeSoleCommander: true, requiresChosenColor: false, colorIdentity: colors, effectiveColorIdentity: colors, chosenColor: null,
    artworkFaceIndex: null, artCropUrl: null, illustrationId: null, artist: null, scryfallUri: null,
    pairing: { roles: [], partnerWith: [], variants: [] } }
}
const group = { id: id(1), name: 'Commander-Runde', role: 'OWNER', members: [{ userId: id(2), username: 'Demo', role: 'OWNER' }] }
const seats = (n: number, games: number, wins: number[]) => Array.from({ length: n }, (_, i) => ({ startPosition: i + 1, games: games ? games : 0,
  wins: games ? wins[i] ?? 0 : 0, winRatePercent: games ? Math.round(10000 * (wins[i] ?? 0) / games) / 100 : null }))
const rate = (wins: number, games: number) => Math.round(10000 * wins / games) / 100
const player = (n: number, username: string, games: number, wins: number) => ({ userId: id(n), username, games, wins, winRatePercent: rate(wins, games) })
const deck = (n: number, name: string, owner: string, commanders: unknown[], games: number, wins: number, archived = false) =>
  ({ deckId: id(100 + n), ownerUserId: id(50 + n), ownerUsername: owner, name, commanders, format: 'COMMANDER', archived, games, wins, winRatePercent: rate(wins, games) })
const stats = {
  players: [player(2, 'Alex', 24, 10), player(3, 'Mara', 18, 9), player(4, 'Alex', 14, 5), player(5, 'Sam', 8, 2),
    { ...player(6, 'Deleted profile', 3, 0), deleted: true, deletedNumber: 1 },
    player(7, 'A remarkably long display name for a quick profile that has to wrap', 2, 1)],
  decks: [deck(1, 'Superfriends', 'Mara', [commander('Atraxa, Praetors\' Voice', 1, 1, ['W', 'U', 'B', 'G'])], 6, 4),
    deck(2, 'Partner Control', 'Alex', [commander('Tymna the Weaver', 2, 1, ['W', 'B']), commander('Kraum, Ludevic\'s Opus', 3, 2, ['U', 'R'])], 4, 2),
    deck(3, 'Drachenhort', 'Sam', [commander('The Ur-Dragon', 4, 1, ['W', 'U', 'B', 'R', 'G'])], 12, 3, true),
    deck(4, 'One-game wonder with an unusually long saved deck name', 'Mara', [commander('Yuriko, the Tiger\'s Shadow', 5)], 1, 1)],
  startPositions: [seats(2, 0, []), seats(3, 12, [5, 4, 3]), seats(4, 28, [9, 7, 5, 4]), seats(5, 0, []), seats(6, 0, [])]
    .map((section, index) => ({ playerCount: index + 2, seats: section })),
  manaColors: [['W', 12, 7], ['U', 21, 11], ['B', 18, 6], ['R', 10, 3], ['G', 16, 7], ['C', 4, 1]]
    .map(([color, games, wins]) => ({ color, games, wins, winRatePercent: rate(wins as number, games as number) })),
  duration: { games: 40, measuredGames: 3, medianMillis: 3_600_000, averageMillis: 4_200_000 },
}

async function serve(page: Page, mode: { failStatistics: boolean } = { failStatistics: false }) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/me') return route.fulfill({ json: { id: id(2), username: 'Demo' } })
    if (url.pathname === `/api/groups/${group.id}`) return route.fulfill({ json: group })
    if (await fulfillNoOwnershipTransfer(route)) return
    if (url.pathname.endsWith('/statistics')) {
      if (mode.failStatistics) return route.fulfill({ status: 503, json: {} })
      const size = url.searchParams.get('playerCount')
      return route.fulfill({ json: size ? { ...stats, startPositions: stats.startPositions.filter(section => String(section.playerCount) === size) } : stats })
    }
    return route.fulfill({ json: [] })
  })
  return errors
}
const base = `/playgroups/${group.id}/statistics`
async function expectKeyboardRing(radio: Locator) {
  // Check real focus separately from :focus-visible, which WebKit can drop on native arrows.
  await expect(radio).toBeFocused()
  await expect(radio).toBeChecked()
  await expect(radio.locator('xpath=..')).toHaveCSS('outline-style', 'solid')
}
async function capture(page: Page, name: string, width: number, full = true) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expectNoMidWordBreaks(page) // #449: words that fit their line never break between letters.
  for (const select of await page.locator('select').all()) {
    expect(await select.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  }
  if (process.env.MTG_SCREENSHOTS) await page.waitForTimeout(600) // Let click ripples settle for review images only.
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/statistics-${name}-${width}.png`, fullPage: full })
}

for (const width of [320, 375, 390, 1280]) {
  test(`statistics landing, chooser and five reports at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 844 })
    const errors = await serve(page)
    await page.goto(base)
    await expect(page.getByRole('tab', { name: 'Statistics', selected: true })).toBeVisible()
    const teasers = page.getByRole('link', { name: /^(Gesamtsiegquote|Siegrate)/ })
    await expect(teasers).toHaveCount(3)
    await expect(page.locator('[data-rate-fill] i')).toHaveCount(0) // Teaser channels stay static.
    await expect(page.getByText('4 Spieler · 28 Partien')).toBeVisible()
    // The mirrored decorations share the name's line without adding a separate row.
    const name = page.getByRole('heading', { name: group.name, level: 2 })
    const title = (await name.boundingBox())!
    const sides = await name.evaluate(el => Array.from(el.parentElement!.querySelectorAll('[aria-hidden="true"]'),
      side => side.getBoundingClientRect()))
    expect(sides).toHaveLength(2)
    expect(sides[0].right).toBeLessThan(title.x)
    expect(sides[1].left).toBeGreaterThan(title.x + title.width)
    for (const side of sides) {
      expect(side.width).toBeGreaterThan(0)
      expect(Math.abs(side.y + side.height / 2 - title.y - title.height / 2)).toBeLessThan(1)
    }
    const ink = await name.evaluate(el => getComputedStyle(el).color)
    await expect(page.getByRole('heading', { name: 'Statistiken', level: 3 })).toHaveCSS('color', ink)
    await expect(page.getByText('Drei feste Einblicke in eure Playgroup')).not.toHaveCSS('color', ink)
    // The mobile action spans the sheet below the subtitle. On desktop it sits beside the copy.
    const heading = (await page.getByRole('heading', { name: 'Statistiken', level: 3 }).boundingBox())!
    const action = (await page.getByRole('link', { name: 'Alle Statistiken anzeigen' }).boundingBox())!
    const subtitle = (await page.getByText('Drei feste Einblicke in eure Playgroup').boundingBox())!
    const sheet = (await page.locator('[data-parchment-sheet]').filter({ has: page.locator('#statistics-landing-heading') }).boundingBox())!
    for (const box of [heading, subtitle]) {
      expect(Math.abs(box.x + box.width / 2 - sheet.x - sheet.width / 2)).toBeLessThan(1)
    }
    expect(action.height).toBeGreaterThanOrEqual(44)
    if (width < 600) {
      expect(action.y).toBeGreaterThanOrEqual(subtitle.y + subtitle.height)
      expect(Math.abs(action.width - subtitle.width)).toBeLessThan(1)
    } else {
      expect(action.x).toBeGreaterThanOrEqual(subtitle.x + subtitle.width)
      expect(action.y).toBeLessThan(heading.y + heading.height)
    }
    if (width === 1280) {
      const boxes = await Promise.all((await teasers.all()).map(link => link.boundingBox()))
      expect(new Set(boxes.map(box => Math.round(box!.y))).size).toBe(1) // Three desktop columns.
    }
    await capture(page, 'landing', width)

    await page.getByRole('link', { name: 'Alle Statistiken anzeigen' }).click()
    await expect(page.getByRole('heading', { name: 'Alle Statistiken' })).toBeVisible()
    await capture(page, 'chooser-collapsed', width)
    for (const category of ['Spieler', 'Decks', 'Gruppe']) await page.getByRole('button', { name: category }).click()
    await capture(page, 'chooser-expanded', width)

    await page.getByRole('link', { name: 'Gesamtsiegquote pro Spieler' }).click()
    await expect(page.getByRole('heading', { name: 'Gesamtsiegquote pro Spieler', level: 3 })).toBeVisible()
    const alle = page.getByRole('radio', { name: 'Alle' })
    await expect(alle).toBeChecked()
    // Real keyboard entry: Tab from the preceding Back link into the group, then arrows.
    await page.getByRole('link', { name: 'Zurück zu Statistiken' }).focus()
    await page.keyboard.press('Tab')
    await expectKeyboardRing(alle)
    await page.keyboard.press('ArrowRight')
    await expectKeyboardRing(page.getByRole('radio', { name: '2' }))
    // Pointer selection shows no keyboard ring.
    await page.getByRole('radio', { name: 'Alle' }).click()
    await expect(alle).toBeChecked()
    await expect(alle.locator('xpath=..')).toHaveCSS('outline-style', 'none')
    await expect(page.getByRole('button', { name: /Kennung anzeigen/ })).toHaveCount(2)
    for (const option of await page.getByRole('radio').all()) {
      const box = (await option.locator('xpath=..').boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(44)
    }
    if (width < 1280) {
      // #496: sorting in the plate head with touch targets of at least 44px; compact two-line entries.
      const plate = page.locator('[data-bronze-plate]')
      for (const control of [plate.getByLabel('Sortieren nach'), plate.getByRole('button', { name: /^Reihenfolge/ })]) {
        const box = (await control.boundingBox())!
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
      }
      const entries = plate.getByRole('list', { name: 'Spielerstatistiken' }).getByRole('listitem')
      // Sam: one short name, no disclosure.
      expect((await entries.nth(3).boundingBox())!.height).toBeLessThanOrEqual(72)
    }
    await capture(page, 'players', width)
    await page.getByRole('link', { name: 'Zurück zu Statistiken' }).click()
    await expect(page.getByRole('button', { name: 'Decks' })).toHaveAttribute('aria-expanded', 'true')

    await page.getByRole('link', { name: 'Gesamtsiegquote pro Deck' }).click()
    await expect(page.getByText('Kraum, Ludevic\'s Opus')).toBeVisible()
    await expect(page.getByText('Archiviert')).toBeVisible()
    // #496: the reduced artwork (48×35) replaces the "Commander" overline; compact entries.
    const decks = page.getByRole('list', { name: 'Deckstatistiken' }).getByRole('listitem')
    if (width < 1280) {
      await expect(page.getByText('Commander', { exact: true })).toHaveCount(0)
      await expect(decks.locator('[data-deck-seals]')).toHaveCount(stats.decks.length)
      const tile = (await decks.first().locator('[aria-hidden="true"]').first().boundingBox())!
      expect([tile.width, tile.height]).toEqual([48, 35])
      // The Ur-Dragon: a one-line Commander; its five colour seals and the archived mark wrap below the
      // deck name, so three lines become four (formerly about 200px per deck). Longer titles wrap too.
      if (width > 320) expect((await decks.nth(3).boundingBox())!.height).toBeLessThanOrEqual(116)
    }
    await capture(page, 'decks', width)
    await page.goBack()

    await page.getByRole('link', { name: 'Siegrate nach Startplatz' }).click()
    await expect(page.getByRole('heading', { name: '4 Spieler · 28 Partien' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '3 Spieler · 12 Partien' })).toBeVisible()
    await capture(page, 'starting-seats', width)
    await page.goBack()

    await page.getByRole('link', { name: 'Siegrate nach Manafarbe' }).click()
    const colors = page.getByRole('list', { name: 'Siegrate nach Manafarbe' }).getByRole('listitem')
    await expect(colors).toHaveCount(6)
    if (width === 390) {
      // Binding compact layout: on a 390 × 844 phone the six rows fit together once scrolled to the list.
      await colors.first().scrollIntoViewIfNeeded()
      const first = (await colors.first().boundingBox())!, last = (await colors.last().boundingBox())!
      expect(last.y + last.height - first.y).toBeLessThan(844 - 72)
    }
    await capture(page, 'mana-colors', width)
    await page.goBack()

    // #582: the usual length of the group's games.
    await page.getByRole('link', { name: 'Spieldauer' }).click()
    await expect(page.getByRole('heading', { name: 'Spieldauer', level: 3 })).toBeVisible()
    await expect(page.getByRole('definition').filter({ hasText: '1 Std. 0 Min.' })).toBeVisible()
    await expect(page.getByText('3 von 40 Spielen')).toBeVisible()
    await capture(page, 'game-duration', width)

    // Deliberate tab selection always returns to the landing page.
    await page.getByRole('tab', { name: 'Statistics' }).click()
    await expect(page).toHaveURL(base)
    await expect(page.getByRole('link', { name: 'Alle Statistiken anzeigen' })).toBeVisible()
    expect(errors).toEqual([])
  })
}

for (const width of [320, 390]) test(`statistics failure offers retry without presenting numbers at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 })
  const mode = { failStatistics: true }
  const errors = await serve(page, mode)
  await page.goto(`${base}/reports/players`)
  // Retry belongs to the Statistics panel; the group shell may own other recovery controls.
  const panel = page.getByRole('tabpanel', { name: 'Statistics' })
  const alert = panel.getByRole('alert')
  await expect(alert).toContainText('Die Statistiken konnten nicht geladen werden.')
  await expect(page.getByText('%')).toHaveCount(0)
  // #353: the retry action stays one 48px line instead of breaking its label between letters.
  const retry = alert.getByRole('button', { name: 'Erneut versuchen' })
  expect((await retry.boundingBox())!.height).toBeLessThanOrEqual(48)
  await capture(page, 'error', width)
  mode.failStatistics = false
  await retry.click()
  await expect(panel.getByRole('list', { name: 'Spielerstatistiken' })).toBeVisible()
  await expect(alert).toHaveCount(0)
  expect(errors).toEqual([])
})

// #411: Mana liquid channels, seals and the animated player-count change.
const manaWith = (rates: Record<string, [number, number]>) => ({
  ...stats, manaColors: stats.manaColors.map(row => !(row.color in rates) ? row : rates[row.color][0] === 0
    ? { ...row, games: 0, wins: 0, winRatePercent: null }
    : { ...row, games: rates[row.color][0], wins: rates[row.color][1], winRatePercent: rate(rates[row.color][1], rates[row.color][0]) }),
})
async function serveMana(page: Page) {
  const errors = await serve(page)
  // Later routes take precedence: table sizes 4 and 2 change White's rate (58,33 % → 20 % → 90 %);
  // Red is unobserved at 5 players, 20 % at 3 and 90 % at 6.
  const filtered: Record<string, Record<string, [number, number]>> = { 4: { W: [10, 2] }, 2: { W: [10, 9] }, 5: { R: [0, 0] }, 3: { R: [10, 2] }, 6: { R: [10, 9] } }
  await page.route('**/api/groups/*/statistics*', route => {
    const size = new URL(route.request().url()).searchParams.get('playerCount')
    const json = size ? manaWith(filtered[size]) : stats
    return route.fulfill({ json: size ? { ...json, startPositions: json.startPositions.filter(section => String(section.playerCount) === size) } : json })
  })
  return errors
}
/** Records White's counter text, fill width and row transform on every painted frame. */
async function recordWhite(page: Page) {
  await page.evaluate(() => {
    const samples: { text: string; width: string; transform: string; skeleton: boolean }[] = []
    Object.assign(window, { whiteSamples: samples })
    const sample = () => {
      const row = document.querySelector<HTMLElement>('[data-color="W"]')
      if (row) samples.push({ text: row.querySelector('[data-rate-counter]')!.textContent!, width: row.querySelector<HTMLElement>('[data-rate-fill]')!.style.width,
        transform: getComputedStyle(row).transform, skeleton: document.querySelector('.MuiSkeleton-root') !== null })
      else samples.push({ text: '', width: '', transform: '', skeleton: document.querySelector('.MuiSkeleton-root') !== null })
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
}
const whiteSamples = (page: Page) => page.evaluate(() => (window as unknown as { whiteSamples: { text: string; width: string; transform: string; skeleton: boolean }[] }).whiteSamples)
const white = (page: Page) => page.locator('[data-color="W"]')

test('statistics rows show liquid channels and seals in all four reports', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const errors = await serve(page)
  await page.goto(`${base}/reports/players`)
  const players = page.getByRole('table', { name: 'Spielerstatistiken' })
  await expect(players.locator('[data-rate-channel]')).toHaveCount(stats.players.length)
  await expect(players.locator('[data-seal]')).toHaveCount(stats.players.length)
  // Sorting keeps aria-sort and reorders immediately: only a player-count change animates.
  await players.getByRole('button', { name: 'Siegrate' }).click()
  await expect(players.getByRole('columnheader', { name: /Siegrate/ })).toHaveAttribute('aria-sort', 'descending')
  const transforms = await players.locator('tbody tr').evaluateAll(rows => rows.map(row => getComputedStyle(row).transform))
  expect(transforms.every(transform => transform === 'none')).toBe(true)
  await page.goto(`${base}/reports/decks`)
  await expect(page.getByRole('table', { name: 'Deckstatistiken' }).locator('[data-rate-channel]')).toHaveCount(stats.decks.length)
  // Default order by win rate: Yuriko (colourless here), Atraxa, Partner Control, The Ur-Dragon.
  expect(await page.locator('[data-deck-seals]').evaluateAll(seals => seals.map(seal => seal.getAttribute('data-deck-seals')))).toEqual(['C', 'WUBG', 'WUBR', 'WUBRG'])
  await page.goto(`${base}/reports/starting-seats`)
  // 3 + 4 observed seats; no channel for unobserved seats.
  await expect(page.locator('[data-rate-channel]')).toHaveCount(7)
  await page.goto(`${base}/reports/mana-colors`)
  await expect(page.locator('[data-seal]')).toHaveText(['W', 'U', 'G', 'B', 'R', 'C'])
  await expect(white(page).locator('[data-rate-fill]')).toHaveAttribute('style', /width: 58\.33%/)
  await expect(white(page).locator('[data-rate-fill] i').first()).toBeVisible() // Bubbles rise inside the fill.
  expect(errors).toEqual([])
})

test('a player-count change interpolates counters, fills and row order and can be interrupted', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const errors = await serveMana(page)
  await page.goto(`${base}/reports/mana-colors`)
  await expect(white(page).locator('[data-rate-counter]')).toHaveText('58,33 %')
  // All six filters were read on entry; changing the filter sends no request.
  const reads: string[] = []
  page.on('request', request => { if (request.url().includes('/statistics')) reads.push(request.url()) })
  await recordWhite(page)
  await page.getByRole('radio', { name: '4' }).check()
  await expect(white(page).locator('[data-rate-counter]')).toHaveText('20 %')
  await expect(white(page).locator('[data-rate-fill]')).toHaveAttribute('style', /width: 20%/)
  // Counter and fill can already read their end values one frame before the row move ends: the last
  // eased step before 605 ms rounds to 20 % while the row's animation keeps a sub-pixel offset
  // (#442). Wait for the move itself to end, then for the recorder to sample a frame after it.
  await expect.poll(() => white(page).evaluate(row => row.getAnimations().length)).toBe(0)
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const down = await whiteSamples(page)
  // No loading state between the two results: the row and no skeleton on every frame.
  expect(down.every(sample => sample.text !== '' && !sample.skeleton)).toBe(true)
  const downNumbers = down.map(sample => parseFloat(sample.width)).filter(Number.isFinite)
  // Intermediate painted values between the endpoints, never increasing on the way down.
  expect(downNumbers.some(value => value > 21 && value < 57)).toBe(true)
  expect(downNumbers.every((value, index) => index === 0 || value <= downNumbers[index - 1] + 0.001)).toBe(true)
  // Interim counters keep the endpoints' hundredths: they start at the displayed 58,33 %, never
  // overshoot and never increase on the way down.
  const counters = down.map(sample => parseFloat(sample.text.replace(',', '.'))).filter(Number.isFinite)
  expect(counters.some(value => value > 20 && value < 58.33 && !Number.isInteger(value))).toBe(true)
  expect(counters.every(value => value >= 20 && value <= 58.33)).toBe(true)
  expect(counters.every((value, index) => index === 0 || value <= counters[index - 1])).toBe(true)
  expect(down.some(sample => sample.transform !== 'none')).toBe(true) // White moves down to its new rank.
  expect(down.at(-1)!.transform).toBe('none')
  // The exact value is always the accessible one, and the rank changed.
  await expect(page.getByRole('list', { name: 'Siegrate nach Manafarbe' }).getByRole('listitem').last()).toHaveAttribute('data-color', 'W')

  // Interrupt: rise towards 90 %, then return to 4 while the fill is still moving.
  await page.evaluate(() => { (window as unknown as { whiteSamples: unknown[] }).whiteSamples.length = 0 })
  const fill = white(page).locator('[data-rate-fill]')
  await page.getByRole('radio', { name: '2' }).check()
  await expect.poll(async () => parseFloat((await fill.getAttribute('style'))!.replace('width:', '')), { intervals: [10] }).toBeGreaterThan(30)
  await page.getByRole('radio', { name: '4' }).check()
  await expect(white(page).locator('[data-rate-counter]')).toHaveText('20 %')
  await expect(fill).toHaveAttribute('style', /width: 20%/)
  const turn = (await whiteSamples(page)).map(sample => parseFloat(sample.width)).filter(Number.isFinite)
  // Continued from the painted value: it never reached 90 % and never restarted from an empty fill.
  expect(Math.max(...turn)).toBeGreaterThan(30)
  expect(Math.max(...turn)).toBeLessThan(89)
  expect(Math.min(...turn)).toBeGreaterThanOrEqual(19.99)
  expect(reads).toEqual([])
  expect(errors).toEqual([])
})

test('a row entering mid-fill keeps counting from its displayed counter when interrupted', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const errors = await serveMana(page)
  await page.goto(`${base}/reports/mana-colors`)
  const red = page.locator('[data-color="R"]')
  await expect(red.locator('[data-rate-counter]')).toHaveText('30 %')
  await page.getByRole('radio', { name: '5' }).check()
  await expect(red).toHaveCount(0)
  await page.evaluate(() => {
    const counters: string[] = []
    Object.assign(window, { redCounters: counters })
    const sample = () => {
      const counter = document.querySelector('[data-color="R"] [data-rate-counter]')
      if (counter) counters.push(counter.textContent!)
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  // Red was not visible: it enters with its exact counter while the fill starts empty.
  await page.getByRole('radio', { name: '3' }).check()
  await expect(red.locator('[data-rate-counter]')).toHaveText('20 %')
  const fill = red.locator('[data-rate-fill]')
  await expect.poll(async () => parseFloat((await fill.getAttribute('style'))!.replace('width:', '')), { intervals: [10] }).toBeGreaterThan(2)
  expect(parseFloat((await fill.getAttribute('style'))!.replace('width:', ''))).toBeLessThan(20)
  await page.getByRole('radio', { name: '6' }).check()
  await expect(red.locator('[data-rate-counter]')).toHaveText('90 %')
  const counters = (await page.evaluate(() => (window as unknown as { redCounters: string[] }).redCounters)).map(text => parseFloat(text.replace(',', '.')))
  // The counter continues from the 20 % on screen, never dropping back to the fill's 0 %.
  expect(counters.length).toBeGreaterThan(2)
  expect(Math.min(...counters)).toBeGreaterThanOrEqual(20)
  expect(counters.every((value, index) => index === 0 || value >= counters[index - 1])).toBe(true)
  expect(errors).toEqual([])
})

test('starting seats animate to the values of the table size that takes their place', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const errors = await serve(page)
  await page.goto(`${base}/reports/starting-seats`)
  // Alle shows 3 and 4 players; the first seat of the first section shows 41,67 % (5 of 12).
  const firstSeat = page.getByRole('list', { name: /Startplätze bei/ }).first().getByRole('listitem').first()
  await expect(firstSeat.locator('[data-rate-counter]')).toHaveText('41,67 %')
  await page.evaluate(() => {
    const widths: number[] = []
    Object.assign(window, { seatWidths: widths })
    const sample = () => {
      const fill = document.querySelector<HTMLElement>('ul[aria-label^="Startplätze bei"] li [data-rate-fill]')
      if (fill) widths.push(parseFloat(fill.style.height)) // Upright channels fill upwards (#496).
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  await page.getByRole('radio', { name: '4' }).check()
  await expect(page.getByRole('heading', { name: '4 Spieler · 28 Partien' })).toBeVisible()
  await expect(firstSeat.locator('[data-rate-counter]')).toHaveText('32,14 %')
  const widths = await page.evaluate(() => (window as unknown as { seatWidths: number[] }).seatWidths)
  // The first seat moves from 41,67 % to 32,14 % through intermediate values, never from empty.
  expect(widths.some(value => value > 33 && value < 41)).toBe(true)
  expect(Math.min(...widths)).toBeGreaterThan(32)
  expect(errors).toEqual([])
})

for (const [mode, media] of [['reduced motion', { reducedMotion: 'reduce' }], ['forced colours', { forcedColors: 'active' }]] as const)
test(`${mode} shows the final values and order at once, without bubbles`, async ({ page }) => {
  await page.emulateMedia(media)
  await page.setViewportSize({ width: 390, height: 844 })
  const errors = await serveMana(page)
  await page.goto(`${base}/reports/mana-colors`)
  await expect(white(page).locator('[data-rate-counter]')).toHaveText('58,33 %')
  await expect(white(page).locator('[data-rate-fill] i').first()).toBeHidden()
  await recordWhite(page)
  await page.getByRole('radio', { name: '4' }).check()
  await expect(white(page).locator('[data-rate-counter]')).toHaveText('20 %')
  await page.waitForTimeout(200)
  const samples = await whiteSamples(page)
  expect(samples.every(sample => sample.transform === 'none')).toBe(true)
  // Only the old and the new final values were ever painted.
  expect(new Set(samples.map(sample => sample.width))).toEqual(new Set(['58.33%', '20%']))
  expect(errors).toEqual([])
})

// #446: bronze plates for the landing teasers, the overview spotlight, the chooser and the four reports.
const luminance = ([r, g, b]: number[]) => [r, g, b].map(value => { const v = value / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  .reduce((sum, v, index) => sum + v * [0.2126, 0.7152, 0.0722][index], 0)
const rgb = (css: string) => css.match(/\d+/g)!.slice(0, 3).map(Number)
const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
/**
 * Darkest and lightest luminance of a plate's bare field (content hidden, shadowed field edges cropped).
 * With `keep`, that element (a hovered link or button) keeps painting its own background; only
 * its content is hidden.
 */
async function fieldExtremes(page: Page, plate: Locator, keep?: Locator) {
  const field = plate.locator('[data-bronze-field]')
  const kept = keep ? await keep.elementHandle() : null
  // Hide the content and fixed overlays (the bottom navigation) so only the bare bronze is captured.
  const toggle = (hidden: boolean) => field.evaluate((el, [hide, keeper]) => {
    const fixed = Array.from(document.querySelectorAll<HTMLElement>('body *')).filter(node => getComputedStyle(node).position === 'fixed')
    const content = Array.from(el.querySelectorAll<HTMLElement>('*')).filter(node => !(keeper && node.contains(keeper as Node)))
    for (const node of [...content, ...fixed]) node.style.visibility = hide ? 'hidden' : ''
    // Around a kept element: no text, engraved lines or (collapsed table) borders, only its own background.
    if (hide) el.insertAdjacentHTML('afterbegin', '<style data-measuring>[data-bronze-field] * { color: transparent !important; text-shadow: none !important; border-color: transparent !important; box-shadow: none !important }</style>')
    else el.querySelector('style[data-measuring]')?.remove()
  }, [hidden, kept] as const)
  await toggle(true)
  const shot = await field.screenshot()
  await toggle(false)
  return page.evaluate(async png => {
    const image = new Image(); image.src = `data:image/png;base64,${png}`; await image.decode()
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height
    const context = canvas.getContext('2d')!; context.drawImage(image, 0, 0)
    // Crop the field's shadowed edges, where no text sits.
    const data = context.getImageData(6, 6, canvas.width - 12, canvas.height - 12).data
    const linear = (value: number) => { const v = value / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
    let min = 1, max = 0
    for (let i = 0; i < data.length; i += 4) {
      const value = 0.2126 * linear(data[i]) + 0.7152 * linear(data[i + 1]) + 0.0722 * linear(data[i + 2])
      min = Math.min(min, value); max = Math.max(max, value)
    }
    return { min, max }
  }, shot.toString('base64'))
}

/**
 * Lowest contrast, line by line, between a channel's fill and the groove beside its leading edge (bubbles
 * hidden): row by row for a lying channel, column by column above the fill of an upright one (#496).
 */
async function fillEdgeRatio(page: Page, channel: Locator) {
  if (await channel.getAttribute('data-rate-channel') === 'upright') return uprightFillEdgeRatio(page, channel)
  // Hide the bubbles and fixed overlays (the bottom navigation), which a screenshot would include.
  const toggle = (hidden: boolean) => channel.evaluate((el, hide) => {
    const fixed = Array.from(document.querySelectorAll<HTMLElement>('body *')).filter(node => getComputedStyle(node).position === 'fixed')
    for (const node of [...Array.from(el.querySelectorAll<HTMLElement>('[data-rate-fill] i')), ...fixed]) node.style.visibility = hide ? 'hidden' : ''
  }, hidden)
  const width = await channel.locator('[data-rate-fill]').evaluate(el => el.getBoundingClientRect().width)
  await toggle(true)
  const shot = await channel.screenshot()
  await toggle(false)
  return page.evaluate(async ({ png, width }) => {
    const image = new Image(); image.src = `data:image/png;base64,${png}`; await image.decode()
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height
    const context = canvas.getContext('2d')!; context.drawImage(image, 0, 0)
    const linear = (value: number) => { const v = value / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
    const at = (x: number, y: number) => { const [r, g, b] = context.getImageData(x, y, 1, 1).data; return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b) }
    // The fill's middle against the groove 3px past its rounded end, on every pixel row inside the 1px border.
    const scale = devicePixelRatio
    const fill = Math.round((1 + width / 2) * scale), groove = Math.round((1 + width + 3) * scale)
    let min = Infinity
    for (let y = 2 * scale; y < image.height - 2 * scale; y++) {
      const a = at(fill, y), b = at(groove, y)
      min = Math.min(min, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05))
    }
    return min
  }, { png: shot.toString('base64'), width })
}

async function uprightFillEdgeRatio(page: Page, channel: Locator) {
  const toggle = (hidden: boolean) => channel.evaluate((el, hide) => {
    const fixed = Array.from(document.querySelectorAll<HTMLElement>('body *')).filter(node => getComputedStyle(node).position === 'fixed')
    for (const node of [...Array.from(el.querySelectorAll<HTMLElement>('[data-rate-fill] i')), ...fixed]) node.style.visibility = hide ? 'hidden' : ''
  }, hidden)
  const height = await channel.locator('[data-rate-fill]').evaluate(el => el.getBoundingClientRect().height)
  await toggle(true)
  const shot = await channel.screenshot()
  await toggle(false)
  return page.evaluate(async ({ png, height }) => {
    const image = new Image(); image.src = `data:image/png;base64,${png}`; await image.decode()
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height
    const context = canvas.getContext('2d')!; context.drawImage(image, 0, 0)
    const linear = (value: number) => { const v = value / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
    const at = (x: number, y: number) => { const [r, g, b] = context.getImageData(x, y, 1, 1).data; return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b) }
    // The fill's middle against the groove 3px above its rounded end, on every pixel column inside the 1px border.
    const scale = devicePixelRatio, bottom = image.height - scale
    const fill = Math.round(bottom - (height / 2) * scale), groove = Math.round(bottom - (height + 3) * scale)
    let min = Infinity
    for (let x = 2 * scale; x < image.width - 2 * scale; x++) {
      const a = at(x, fill), b = at(x, groove)
      min = Math.min(min, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05))
    }
    return min
  }, { png: shot.toString('base64'), height })
}

/** `MTG_MEASURE=1` prints every measured plate (at rest and hovered) and fill edge for the theme guidance. */
const measure = (line: string) => { if (process.env.MTG_MEASURE) console.log(line) }
// The engraved inks of `bronzeTheme` (`ink`, `inkSecondary`); the landing test checks that the plates render them.
const ink = luminance([20, 10, 4])
const secondary = luminance([24, 13, 6])
const plates = (page: Page) => page.locator('[data-bronze-plate]')

/**
 * Engraved ink on a plate, against the darkest and lightest pixel of its bare field, at rest and,
 * with `hover`, with that link or button hovered. The hover sheen is light and translucent: it
 * brightens the bronze and so never lowers the ink's contrast.
 */
async function engravedOn(page: Page, name: string, plate: Locator, hover?: Locator) {
  const rest = await fieldExtremes(page, plate)
  measure(`${name}: darkest ${rest.min.toFixed(4)}, lightest ${rest.max.toFixed(4)}`)
  const extremes = [rest]
  if (hover) {
    const before = await hover.evaluate(el => getComputedStyle(el).backgroundColor)
    await hover.hover()
    await expect.poll(() => hover.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe(before)
    await page.waitForTimeout(200) // The sheen fades in over 150 ms.
    const lit = await fieldExtremes(page, plate, hover)
    measure(`${name}, hovered: darkest ${lit.min.toFixed(4)}, lightest ${lit.max.toFixed(4)}`)
    expect(lit.min).toBeGreaterThanOrEqual(rest.min)
    await page.mouse.move(0, 0)
    extremes.push(lit)
  }
  for (const { min, max } of extremes) {
    expect(ratio(min, ink)).toBeGreaterThanOrEqual(4.5)
    expect(ratio(min, secondary)).toBeGreaterThanOrEqual(4.5)
    expect(max).toBeLessThan(0.6) // Matte: no bright specular highlight.
  }
}

test('bronze plates hold the landing teasers and the chooser, with AA ink at rest and on hover', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const errors = await serve(page)
  await page.goto(base)
  await expect(plates(page)).toHaveCount(3)
  const players = plates(page).first()
  await expect(players.getByRole('link', { name: 'Gesamtsiegquote pro Spieler' })).toBeVisible()
  expect(rgb(await players.getByRole('heading', { level: 4 }).evaluate(el => getComputedStyle(el).color))).toEqual([20, 10, 4])
  expect(rgb(await players.getByText('24 Spiele · 10 Siege').evaluate(el => getComputedStyle(el).color))).toEqual([24, 13, 6])
  for (const [index, plate] of (await plates(page).all()).entries()) await engravedOn(page, `landing ${index + 1}`, plate, plate.getByRole('link'))
  // Keyboard focus is a dark outline inside the plate.
  const link = players.getByRole('link')
  await link.focus()
  await expect(link).toHaveCSS('outline-style', 'solid')
  expect(luminance(rgb(await link.evaluate(el => getComputedStyle(el).outlineColor)))).toBeLessThan(0.02)

  await page.getByRole('link', { name: 'Alle Statistiken anzeigen' }).click()
  await expect(page.getByRole('heading', { name: 'Alle Statistiken' })).toBeVisible()
  await expect(plates(page)).toHaveCount(3)
  for (const [index, plate] of (await plates(page).all()).entries()) await engravedOn(page, `chooser ${index + 1}`, plate, plate.getByRole('button'))
  await page.getByRole('button', { name: 'Gruppe' }).click()
  const category = plates(page).nth(2)
  await expect(category.getByRole('link')).toHaveCount(3)
  await engravedOn(page, 'chooser, expanded', category, category.getByRole('link').first())
  expect(errors).toEqual([])
})

test('each phone report is one bronze plate with engraved entry lines; every fill stands off its groove', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const errors = await serve(page)
  // One plate per report (#495), its entries separated by engraved lines. Every fill keeps
  // 3:1 against the groove beside it along its whole height, shaded lower part included.
  const phone = { players: 'Spielerstatistiken', decks: 'Deckstatistiken', 'starting-seats': null, 'mana-colors': 'Siegrate nach Manafarbe' }
  for (const [name, list] of Object.entries(phone)) {
    await page.goto(`${base}/reports/${name}`)
    await expect(page.locator('[data-rate-channel]').first()).toBeVisible()
    await expect(plates(page)).toHaveCount(1)
    if (list) {
      const entries = plates(page).getByRole('list', { name: list }).getByRole('listitem')
      const lines = await entries.evaluateAll(rows => rows.map(row => getComputedStyle(row).borderTopStyle))
      expect(lines).toEqual(lines.map((_, index) => index === 0 ? 'none' : 'solid'))
    }
    const disclosure = plates(page).getByRole('button', { name: /^Kennung anzeigen/ }).first()
    await engravedOn(page, name, plates(page).first(), await disclosure.count() ? disclosure : undefined)
    // The sort controls in the plate head (#496): engraved ink, AA at rest and with the direction button hovered.
    const direction = plates(page).getByRole('button', { name: /^Reihenfolge/ })
    if (await direction.count()) {
      expect(luminance(rgb(await plates(page).getByLabel('Sortieren nach').evaluate(el => getComputedStyle(el).color)))).toBeLessThan(0.02)
      await engravedOn(page, `${name} sort`, plates(page).first(), direction)
    }
    for (const channel of await page.locator('[data-rate-channel]').all()) {
      const width = parseFloat((await channel.locator('[data-rate-fill]').getAttribute('style'))!.match(/[\d.]+/)![0])
      if (width < 3 || width > 90) continue // Too little fill, or too little groove beside it, to sample.
      const edge = await fillEdgeRatio(page, channel)
      measure(`${name} fill at ${width}%: ${edge.toFixed(2)}:1`)
      expect(edge).toBeGreaterThanOrEqual(3)
    }
  }
  await expect(plates(page).locator('[data-color]')).toHaveCount(6)
  expect(errors).toEqual([])
})

const seatSections = (page: Page) => page.locator('section[aria-labelledby^="seat-section-"]')
const edges = (section: Locator) => section.evaluate(el => {
  const style = getComputedStyle(el)
  return { top: style.borderTopStyle, left: style.borderLeftStyle, topWidth: style.borderTopWidth, color: style.borderTopColor }
})

for (const [mode, media] of [['default colours', {}], ['forced colours', { forcedColors: 'active' }]] as const)
test(`starting-seat sections share one plate, separated by a double engraving, in ${mode} (#495)`, async ({ page }) => {
  await page.emulateMedia(media)
  const errors = await serve(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${base}/reports/starting-seats`)
  await expect(seatSections(page)).toHaveCount(2)
  await expect(plates(page)).toHaveCount(1)
  await expect(plates(page).locator('section')).toHaveCount(2)
  // Phone: stacked sections, a horizontal double engraving above the second; seats below single lines.
  expect(await edges(seatSections(page).first())).toMatchObject({ top: 'none', left: 'none' })
  const stacked = await edges(seatSections(page).nth(1))
  expect(stacked).toMatchObject({ top: 'double', left: 'none', topWidth: '4px' })
  expect(stacked.color).not.toBe('rgba(0, 0, 0, 0)')
  // The seats of a section stand side by side as upright channels (#496).
  const seats = await Promise.all((await seatSections(page).nth(1).getByRole('listitem').all()).map(seat => seat.boundingBox()))
  expect(new Set(seats.map(box => Math.round(box!.y))).size).toBe(1)
  expect(seats.every((box, index) => index === 0 || box!.x > seats[index - 1]!.x + seats[index - 1]!.width - 1)).toBe(true)
  // Desktop: two columns inside the one plate, a vertical double engraving between them.
  await page.setViewportSize({ width: 1280, height: 900 })
  await expect.poll(() => edges(seatSections(page).nth(1))).toMatchObject({ top: 'none', left: 'double' })
  const [left, right] = await Promise.all([0, 1].map(index => seatSections(page).nth(index).boundingBox()))
  expect(Math.round(left!.y)).toBe(Math.round(right!.y))
  expect(errors).toEqual([])
})

test('bronze plates hold the desktop tables and the overview spotlight, with AA ink at rest and on hover', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const errors = await serve(page)
  // Each sortable table sits on one plate, its sort buttons in dark ink with a dark focus outline.
  for (const [name, table] of [['players', 'Spielerstatistiken'], ['decks', 'Deckstatistiken']]) {
    await page.goto(`${base}/reports/${name}`)
    await expect(plates(page)).toHaveCount(1)
    await expect(plates(page).getByRole('table', { name: table })).toBeVisible()
    const sort = plates(page).getByRole('button', { name: 'Siege' })
    await sort.focus()
    await expect(sort).toHaveCSS('outline-style', 'solid')
    expect(luminance(rgb(await sort.evaluate(el => getComputedStyle(el).color)))).toBeLessThan(0.02)
    await sort.blur()
    await engravedOn(page, `${name} table`, plates(page).first(), sort)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/playgroups/${group.id}`)
  await expect(plates(page)).toHaveCount(1)
  await expect(plates(page).getByRole('listitem')).toHaveCount(3) // The three best players.
  await engravedOn(page, 'spotlight', plates(page).first(), plates(page).getByRole('link'))
  expect(errors).toEqual([])
})

test('the plates\' buttons answer like bronze: immediate under reduced motion, sunk while pressed (#446)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const errors = await serve(page)
  const immediate = (button: Locator) => button.evaluate(el => getComputedStyle(el).transitionDuration.split(',').every(duration => parseFloat(duration) === 0))
  const pressed = async (button: Locator) => {
    await button.hover()
    await page.mouse.down()
    const shadow = await button.evaluate(el => getComputedStyle(el).boxShadow)
    await page.mouse.up()
    return shadow
  }
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(`${base}/reports/players`)
  const sort = page.getByRole('button', { name: 'Siege' })
  expect(await immediate(sort)).toBe(true)
  expect(await pressed(sort)).toContain('inset')
  await page.setViewportSize({ width: 390, height: 844 })
  // The phone cards replace the table; read the settled card button, not one mid-switch.
  await expect(page.getByRole('table')).toHaveCount(0)
  const disclosure = page.getByRole('listitem').getByRole('button', { name: /^Kennung anzeigen/ }).first()
  await expect.poll(() => immediate(disclosure)).toBe(true)
  expect(await pressed(disclosure)).toContain('inset')
  // The direction button in the plate head answers the same way (#496).
  const direction = page.getByRole('button', { name: /^Reihenfolge/ })
  expect(await immediate(direction)).toBe(true)
  expect(await pressed(direction)).toContain('inset')
  // Without reduced motion the hover sheen still fades in briefly.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  expect(await immediate(disclosure)).toBe(false)
  expect(errors).toEqual([])
})

/**
 * Serves player and deck rows that change their order at four players (#495): the players' games
 * and the decks' win rates are reversed, so every row crosses others on its way to its new place.
 */
async function serveReordered(page: Page) {
  const errors = await serve(page)
  const most = Math.max(...stats.players.map(row => row.games)) + 1
  const reordered = { ...stats, startPositions: stats.startPositions.filter(section => section.playerCount === 4),
    players: stats.players.map(row => ({ ...row, games: most - row.games, wins: 0, winRatePercent: 0 })),
    decks: stats.decks.map(row => ({ ...row, wins: row.games - row.wins, winRatePercent: rate(row.games - row.wins, row.games) })) }
  await page.route(url => url.pathname.endsWith('/statistics') && url.searchParams.get('playerCount') === '4', route => route.fulfill({ json: reordered }))
  return errors
}

// #446, #495: rows on a shared plate (the Mana list, the phone player and deck lists) occlude each
// other while they cross.
for (const [report, list, serveReport] of [['mana-colors', 'Siegrate nach Manafarbe', serveMana], ['players', 'Spielerstatistiken', serveReordered],
  ['decks', 'Deckstatistiken', serveReordered]] as const)
test(`crossing ${report} rows occlude each other: the moving row carries an opaque copy of the plate`, async ({ page }) => {
  // Tall enough that the whole list stays clear of the bottom navigation, and no taller: WebKit paints more slowly the
  // taller the window is.
  await page.setViewportSize({ width: 390, height: 1400 })
  const errors = await serveReport(page)
  await page.goto(`${base}/reports/${report}`)
  // #592: headless WebKit needs up to seconds per frame to paint the stone wall and its firelight, and a move always takes
  // 20 frames under load (`startBoundedFrameClock`). The wall lies behind the plate under test, so it is left out here.
  await page.addStyleTag({ content: ':root { background: #333 !important } [data-stone-firelight] * { display: none !important }' })
  const rows = page.getByRole('list', { name: list }).getByRole('listitem')
  await expect(rows.locator('[data-rate-channel]').first()).toBeVisible()
  const before = await rows.allInnerTexts()
  // On every frame: for each pair of rows that overlap, which row paints on top in the middle of the
  // overlap. Whole rows overlap for most of the move, so slow CI frames still sample crossings.
  await page.evaluate(list => {
    const crossings: { top: boolean; moving: boolean; opaque: boolean }[] = []
    Object.assign(window, { crossings })
    const sample = () => {
      const rows = Array.from(document.querySelectorAll<HTMLElement>(`ul[aria-label="${list}"] > li`))
      const boxes = rows.map(row => row.getBoundingClientRect())
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => {
        const left = Math.max(a.left, b.left), right = Math.min(a.right, b.right), top = Math.max(a.top, b.top), bottom = Math.min(a.bottom, b.bottom)
        if (right - left < 1 || bottom - top < 1) return
        const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2)
        if (!hit?.closest('[data-bronze-plate]')) return // Outside the plate's clipped field.
        const row = rows.find(candidate => candidate.contains(hit))
        crossings.push({ top: row !== undefined, moving: row?.hasAttribute('data-moving') ?? false,
          opaque: row ? getComputedStyle(row).backgroundImage.includes('svg') && getComputedStyle(row).backgroundColor !== 'rgba(0, 0, 0, 0)' : false })
      }))
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  }, list)
  await page.getByRole('radio', { name: '4' }).check()
  await expect.poll(() => rows.allInnerTexts()).not.toEqual(before)
  await expect.poll(() => rows.evaluateAll(items => items.reduce((sum, row) => sum + row.getAnimations().length, 0))).toBe(0)
  const crossings = await page.evaluate(() => (window as unknown as { crossings: { top: boolean; moving: boolean; opaque: boolean }[] }).crossings)
  expect(crossings.length).toBeGreaterThan(0) // Rows pass each other on their way to their new places.
  expect(crossings.every(crossing => crossing.top && crossing.moving && crossing.opaque)).toBe(true)
  // At rest the rows are transparent again and share the plate's texture.
  for (const row of await rows.all()) {
    await expect(row).not.toHaveAttribute('data-moving')
    expect(await row.evaluate(el => getComputedStyle(el).backgroundImage)).toBe('none')
  }
  expect(errors).toEqual([])
})

for (const width of [320, 390]) test(`an unbroken long playgroup name wraps without page overflow at ${width}px (#449)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 })
  const errors = await serve(page)
  const name = 'Donnerstagsrunde'.repeat(4) // 64 letters without a break opportunity.
  // Registered after serve(), so this route answers the group read first.
  await page.route(`**/api/groups/${group.id}`, route => route.fulfill({ json: { ...group, name } }))
  await page.goto(base)
  const title = page.getByRole('heading', { name, level: 2 })
  await expect(title).toBeVisible()
  expect((await title.boundingBox())!.height).toBeGreaterThan(60) // The overlong word wraps inside its line.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expectNoMidWordBreaks(page, [name]) // Only the overlong name may break; the fixed interface text stays whole.
  expect(errors).toEqual([])
})

// #496: six seats stand side by side at 320px; a seat without observations is a hatched, empty channel.
for (const [mode, media] of [['default colours', {}], ['forced colours', { forcedColors: 'active' }]] as const)
test(`six upright seats fit at 320px and an unobserved seat stays distinct from 0 %, in ${mode}`, async ({ page }) => {
  await page.emulateMedia(media)
  await page.setViewportSize({ width: 320, height: 844 })
  const errors = await serve(page)
  const six = { playerCount: 6, seats: [[6, 1], [6, 0], [6, 1], [0, 0], [6, 4], [0, 0]]
    .map(([games, wins], index) => ({ startPosition: index + 1, games, wins, winRatePercent: games ? rate(wins, games) : null })) }
  await page.route(url => url.pathname.endsWith('/statistics') && url.searchParams.get('playerCount') === '6', route => route.fulfill({ json: { ...stats, startPositions: [six] } }))
  await page.goto(`${base}/reports/starting-seats`)
  await page.getByRole('radio', { name: '6' }).check()
  const seats = page.getByRole('list', { name: 'Startplätze bei 6 Spielern' }).getByRole('listitem')
  await expect(seats).toHaveCount(6)
  // The exact rates; the decorative counters settle at the end of the filter change's motion.
  await expect(seats.nth(0)).toContainText('16,67 %')
  await expect(seats.nth(0).locator('[data-rate-counter]')).toHaveText('16,67 %')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  // Side by side, and every column's text stays inside its own column.
  const boxes = await Promise.all((await seats.all()).map(seat => seat.boundingBox()))
  expect(new Set(boxes.map(box => Math.round(box!.y))).size).toBe(1)
  for (const seat of await seats.all()) {
    expect(await seat.evaluate(el => Array.from(el.children).every(child => child.scrollWidth <= el.clientWidth + 1))).toBe(true)
  }
  await expectNoMidWordBreaks(page)
  // Measured 0 % has an empty groove; no observation has the dashed, hatched channel, "–" and full accessible text.
  await expect(seats.nth(1).locator('[data-rate-channel="upright"]')).toHaveCount(1)
  await expect(seats.nth(3).locator('[data-rate-channel]')).toHaveCount(0)
  const empty = seats.nth(3).locator('[data-unobserved-channel]')
  await expect(empty).toBeVisible()
  expect(await empty.evaluate(el => getComputedStyle(el).borderTopStyle)).toBe('dashed')
  await expect(seats.nth(3)).toContainText('–')
  await expect(seats.nth(3)).toContainText('Keine Beobachtung')
  await expect(seats.nth(3).getByText('–')).toHaveAttribute('aria-hidden', 'true')
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/statistics-six-seats-${mode.replace(' ', '-')}-320.png`, fullPage: true })
  expect(errors).toEqual([])
})

// Review of #500: four-digit counts at 320px stay inside their seat columns (they may break after the slash).
test('four-digit seat counts at 320px stay inside their own columns', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 })
  const errors = await serve(page)
  const six = { playerCount: 6, seats: [[6000, 1000], [6000, 999], [6000, 1001], [0, 0], [6000, 2000], [5999, 1999]]
    .map(([games, wins], index) => ({ startPosition: index + 1, games, wins, winRatePercent: games ? rate(wins, games) : null })) }
  await page.route(url => url.pathname.endsWith('/statistics') && url.searchParams.get('playerCount') === '6', route => route.fulfill({ json: { ...stats, startPositions: [six] } }))
  await page.goto(`${base}/reports/starting-seats`)
  await page.getByRole('radio', { name: '6' }).check()
  const seats = page.getByRole('list', { name: 'Startplätze bei 6 Spielern' }).getByRole('listitem')
  await expect(seats.nth(0).locator('[data-rate-counter]')).toHaveText('16,67 %')
  // Every visible text line of a column, counts included, lies within that column's box.
  const outside = await seats.evaluateAll(items => items.flatMap((item, index) => {
    const box = item.getBoundingClientRect()
    const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT)
    const found: string[] = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (getComputedStyle(node.parentElement!).position === 'absolute') continue // Visually hidden text.
      const range = document.createRange(); range.selectNodeContents(node)
      for (const rect of range.getClientRects()) if (rect.width && (rect.left < box.left - 0.5 || rect.right > box.right + 0.5)) found.push(`${index + 1}: ${node.textContent}`)
    }
    return found
  }))
  expect(outside).toEqual([])
  await expect(seats.nth(0).locator('[data-counts]')).toContainText('1000/6000')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expectNoMidWordBreaks(page)
  expect(errors).toEqual([])
})

// Review of #500: the selected column label is never clipped, also just above the width where the controls wrap.
test('the plate-head column picker never clips its selected label, at every phone width', async ({ page }) => {
  const errors = await serve(page)
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto(`${base}/reports/decks`)
  const column = page.getByLabel('Sortieren nach')
  await column.selectOption('name')
  for (let width = 320; width <= 560; width += 4) {
    await page.setViewportSize({ width, height: 844 })
    const fit = await column.evaluate(select => {
      const style = getComputedStyle(select as HTMLSelectElement)
      const probe = document.createElement('span')
      probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${style.font}`
      probe.textContent = (select as HTMLSelectElement).selectedOptions[0].text
      document.body.append(probe)
      const text = probe.getBoundingClientRect().width
      probe.remove()
      // The native arrow takes about 24px inside the padding box.
      return { text, room: select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 24 }
    })
    expect(fit.text, `at ${width}px`).toBeLessThanOrEqual(fit.room)
    for (const control of [column, page.getByRole('button', { name: /^Reihenfolge/ })]) {
      const box = (await control.boundingBox())!
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    }
  }
  expect(errors).toEqual([])
})

// #582: every state of the duration report, reached with the keyboard through the table-size filter.
for (const width of [320, 375, 390, 1280]) test(`duration report states at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 })
  const errors = await serve(page)
  const durations: Record<string, object> = {
    2: { games: 1, measuredGames: 1, medianMillis: 0, averageMillis: 0 },
    3: { games: 12, measuredGames: 0, medianMillis: null, averageMillis: null },
    4: { games: 1200, measuredGames: 1100, medianMillis: 42_900_000, averageMillis: 42_959_999 },
    5: { games: 0, measuredGames: 0, medianMillis: null, averageMillis: null },
    6: { games: 0, measuredGames: 0, medianMillis: null, averageMillis: null },
  }
  await page.route('**/api/groups/*/statistics*', route => {
    const size = new URL(route.request().url()).searchParams.get('playerCount')
    return route.fulfill({ json: size ? { ...stats, duration: durations[size], startPositions: stats.startPositions.filter(section => String(section.playerCount) === size) } : stats })
  })
  await page.goto(`${base}/reports/game-duration`)
  await expect(page.getByText('1 Std. 10 Min.')).toBeVisible()
  await page.getByRole('radio', { name: 'Alle' }).focus()
  for (const [size, text] of [['2', '1 von 1 Spiel'], ['3', 'Noch keine Spieldauer gemessen'], ['4', '1100 von 1200 Spielen'], ['5', 'Keine Spiele mit 5 Spielern vorhanden.']]) {
    await page.keyboard.press('ArrowRight')
    await expectKeyboardRing(page.getByRole('radio', { name: size }))
    await expect(page.getByText(text)).toBeVisible()
    // The plate hides overflowing content, so a cut-off figure would not widen the page.
    const field = page.locator('[data-bronze-field]')
    expect(await field.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    await capture(page, `game-duration-${size}`, width)
  }
  expect(errors).toEqual([])
})
