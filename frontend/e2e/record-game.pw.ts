import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { parchmentDialogsLeft, unrolled } from './animations.ts'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'

// Synthetic, non-sensitive fixtures; every API read and write is intercepted.
const id = (n: number) => `bbbbbbbb-bbbb-4bbb-8bbb-${String(n).padStart(12, '0')}`
const card = (name: string) => ({ name, position: 1, oracleId: id(400), selectionRef: { scryfallCardId: id(300) }, scryfallCardId: id(300),
  canBeSoleCommander: true, requiresChosenColor: false, chosenColor: null, colorIdentity: [], effectiveColorIdentity: [],
  artworkFaceIndex: null, artCropUrl: null, illustrationId: null, artist: null, scryfallUri: null, pairing: { roles: [], partnerWith: [], variants: [] } })
const people = ['Aragorn', 'Gandalf', 'Legolas', 'Gimli']
const commanders = ['Atraxa, Praetors’ Voice', 'Krenko, Mob Boss', 'Marwyn, the Nurturer', 'Magda, Brazen Outlaw']
const decks = ['Superfriends', 'Goblin-Armee', 'Elfensturm', 'Schatzkammer']
const group = { id: id(10), name: 'Die Gefährten', role: 'OWNER', members: [
  ...people.map((username, i) => ({ userId: id(i + 1), username, role: i ? 'MEMBER' : 'OWNER', quickProfile: false })),
  { userId: id(5), username: 'Hairy Zombie', role: 'MEMBER', quickProfile: true },
] }
const deck = (n: number) => ({ id: id(100 + n), name: decks[n - 1], commanders: [card(commanders[n - 1])], colorIdentity: [] })
// Opt-in members 6 and 7 for six-player drag checks (#384); Frodo's card is taller: two Commanders and a Companion.
const extras = [
  { n: 6, username: 'Frodo', deck: { id: id(106), name: 'Auenland', colorIdentity: [], companion: { ...card('Lutri, the Spellchaser'), oracleId: id(403) },
    commanders: [{ ...card('Frodo, Adventurous Hobbit'), oracleId: id(401) }, { ...card('Sam, Loyal Attendant'), position: 2, oracleId: id(402) }] } },
  { n: 7, username: 'Boromir', deck: { id: id(107), name: 'Gondor', colorIdentity: [], commanders: [card('Boromir, Warden of the Tower')] } },
]

async function mockApi(page: Page, fellowship = false, groupName = group.name) {
  const writes: unknown[] = []
  let history: unknown[] = []
  await page.route('**/api/**', async route => {
    if (await fulfillNoOwnershipTransfer(route)) return
    const request = route.request(), path = new URL(request.url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { id: id(1), username: 'Aragorn' } })
    if (path === '/api/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'synthetic' } })
    if (path === `/api/groups/${group.id}`) return route.fulfill({ json: fellowship
      ? { ...group, name: groupName, members: [...group.members, ...extras.map(extra => ({ userId: id(extra.n), username: extra.username, role: 'MEMBER', quickProfile: false }))] }
      : { ...group, name: groupName } })
    const member = path.match(/\/members\/([^/]+)\/decks$/)
    if (member) { const n = Number(member[1].slice(-2)); return route.fulfill({ json: n <= 4 ? [deck(n)] : extras.filter(extra => extra.n === n).map(extra => extra.deck) }) }
    if (path.endsWith('/games/history')) return route.fulfill({ json: { games: history, nextCursor: null } })
    if (path.endsWith('/games') && request.method() === 'POST') {
      const input = request.postDataJSON() as { playedOn: string; result: 'WIN'; alternateWinCon: boolean; participants: { userId: string; deckId: string; startPosition: number; placement?: number }[] }
      writes.push(input)
      const game = { id: id(20), groupId: group.id, creatorId: id(1), recordedAt: '2026-11-06T20:00:00Z', playedOn: input.playedOn, result: input.result,
        alternateWinCon: input.alternateWinCon, winnerUserId: input.participants.find(p => p.placement === 1)!.userId,
        participants: input.participants.map(p => ({ ...p, placement: p.placement ?? null, stillInGame: p.placement === 1 ? true : null,
          username: people[Number(p.userId.slice(-2)) - 1], deck: { ...deck(Number(p.deckId.slice(-1))), archived: false } })) }
      history = [game]
      return route.fulfill({ status: 201, json: game })
    }
    return route.fulfill({ json: [] })
  })
  return writes
}

async function choose(page: Page, slot: number, n: number) {
  await page.getByRole('button', { name: `Spieler ${slot} auswählen` }).click()
  await pick(page, 'Gruppenmitglied auswählen', new RegExp(`^${people[n - 1]} · `))
  await pick(page, 'Deck auswählen', `${commanders[n - 1]} · ${decks[n - 1]}`)
  await expect(page.getByRole('button', { name: `Spieler ${slot} bearbeiten` })).toBeVisible()
  await pickersLeft(page)
}
// #462: chooses in a picker without waiting for its unroll, which these flows do not test.
async function pick(page: Page, picker: string, entry: string | RegExp) {
  const dialog = page.getByRole('dialog', { name: picker })
  await unrolled(dialog)
  await dialog.getByRole('button', { name: entry }).click()
}
// #462: the pickers roll up before they leave; until then their backdrop still takes raw pointer input.
const pickersLeft = parchmentDialogsLeft
async function chooseExtra(page: Page, slot: number, n: 6 | 7) {
  const extra = extras.find(candidate => candidate.n === n)!
  if (slot > 4) await page.getByRole('button', { name: 'Spieler hinzufügen' }).click()
  else await page.getByRole('button', { name: `Spieler ${slot} auswählen` }).click()
  await pick(page, 'Gruppenmitglied auswählen', new RegExp(`^${extra.username} · `))
  await pick(page, 'Deck auswählen', new RegExp(` · ${extra.deck.name}$`))
  await expect(page.getByRole('button', { name: `Spieler ${slot} bearbeiten` })).toBeVisible()
  await pickersLeft(page)
}
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
const overlay = (page: Page) => page.locator('[data-seat-overlay]')
const seat = (page: Page, slot: number) => page.getByRole('region', { name: `Spieler ${slot}` })

for (const { owner, quick, width } of [
  { owner: 'Aragorn', quick: false, width: 320 },
  { owner: 'Hairy Zombie', quick: true, width: 1280 },
]) {
  test.describe(`deck creation for ${owner}`, () => {
    test.use({ isMobile: !quick, hasTouch: !quick, viewport: { width, height: 900 } })

    test('uses the shared deck presentation and preserves the game draft', async ({ page }, info) => {
      await mockApi(page)
      const ownerDecks = quick ? `/api/groups/${group.id}/quick-profiles/${id(5)}/decks` : '/api/decks'
      const commander = { ...card('Commander With A Long Name For Narrow Screens'), pairing: { roles: ['PARTNER'], partnerWith: [], variants: [] } }
      const deckName = 'New game deck'
      let writes = 0
      await page.route('**/api/scryfall/commanders?**', route => route.fulfill({ json: [commander] }))
      await page.route(`**${ownerDecks}`, async route => {
        if (route.request().method() !== 'POST') return route.fallback()
        writes++
        await route.fulfill({ status: 201, json: {
          id: id(111), name: route.request().postDataJSON().name, commanders: [commander],
          colorIdentity: [], everUsed: false, archived: false,
        } })
      })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(`/playgroups/${group.id}/games/new`)
      await expect(page.getByRole('heading', { name: `Spiel erfassen: ${group.name}`, exact: true })).toBeVisible({ timeout: 15_000 })
      await choose(page, 2, 2)
      await page.getByRole('button', { name: 'Spieler 1 auswählen' }).click()
      await pick(page, 'Gruppenmitglied auswählen', new RegExp(`^${owner} · `))
      await pick(page, 'Deck auswählen', /Deck erstellen/)
      await pickersLeft(page)

      const form = page.getByRole('form', { name: 'Deck erstellen' })
      const name = form.getByRole('textbox', { name: 'Deckname' })
      const submit = form.getByRole('button', { name: 'Deck erstellen' })
      const cancel = form.getByRole('button', { name: 'Abbrechen' })
      await expect(page.getByRole('heading', { name: `Deck für ${owner} erstellen` })).toBeVisible()
      await expect(page.locator('[data-wood-backdrop]')).toHaveCount(1)
      await expect(page.locator('[data-stone-backdrop]')).toHaveCount(0)
      await expect(page.locator('[data-parchment-sheet]').getByRole('form', { name: 'Deck erstellen' })).toBeVisible()
      await expect(submit.locator('.wax-caption')).toHaveText('Deck erstellen')
      await expect(submit).toBeDisabled()
      await expect(cancel.locator('.wax-caption')).toHaveText('Abbrechen')

      await cancel.click()
      await expect(page.getByRole('dialog', { name: 'Deck auswählen' })).toBeVisible()
      await pick(page, 'Deck auswählen', /Deck erstellen/)
      await pickersLeft(page)
      await name.fill(deckName)
      await cancel.click()
      const discard = page.getByRole('dialog', { name: 'Änderungen verwerfen?' })
      await expect(discard.getByRole('button', { name: 'Im Editor bleiben' })).toBeFocused()
      await discard.getByRole('button', { name: 'Im Editor bleiben' }).click()
      await pickersLeft(page)
      await expect(name).toHaveValue(deckName)
      expect(writes).toBe(0)

      await form.getByRole('combobox', { name: 'Commander', exact: true }).fill('Commander')
      await form.getByRole('option', { name: commander.name }).click()
      await expect(form.getByRole('button', { name: '+ Zweiten Commander hinzufügen' }).locator('.wax-caption')).toHaveText('Zweiten Commander hinzufügen')
      await expect(form.getByRole('button', { name: '+ Companion hinzufügen' }).locator('.wax-caption')).toHaveText('Companion hinzufügen')
      expect(await noOverflow(page)).toBe(true)
      const screenshots = process.env.MTG_SCREENSHOTS
      if (screenshots) {
        await mkdir(screenshots, { recursive: true })
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.screenshot({ fullPage: true, path: `${screenshots}/${info.project.name}-game-deck-${width}.png` })
      }

      await expect(submit).toBeEnabled()
      await submit.click()
      await expect(seat(page, 1).getByText(commander.name)).toBeVisible()
      await expect(seat(page, 1).getByRole('button', { name: 'Spieler 1 bearbeiten' })).toBeFocused()
      await expect(seat(page, 2).getByText(commanders[1])).toBeVisible()
      expect(writes).toBe(1)
    })
  })
}

// Current preview shift of a slot: the transform the drag applies, not its layout position.
const slotShift = (page: Page, slot: number) => seat(page, slot).evaluate(card => new DOMMatrixReadOnly(getComputedStyle(card.parentElement!).transform).m42)
// Edge scrolling speed depends on rendered frames, which are slow and uneven on CI WebKit: wait for the preview
// to reach the target instead of guessing when scrolling has stopped.
const reached = (page: Page, slot: number, sign: 1 | -1) =>
  expect.poll(async () => Math.sign(await slotShift(page, slot)), { timeout: 30_000 }).toBe(sign)
// Drags a grip to the first card's top edge, or into the top edge band when that card is scrolled away,
// and holds it until the first card makes room for the held card.
async function settled(page: Page) {
  let previous = NaN
  await expect.poll(async () => { const now = await page.evaluate(() => scrollY); const stable = now === previous; previous = now; return stable }, { intervals: [150] }).toBe(true)
}
async function dragToTop(page: Page, player: string) {
  // Focus restoration after a picker can still be scrolling the page: measure only once it rests.
  await settled(page)
  // A preceding edge-scrolled drop can leave the grip at or below the viewport's bottom edge, where a press
  // misses the page and no drag starts (#399). Bring it into view and measure once the page rests again.
  const handle = page.getByRole('button', { name: `${player} verschieben` })
  await handle.evaluate(element => element.scrollIntoView({ block: 'center' }))
  await settled(page)
  const grip = (await handle.boundingBox())!
  expect(grip.y + grip.height / 2).toBeLessThan(page.viewportSize()!.height)
  const x = grip.x + grip.width / 2
  const y = Math.max(30, (await seat(page, 1).boundingBox())!.y + 4)
  await page.mouse.move(x, grip.y + grip.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, y, { steps: 12 })
  await reached(page, 1, 1)
  await page.mouse.up()
}

for (const width of [320, 390, 1280]) {
  test(`records a game end to end at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 })
    const directory = process.env.MTG_SCREENSHOTS ?? info.outputPath('screenshots')
    await mkdir(directory, { recursive: true })
    const shot = (name: string) => page.screenshot({ path: `${directory}/record-${width}-${name}.png`, fullPage: true })
    const writes = await mockApi(page)
    await page.goto(`/playgroups/${group.id}/games/new`)
    // This can be the first test in a freshly started browser (burn-in); CI WebKit's cold first render can take
    // more than 5s (see parchment-controls and wood-inlay), so the bootstrap gets its own budget.
    await expect(page.getByRole('heading', { name: `Spiel erfassen: ${group.name}`, exact: true })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('region', { name: /^Spieler \d$/ })).toHaveCount(4)
    expect(await noOverflow(page)).toBe(true)
    await shot('empty')

    await page.getByRole('button', { name: 'Spieler 1 auswählen' }).click()
    await expect(page.getByRole('dialog', { name: 'Gruppenmitglied auswählen' }).getByRole('button', { name: 'Hairy Zombie · Schnellprofil' })).toBeVisible()
    expect(await noOverflow(page)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Spieler 1 auswählen' })).toBeFocused()

    for (const n of [1, 2, 3, 4]) await choose(page, n, n)
    // Pointer drag on the left grip moves Gimli to the first seat on drop (edge-scrolling where needed), without expanding cards.
    await dragToTop(page, 'Gimli')
    await expect(page.getByRole('region', { name: 'Spieler 1' }).getByRole('heading', { name: 'Gimli' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mitglied ändern' })).toHaveCount(0)
    await expect(page.getByRole('menu')).toHaveCount(0)

    await page.getByRole('button', { name: 'Legolas: Sieger des Spiels' }).click()
    await page.getByLabel('Ergebnis für Gandalf').selectOption('2')
    await shot('win')
    await page.getByRole('button', { name: 'Spiel speichern' }).click()
    await expect(page.getByRole('dialog', { name: 'Fehlende Platzierungen' })).toBeVisible()
    expect(await noOverflow(page)).toBe(true)
    await shot('partial')
    await page.getByRole('button', { name: 'Spiel ohne Platzierungen speichern' }).click()

    const panel = page.getByRole('region', { name: 'Spiel erfolgreich gespeichert' })
    await expect(panel).toBeVisible()
    await expect(page.getByRole('link', { name: /^Spieldetails: Legolas/ })).toBeVisible()
    expect(await noOverflow(page)).toBe(true)
    await shot('success')
    expect(writes).toHaveLength(1)
    const [write] = writes as { playedOn: string; participants: { userId: string; startPosition: number; placement?: number }[] }[]
    expect(write.playedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(write.participants.map(p => [people[Number(p.userId.slice(-2)) - 1], p.startPosition, p.placement ?? null]))
      .toEqual([['Gimli', 1, null], ['Aragorn', 2, null], ['Gandalf', 3, null], ['Legolas', 4, 1]])

    await panel.getByRole('button', { name: 'Noch ein Spiel – gleiche Spieler' }).click()
    await expect(page.getByRole('heading', { name: `Spiel erfassen: ${group.name}`, exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Spieler 1' }).getByRole('heading', { name: 'Aragorn' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Deck auswählen' })).toHaveCount(4)
    expect(await noOverflow(page)).toBe(true)
  })
}

for (const width of [320, 1280]) {
  test.describe(`saved game at ${width}px`, () => {
    test.use({ isMobile: width === 320, hasTouch: width === 320, viewport: { width, height: 900 } })

    test('shows the parchment confirmation and keeps its controls usable', async ({ page, browserName }, info) => {
      const longName = 'Donnerstagsrunde der legendären Commander aus dem ganzen Auenland'
      const gamesPath = `/playgroups/${group.id}/games`
      await mockApi(page, false, longName)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(`${gamesPath}/new`)
      await expect(page.getByRole('form', { name: 'Spiel erfassen' })).toBeVisible({ timeout: 15_000 })
      await choose(page, 1, 1)
      await choose(page, 2, 2)
      await page.getByRole('button', { name: 'Aragorn: Sieger des Spiels' }).click()
      await page.getByRole('button', { name: 'Spiel speichern' }).click()

      const panel = page.getByRole('region', { name: 'Spiel erfolgreich gespeichert' })
      const close = panel.getByRole('button', { name: 'Hinweis schließen' })
      const repeat = panel.getByRole('button', { name: 'Noch ein Spiel – gleiche Spieler' })
      const caption = repeat.locator('.wax-caption')
      await expect(panel.getByRole('status')).toContainText('Deine Partie ist jetzt in der Spielehistorie dieser Playgroup sichtbar.')
      await expect(panel.getByRole('button', { name: 'Zur Playgroup-Übersicht' })).toHaveCount(0)
      const history = page.getByRole('link', { name: /^Spieldetails: Aragorn/ })
      await expect(history).toBeVisible()
      expect((await panel.boundingBox())!.y).toBeLessThan((await history.boundingBox())!.y)
      expect(await noOverflow(page)).toBe(true)
      expect(await panel.evaluate(element => getComputedStyle(element, '::before').backgroundImage)).toContain('url(')
      await expect(repeat.locator('.wax-seal')).toHaveCSS('width', '80px')
      await expect(caption).toHaveText('Noch ein Spiel – gleiche Spieler')
      expect(await caption.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
      for (const control of [close, repeat]) {
        const target = (await control.boundingBox())!
        expect(target.width).toBeGreaterThanOrEqual(44)
        expect(target.height).toBeGreaterThanOrEqual(44)
      }

      const directory = process.env.MTG_SCREENSHOTS
      if (directory) await mkdir(directory, { recursive: true })
      const capture = async (name: string) => {
        const path = directory ? `${directory}/${name}.png` : info.outputPath(`${name}.png`)
        await panel.evaluate(element => element.scrollIntoView({ block: 'center' }))
        await page.screenshot({ path, fullPage: true })
        await info.attach(name, { path, contentType: 'image/png' })
      }
      await capture(`${browserName}-saved-game-${width}`)

      if (browserName === 'chromium') {
        await page.emulateMedia({ forcedColors: 'active' })
        await expect(panel.getByRole('status')).toBeVisible()
        const ink = await panel.evaluate(element => getComputedStyle(element).color)
        await expect(panel.locator('svg').first()).toHaveCSS('stroke', ink)
        await expect(repeat.locator('.wax-seal')).toHaveCSS('forced-color-adjust', 'none')
        await expect(caption).toBeVisible()
        await page.keyboard.press('Tab')
        await close.focus()
        await expect(close).toHaveCSS('outline-style', 'solid')
        await page.keyboard.press('Tab')
        await expect(repeat).toBeFocused()
        await expect(repeat).toHaveCSS('outline-style', 'solid')
        await capture(`chromium-saved-game-${width}-forced-colors`)
      }

      await close.click()
      await expect(panel).toHaveCount(0)
      await expect(page).toHaveURL(gamesPath)
      await expect(page.getByRole('heading', { name: longName, exact: true })).toBeFocused()
    })
  })
}

test.describe('played-on validation', () => {
  test.use({ timezoneId: 'Europe/Berlin' })
  for (const operation of ['create', 'edit']) {
    test(`${operation} rejects future dates and preserves the draft after a server rejection`, async ({ page }, info) => {
      const width = operation === 'create' ? 390 : 1280
      await page.setViewportSize({ width, height: 900 })
      await page.clock.setFixedTime(new Date('2026-11-15T23:01:00Z'))
      await mockApi(page)
      const saved = { id: id(20), groupId: group.id, creatorId: id(1), recordedAt: '2026-11-01T20:00:00Z',
        playedOn: '2000-02-29', result: 'WIN', alternateWinCon: false, winnerUserId: id(1),
        participants: [1, 2].map((n, i) => ({ userId: id(n), username: people[n - 1], deckId: deck(n).id,
          startPosition: n, placement: i ? 2 : 1, stillInGame: !i, deck: { ...deck(n), archived: false } })) }
      const writes: Record<string, unknown>[] = []
      const path = `/api/groups/${group.id}/games${operation === 'edit' ? `/${id(20)}` : ''}`
      await page.route(`**${path}`, async route => {
        if (route.request().method() === 'GET') return route.fulfill({ json: saved })
        writes.push(route.request().postDataJSON() as Record<string, unknown>)
        return route.fulfill({ status: 400, json: { code: 'PLAYED_ON_FUTURE', field: 'playedOn', detail: 'Choose today or earlier.' } })
      })
      await page.goto(`/playgroups/${group.id}/games/${operation === 'edit' ? `${id(20)}/edit` : 'new'}`)
      const heading = page.getByRole('heading', { level: 2, name: operation === 'edit' ? 'Spiel bearbeiten' : `Spiel erfassen: ${group.name}`, exact: true })
      await expect(heading).toBeVisible()
      // Create and edit share one header layout: the heading is centered on its sheet. The heading
      // already shows while loading, so measure only once it sits on the editor's settings sheet.
      const sheet = page.locator('[data-parchment-sheet]').filter({ has: heading }).filter({ has: page.getByLabel('Spieldatum') })
      await expect(sheet).toBeVisible()
      const [headingBox, sheetBox] = [(await heading.boundingBox())!, (await sheet.boundingBox())!]
      expect(Math.abs(headingBox.x + headingBox.width / 2 - sheetBox.x - sheetBox.width / 2)).toBeLessThan(1)
      if (operation === 'edit') await expect(sheet.getByText(group.name, { exact: true })).toHaveCSS('text-align', 'center')
      if (operation === 'create') {
        await choose(page, 1, 1); await choose(page, 2, 2)
        await page.getByRole('button', { name: 'Aragorn: Sieger des Spiels' }).click()
      }
      const date = page.getByLabel('Spieldatum')
      await expect(date).toHaveAttribute('max', '2026-11-16')
      if (operation === 'create') await expect(date).toHaveValue('2026-11-16')
      await date.fill('2026-11-17')
      await page.getByRole('button', { name: 'Spiel speichern' }).click()
      await expect(date).toHaveAttribute('aria-invalid', 'true')
      await expect(date).toHaveAccessibleDescription('Bitte heute oder ein früheres Spieldatum wählen.')
      await expect(date).toBeFocused()
      expect(writes).toHaveLength(0)
      // Native constraints disable future picker days; the handler protects scripted submissions too.
      expect(await date.evaluate((element: HTMLInputElement) => element.validity.rangeOverflow)).toBe(true)
      await page.locator('form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
      expect(writes).toHaveLength(0)
      expect(await noOverflow(page)).toBe(true)
      const directory = process.env.MTG_SCREENSHOTS ?? info.outputPath('screenshots')
      await mkdir(directory, { recursive: true })
      await page.screenshot({ path: `${directory}/played-on-${operation}-${info.project.name}.png`, fullPage: true })
      // The new local day is accepted at Save even when the previously rendered maximum is stale.
      await page.clock.setFixedTime(new Date('2026-11-16T23:01:00Z'))
      await page.getByRole('button', { name: 'Spiel speichern' }).click()
      await expect.poll(() => writes.length).toBe(1)
      expect(writes[0].playedOn).toBe('2026-11-17')
      expect(writes[0].playedOnTimeZone).toBe('Europe/Berlin')
      await expect(date).toHaveAccessibleDescription('Bitte heute oder ein früheres Spieldatum wählen.')
      await expect(date).toHaveValue('2026-11-17')
      await expect(page.getByRole('img', { name: 'Aragorn: Sieger des Spiels, Platz 1' })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Spieler 2' }).getByRole('heading', { name: 'Gandalf' })).toBeVisible()
      expect(writes).toHaveLength(1)
      await page.screenshot({ path: `${directory}/played-on-server-${operation}-${info.project.name}.png`, fullPage: true })
      // Simulate a browser without usable zone detection; do not guess UTC or Berlin.
      await page.evaluate(() => {
        Intl.DateTimeFormat = new Proxy(Intl.DateTimeFormat, {
          apply(target, thisArg, args) {
            const formatter = Reflect.apply(target, thisArg, args) as Intl.DateTimeFormat
            Object.defineProperty(formatter, 'resolvedOptions', { value: () => ({ timeZone: '' }) })
            return formatter
          },
        })
      })
      await date.fill('2000-02-29')
      await page.getByRole('button', { name: 'Spiel speichern' }).click()
      await expect(date).toHaveAccessibleDescription(/Deine Zeitzone konnte nicht ermittelt werden/)
      expect(writes).toHaveLength(1)
      expect(await noOverflow(page)).toBe(true)
      await page.screenshot({ path: `${directory}/played-on-zone-${operation}-${info.project.name}.png`, fullPage: true })
    })
  }
})

test.describe('parchment player cards (#382)', () => {
  // Barrel cap/shaft geometry: the caps keep fixed sizes while only the shaft follows the card height.
  const barrel = (page: Page, slot: number) => page.getByRole('region', { name: `Spieler ${slot}` })
    .evaluate(element => getComputedStyle(element, '::after').backgroundSize)
  const height = (page: Page, slot: number) => page.getByRole('region', { name: `Spieler ${slot}` }).evaluate(element => element.getBoundingClientRect().height)

  test('collapse and expand animate, keep ink focus and fixed barrel caps', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 })
    await mockApi(page)
    await page.goto(`/playgroups/${group.id}/games/new`)
    await choose(page, 1, 1); await choose(page, 2, 2)
    expect(await barrel(page, 1)).toBe('100% 9px, 100% 10.5px, 100% calc(100% - 18px)')
    const collapsed = await height(page, 1)

    const toggle = page.getByRole('button', { name: 'Spieler 1 bearbeiten' })
    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Spieler 1 einklappen' })).toBeFocused()
    // Dark ink outline on parchment instead of the editor's gold outline.
    expect(await page.getByRole('button', { name: 'Spieler 1 einklappen' }).evaluate(element => getComputedStyle(element).outlineColor)).toBe('rgb(88, 44, 28)')
    await expect(page.getByRole('region', { name: 'Spieler 1' }).locator('.MuiCollapse-entered')).toHaveCount(1)
    const expanded = await height(page, 1)
    expect(expanded).toBeGreaterThan(collapsed + 40)
    expect(await barrel(page, 1)).toBe('100% 9px, 100% 10.5px, 100% calc(100% - 18px)')

    // Pause the running height transition halfway: an intermediate height proves the animation without
    // depending on which frames a loaded browser happens to paint.
    const midway = await page.getByRole('region', { name: 'Spieler 1' }).evaluate(async card => {
      card.querySelector<HTMLButtonElement>('[aria-expanded="true"]')!.click()
      const collapse = card.querySelector('.MuiCollapse-root')!
      const heightTransition = () => collapse.getAnimations()
        .find(animation => animation instanceof CSSTransition && animation.transitionProperty === 'height')
      for (let frame = 0; frame < 60 && !heightTransition(); frame++) await new Promise(requestAnimationFrame)
      const transition = heightTransition()
      if (!transition) return null
      transition.pause()
      transition.currentTime = Number(transition.effect!.getComputedTiming().duration) / 2
      const height = card.getBoundingClientRect().height
      transition.play()
      return height
    })
    expect(midway).not.toBeNull()
    expect(midway!).toBeGreaterThan(collapsed + 1)
    expect(midway!).toBeLessThan(expanded - 1)
    await expect(page.getByRole('region', { name: 'Spieler 1' }).getByRole('button', { name: 'Mitglied ändern' })).toHaveCount(0)
    await expect.poll(() => height(page, 1)).toBe(collapsed)
    expect(await noOverflow(page)).toBe(true)
  })

  test('reduced motion toggles immediately', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await mockApi(page)
    await page.goto(`/playgroups/${group.id}/games/new`)
    await choose(page, 1, 1)
    const collapsed = await height(page, 1)
    await page.getByRole('button', { name: 'Spieler 1 bearbeiten' }).click()
    // The first measurement after the click already shows the final height: no transition ran.
    const immediate = await height(page, 1)
    await expect(page.getByRole('region', { name: 'Spieler 1' }).locator('.MuiCollapse-entered')).toHaveCount(1)
    expect(immediate).toBeGreaterThan(collapsed + 40)
    expect(await height(page, 1)).toBe(immediate)
    await page.getByRole('button', { name: 'Spieler 1 einklappen' }).click()
    await expect.poll(() => height(page, 1), { intervals: [20] }).toBe(collapsed)
  })
})

test('tapping the grip offers moving up or down without dragging (#382)', async ({ page }) => {
  await mockApi(page)
  await page.goto(`/playgroups/${group.id}/games/new`)
  await choose(page, 1, 1); await choose(page, 2, 2)
  await page.getByRole('button', { name: 'Aragorn verschieben' }).tap()
  await page.getByRole('menuitem', { name: 'Spieler 1 nach unten' }).tap()
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Spieler 2' }).getByRole('heading', { name: 'Aragorn' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Aragorn verschieben' })).toBeFocused()
  await expect(page.getByRole('status')).toHaveText('Aragorn an Position 2 verschoben.')
})

test('the keyboard-opened move menu shows a visible ink focus outline on its first item (#382)', async ({ page }) => {
  await mockApi(page)
  await page.goto(`/playgroups/${group.id}/games/new`)
  await choose(page, 1, 1); await choose(page, 2, 2)
  await page.getByRole('button', { name: 'Aragorn verschieben' }).focus()
  await page.keyboard.press('Enter')
  const item = page.getByRole('menuitem', { name: 'Spieler 1 nach unten' })
  await expect(item).toBeFocused()
  // The opening item has tabindex 0, so only the card's own rule paints its outline; the background uses ink-based overlays.
  const style = await item.evaluate(element => {
    const computed = getComputedStyle(element)
    return { outline: `${computed.outlineStyle} ${computed.outlineWidth} ${computed.outlineColor}`, background: computed.backgroundColor }
  })
  expect(style).toEqual({ outline: 'solid 3px rgb(88, 44, 28)', background: 'rgb(211, 173, 102)' })
})

for (const width of [375, 390]) {
  test(`expanded card actions share one row at ${width}px (#382)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await mockApi(page)
    await page.goto(`/playgroups/${group.id}/games/new`)
    await choose(page, 1, 1)
    await page.getByRole('button', { name: 'Spieler 1 bearbeiten' }).click()
    const card = page.getByRole('region', { name: 'Spieler 1' })
    const tops = await Promise.all(['Mitglied ändern', 'Deck ändern', 'Spieler 1 entfernen']
      .map(async name => (await card.getByRole('button', { name, exact: true }).boundingBox())!.y))
    expect(new Set(tops).size).toBe(1)
    expect(await noOverflow(page)).toBe(true)
  })
}

test.describe('drag and drop of player cards (#384)', () => {
  // Layout boxes ignore transforms: a preview that moved any card in the layout would change them.
  const layout = (page: Page) => page.locator('[data-seat-key]').evaluateAll(cards => cards.map(card => {
    const slot = card.parentElement as HTMLElement
    return [slot.offsetTop, slot.offsetHeight]
  }))
  const shift = slotShift
  const names = (page: Page) => page.locator('[data-seat-key] h4').allTextContents()

  for (const width of [320, 375, 390, 1280]) {
    test(`the lifted overlay follows the pointer and 5 % thresholds with hysteresis decide the drop at ${width}px`, async ({ page }, info) => {
      // Taller than the whole form at 320px, so that no pointer position reaches the edge-scrolling zone.
      await page.setViewportSize({ width, height: 2400 })
      await mockApi(page, true)
      await page.goto(`/playgroups/${group.id}/games/new`)
      for (const n of [1, 2, 3]) await choose(page, n, n)
      await chooseExtra(page, 4, 6)
      // Three unequal heights by construction, independent of font metrics: collapsed single-Commander cards, an expanded
      // single-Commander card and an expanded two-Commander card with a Companion. Both expanded cards add the same details
      // block, so the taller text block keeps them apart; a collapsed Frodo could match an expanded single-Commander card.
      for (const slot of [2, 4]) {
        await page.getByRole('button', { name: `Spieler ${slot} bearbeiten` }).click()
        await expect(seat(page, slot).locator('.MuiCollapse-entered')).toHaveCount(1)
      }
      await page.evaluate(() => window.scrollTo(0, 0))
      const targets = await page.locator('[data-seat-key]').evaluateAll(cards => cards.map(card => {
        const rect = card.parentElement!.getBoundingClientRect()
        return { top: rect.top, bottom: rect.bottom, height: rect.height }
      }))
      expect(new Set(targets.map(target => Math.round(target.height))).size).toBeGreaterThan(2)
      const before = await layout(page)
      const grip = (await page.getByRole('button', { name: 'Gandalf verschieben' }).boundingBox())!
      const x = grip.x + grip.width / 2
      await page.mouse.move(x, grip.y + grip.height / 2)
      await page.mouse.down()
      await page.mouse.move(x, grip.y + grip.height / 2 + 20, { steps: 4 })
      await expect(overlay(page)).toHaveCount(1)
      await expect(seat(page, 2).locator('xpath=..')).toHaveAttribute('data-seat-placeholder', 'true')
      // The overlay is the whole parchment card: same size, grain sheet and rolled edge.
      const card = (await seat(page, 2).boundingBox())!
      const lifted = (await overlay(page).boundingBox())!
      expect(Math.abs(lifted.width - card.width)).toBeLessThan(6)
      expect(await overlay(page).locator('section').evaluate(element => getComputedStyle(element, '::after').backgroundSize))
        .toBe('100% 9px, 100% 10.5px, 100% calc(100% - 18px)')
      // Downward into card 3: entry at exactly 5 %, retreat only beyond 6px.
      const down = targets[2].top + targets[2].height * .05
      await page.mouse.move(x, Math.ceil(down) - 1)
      await expect.poll(() => shift(page, 3)).toBe(0)
      await page.mouse.move(x, Math.ceil(down))
      await expect.poll(() => shift(page, 3)).toBeLessThan(0)
      await page.mouse.move(x, Math.ceil(down) - 3)
      await expect.poll(() => shift(page, 3)).toBeLessThan(0)
      await page.mouse.move(x, Math.floor(down) - 7)
      await expect.poll(() => shift(page, 3)).toBe(0)
      // Upward into card 1 the same way.
      const up = targets[0].bottom - targets[0].height * .05
      await page.mouse.move(x, Math.ceil(up) + 1)
      await expect.poll(() => shift(page, 1)).toBe(0)
      await page.mouse.move(x, Math.floor(up))
      await expect.poll(() => shift(page, 1)).toBeGreaterThan(0)
      await page.mouse.move(x, Math.floor(up) + 3)
      await expect.poll(() => shift(page, 1)).toBeGreaterThan(0)
      // Several cards down, back and down again: only transforms move, the order and layout stay until the drop.
      await page.mouse.move(x, targets[3].bottom - 10, { steps: 6 })
      await expect.poll(() => shift(page, 4)).toBeLessThan(0)
      await page.mouse.move(x, Math.floor(up), { steps: 6 })
      await expect.poll(() => shift(page, 1)).toBeGreaterThan(0)
      await page.mouse.move(x, targets[3].bottom - 10, { steps: 6 })
      await expect.poll(() => shift(page, 4)).toBeLessThan(0)
      expect(await layout(page)).toEqual(before)
      expect(await names(page)).toEqual(['Aragorn', 'Gandalf', 'Legolas', 'Frodo'])
      await expect(seat(page, 2).getByText('Startplatz 2')).toBeVisible()
      await page.screenshot({ path: info.outputPath(`drag-preview-${width}.png`) })
      await page.mouse.up()
      await expect(overlay(page)).toHaveCount(0)
      expect(await names(page)).toEqual(['Aragorn', 'Legolas', 'Frodo', 'Gandalf'])
      await expect(seat(page, 4).getByText('Startplatz 4')).toBeVisible()
      await expect(page.getByRole('status')).toHaveText('Gandalf an Position 4 verschoben.')
      await expect(page.getByRole('menu')).toHaveCount(0)
      expect(await noOverflow(page)).toBe(true)
    })
  }

  test('edge scrolling carries a held card through a long list while the overlay stays under the finger', async ({ page }, info) => {
    // Two full edge scrolls through six cards take longer than the default budget on slow CI engines.
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 390, height: 700 })
    await mockApi(page, true)
    await page.goto(`/playgroups/${group.id}/games/new`)
    for (const n of [1, 2, 3, 4]) await choose(page, n, n)
    await chooseExtra(page, 5, 6)
    await chooseExtra(page, 6, 7)
    for (const slot of [2, 4]) await page.getByRole('button', { name: `Spieler ${slot} bearbeiten` }).click()
    await expect(page.locator('.MuiCollapse-entered')).toHaveCount(2)
    // Down: from the first card into the bottom edge band until the list end.
    await seat(page, 1).evaluate(card => { card.scrollIntoView({ block: 'start' }); window.scrollBy(0, -100) })
    const grip = (await page.getByRole('button', { name: 'Aragorn verschieben' }).boundingBox())!
    const x = grip.x + grip.width / 2
    await page.mouse.move(x, grip.y + grip.height / 2)
    await page.mouse.down()
    await page.mouse.move(x, 680, { steps: 10 })
    const startScroll = await page.evaluate(() => scrollY)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(startScroll + 200)
    // The fixed overlay stays where the finger is while the page scrolls underneath.
    const held = (await overlay(page).boundingBox())!
    expect(held.y).toBeLessThan(680)
    expect(held.y + held.height).toBeGreaterThan(680 - 40)
    // Until the last card makes room, i.e. the held card previews at the end.
    await reached(page, 6, -1)
    await page.screenshot({ path: info.outputPath('edge-scroll-bottom.png') })
    await page.mouse.up()
    await expect(overlay(page)).toHaveCount(0)
    expect(await names(page)).toEqual(['Gandalf', 'Legolas', 'Gimli', 'Frodo', 'Boromir', 'Aragorn'])
    // Up: the last card back to the top through the top edge band.
    await dragToTop(page, 'Aragorn')
    await expect(overlay(page)).toHaveCount(0)
    expect(await names(page)).toEqual(['Aragorn', 'Gandalf', 'Legolas', 'Gimli', 'Frodo', 'Boromir'])
    await expect(page.getByRole('button', { name: 'Aragorn verschieben' })).toBeFocused()
    expect(await noOverflow(page)).toBe(true)
  })

  test('the drop lands with a short glide; reduced motion, also switched live, commits without landing', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1400 })
    await mockApi(page)
    await page.goto(`/playgroups/${group.id}/games/new`)
    for (const n of [1, 2, 3]) await choose(page, n, n)
    const drop = async (player: string, slot: number) => {
      const grip = (await page.getByRole('button', { name: `${player} verschieben` }).boundingBox())!
      const target = (await seat(page, slot).boundingBox())!
      await page.mouse.move(grip.x + 20, grip.y + 20)
      await page.mouse.down()
      await page.mouse.move(grip.x + 20, target.y + 10, { steps: 8 })
      await expect(overlay(page)).toHaveCount(1)
      // Release and sample the overlay on the next frames in the same task as the release.
      return page.evaluate(async () => {
        const seen: number[] = []
        for (let frame = 0; frame < 6; frame++) {
          await new Promise(requestAnimationFrame)
          seen.push(document.querySelectorAll('[data-seat-overlay]').length)
        }
        return seen
      }).then(async () => {
        await page.mouse.up()
        return page.evaluate(async () => {
          const seen: number[] = []
          for (let frame = 0; frame < 4; frame++) { await new Promise(requestAnimationFrame); seen.push(document.querySelectorAll('[data-seat-overlay]').length) }
          return seen
        })
      })
    }
    // With motion the overlay stays for the landing frames, then retires.
    expect((await drop('Legolas', 1)).at(-1)).toBe(1)
    await expect(overlay(page)).toHaveCount(0)
    expect(await names(page)).toEqual(['Legolas', 'Aragorn', 'Gandalf'])
    // Reduced motion switched on while the page is open: the commit is immediate, nothing lands.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await drop('Gandalf', 1)).toEqual([0, 0, 0, 0])
    expect(await names(page)).toEqual(['Gandalf', 'Legolas', 'Aragorn'])
  })

  test('a short press under the activation distance opens the move menu; a drag does not', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1400 })
    await mockApi(page)
    await page.goto(`/playgroups/${group.id}/games/new`)
    await choose(page, 1, 1); await choose(page, 2, 2)
    const grip = (await page.getByRole('button', { name: 'Gandalf verschieben' }).boundingBox())!
    await page.mouse.move(grip.x + 20, grip.y + 20)
    await page.mouse.down()
    await page.mouse.move(grip.x + 24, grip.y + 25, { steps: 3 })
    await expect(overlay(page)).toHaveCount(0)
    await page.mouse.up()
    await expect(page.getByRole('menuitem', { name: 'Spieler 2 nach oben' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toHaveCount(0)
    // The menu's invisible backdrop leaves with its exit transition.
    await expect(page.locator('.MuiModal-backdrop')).toHaveCount(0)
    await page.mouse.move(grip.x + 20, grip.y + 20)
    await page.mouse.down()
    await page.mouse.move(grip.x + 20, grip.y + 60, { steps: 4 })
    await expect(overlay(page)).toHaveCount(1)
    await page.mouse.up()
    await expect(overlay(page)).toHaveCount(0)
    await expect(page.getByRole('menu')).toHaveCount(0)
    // Arrow keys still move by one seat and announce it.
    await page.getByRole('button', { name: 'Gandalf verschieben' }).focus()
    await page.keyboard.press('ArrowUp')
    await expect(seat(page, 1).getByRole('heading', { name: 'Gandalf' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Gandalf verschieben' })).toBeFocused()
    await expect(page.getByRole('status')).toHaveText('Gandalf an Position 1 verschoben.')
  })

  test('collapsing a card right before and during a drag keeps order, sizes and focus consistent', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 1600 })
    await mockApi(page)
    await page.goto(`/playgroups/${group.id}/games/new`)
    for (const n of [1, 2, 3]) await choose(page, n, n)
    const heights = async () => Object.fromEntries(await page.locator('[data-seat-key]:has(h4)').evaluateAll(cards =>
      cards.map(card => [card.querySelector('h4')!.textContent, card.getBoundingClientRect().height])))
    // Measure once every card has finished collapsing (collapsed details unmount).
    await expect(page.locator('[data-seat-key] .MuiCollapse-root')).toHaveCount(0)
    const collapsed = await heights()
    await page.getByRole('button', { name: 'Spieler 2 bearbeiten' }).click()
    await expect(seat(page, 2).locator('.MuiCollapse-entered')).toHaveCount(1)
    // Measure the first card's grip while nothing animates: cards above a collapsing card stay in place,
    // so the press below cannot miss a grip that is still moving.
    const grip = (await page.getByRole('button', { name: 'Aragorn verschieben' }).boundingBox())!
    const x = grip.x + 20
    // Start collapsing card 2 and pick up card 1 while the height animation runs.
    await page.getByRole('button', { name: 'Spieler 2 einklappen' }).click()
    await page.mouse.move(x, grip.y + 20)
    await page.mouse.down()
    await page.mouse.move(x, grip.y + 8, { steps: 3 })
    await expect(overlay(page)).toHaveCount(1)
    await expect.poll(async () => (await seat(page, 2).boundingBox())!.height).toBe(collapsed.Gandalf)
    // After the collapse the thresholds follow the new geometry: well past 5 % into the last card.
    expect(await shift(page, 3)).toBe(0)
    const last = (await seat(page, 3).boundingBox())!
    await page.mouse.move(x, last.y + last.height * .5, { steps: 6 })
    await expect.poll(() => shift(page, 3)).toBeLessThan(0)
    await page.mouse.up()
    await expect(overlay(page)).toHaveCount(0)
    await expect(page.locator('[data-seat-placeholder]')).toHaveCount(0)
    expect(await names(page)).toEqual(['Gandalf', 'Legolas', 'Aragorn'])
    expect(await heights()).toEqual(collapsed)
    await expect(page.getByRole('button', { name: 'Aragorn verschieben' })).toBeFocused()
    // Expanding right after the drop works on the moved card.
    await page.getByRole('button', { name: 'Spieler 3 bearbeiten' }).click()
    await expect(seat(page, 3).getByRole('button', { name: 'Mitglied ändern' })).toBeVisible()
  })
})

// #469: every "Spiel erfassen" entry lands at the player section, and the initial cards unroll once.
test.describe('entry at the player cards (#469)', () => {
  // Freezes every card unroll as it starts and counts them, so the motion can be inspected frame by frame and a
  // replay would show up in the count.
  const freezeUnrolls = (page: Page) => page.addInitScript(() => {
    const frozen = window as unknown as { unrolls: number }
    frozen.unrolls = 0
    new MutationObserver(records => {
      for (const record of records) {
        const nodes = record.type === 'attributes' ? [record.target] : [...record.addedNodes]
        for (const node of nodes) {
          if (!(node instanceof Element)) continue
          for (const card of [node, ...node.querySelectorAll('*')].filter(element => element.hasAttribute('data-parchment-unroll'))) {
            frozen.unrolls++
            // Freeze both layers before sampling either one.
            // #543: the card carries the roll; its paint and content move against it.
            const freeze = () => card.getAnimations({ subtree: true }).filter(animation => {
              const target = (animation.effect as KeyframeEffect).target!
              return target === card || target.parentElement === card
            }).forEach(animation => { animation.pause(); animation.currentTime = 0 })
            freeze()
            requestAnimationFrame(freeze)
          }
        }
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-parchment-unroll'] })
  })
  const unrolls = (page: Page) => page.evaluate(() => (window as unknown as { unrolls: number }).unrolls)
  // PO review: the "Spieler" sheet and all four default cards; the heading may only give way when they do not fit.
  const placement = (page: Page) => page.evaluate(() => {
    const section = document.getElementById('game-players-heading')!.closest('[data-parchment-sheet]')!.getBoundingClientRect()
    const cards = [...document.querySelectorAll('[data-seat-key]')].map(card => card.getBoundingClientRect())
    return { scrollY, sectionTop: section.top, cardCount: cards.length, firstTop: cards[0].top, lastBottom: cards.at(-1)!.bottom, viewport: innerHeight }
  })
  async function expectPlayersInView(page: Page) {
    const placed = await placement(page)
    expect(placed.cardCount).toBe(4)
    expect(placed.firstTop).toBeGreaterThanOrEqual(0)
    expect(placed.lastBottom).toBeLessThanOrEqual(placed.viewport)
    if (placed.lastBottom - placed.sectionTop + 32 <= placed.viewport) expect(placed.sectionTop).toBeGreaterThanOrEqual(0)
    return placed
  }
  const unrollState = (page: Page, slot: number, at?: number) => seat(page, slot).evaluate((card, time) => {
    // #543: the card carries the roll; its paint and content move against it and stay where they rest.
    const animations = card.getAnimations({ subtree: true }).filter(animation => {
      const target = (animation.effect as KeyframeEffect).target!
      return target === card || target.parentElement === card
    })
    if (time !== undefined) for (const animation of animations) { animation.pause(); animation.currentTime = time }
    const shift = new DOMMatrixReadOnly(getComputedStyle(card).transform).m41
    const box = card.getBoundingClientRect()
    const roll = card.querySelector('[data-roll-track] > span')
    const rollLeft = roll ? Math.round((roll.getBoundingClientRect().left - roll.parentElement!.getBoundingClientRect().left + shift) * 100) / 100
      : parseFloat(getComputedStyle(card, '::after').left)
    const content = card.querySelector(':scope > :not([data-roll-track])')!.getBoundingClientRect()
    return { count: animations.filter(animation => (animation.effect as KeyframeEffect).target === card).length, rollLeft, width: box.width,
      left: Math.round((box.left - shift) * 100) / 100, contentLeft: content.left, top: box.top, height: box.height,
      clip: getComputedStyle(card).clipPath, unrolling: card.hasAttribute('data-parchment-unroll') }
  }, at)
  const finishUnrolls = (page: Page) => page.evaluate(() => document.querySelectorAll('[data-parchment-unroll]')
    .forEach(card => card.getAnimations({ subtree: true }).forEach(animation => animation.finish())))
  const capture = async (page: Page, info: TestInfo, name: string) => {
    await page.screenshot({ path: info.outputPath(`${name}.png`) })
    if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/${name}-${info.project.name}.png` })
  }

  for (const [width, height] of [[320, 568], [390, 600], [390, 844], [1280, 800]]) {
    test(`lands at the player section and unrolls the cards from right to left at ${width}×${height}px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height })
      await freezeUnrolls(page)
      await mockApi(page)
      // Pause the editor's 900ms fallback as well as the animations. Otherwise it can
      // remove the frozen roll before a slow browser has inspected its first frame.
      await page.clock.install()
      await page.goto(`/playgroups/${group.id}/games`)
      await page.getByRole('link', { name: 'Spiel erfassen' }).first().waitFor()
      await page.clock.pauseAt(await page.evaluate(() => Date.now() + 2000))
      await page.getByRole('link', { name: 'Spiel erfassen' }).first().click()
      await expect(page.getByRole('heading', { level: 3, name: 'Spieler' })).toBeFocused()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expectPlayersInView(page)
      expect(await noOverflow(page)).toBe(true)

      expect(await unrolls(page)).toBe(4)
      const start = await unrollState(page, 1, 0)
      expect(start.count).toBe(3)
      expect(start.rollLeft).toBeCloseTo(start.width - 13, 0)
      const middle = await unrollState(page, 1, 225)
      expect(middle.rollLeft).toBeGreaterThan(-7)
      expect(middle.rollLeft).toBeLessThan(start.rollLeft)
      // #543: the card's content stays where it rests while the card carries the roll across it.
      expect(middle.contentLeft).toBeCloseTo(start.contentLeft, 1)
      await capture(page, info, `record-entry-unroll-middle-${width}x${height}`)
      await finishUnrolls(page)
      await expect(page.locator('[data-parchment-unroll]')).toHaveCount(0)
      await page.clock.resume()
      const rest = await unrollState(page, 1)
      expect(rest).toMatchObject({ count: 0, rollLeft: -7, clip: 'none', unrolling: false })
      // The cards kept their final layout space throughout: neither their size nor their place changed.
      expect(rest).toMatchObject({ width: start.width, height: start.height, top: start.top, left: start.left })
      expect(rest.contentLeft).toBeCloseTo(start.contentLeft, 1)
      await capture(page, info, `record-entry-rest-${width}x${height}`)

      // Keyboard users continue straight into the first card.
      await page.keyboard.press('Tab')
      await expect(page.getByRole('button', { name: 'Spieler 1 auswählen' })).toBeFocused()
      // Picker return, deck loads and window refocus neither jump back nor replay the unroll.
      await choose(page, 1, 1)
      await page.evaluate(() => window.dispatchEvent(new Event('focus')))
      await expect(page.getByRole('heading', { level: 3, name: 'Spieler' })).toBeInViewport()
      expect(await unrolls(page)).toBe(4)
      // The date and outcome above remain reachable by scrolling up.
      await page.getByLabel('Spieldatum').scrollIntoViewIfNeeded()
      await expect(page.getByLabel('Spieldatum')).toBeInViewport()
    })
  }

  test('a slow access check lands at the player section once the editor is ready', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 600 })
    await mockApi(page)
    let release = () => {}
    const ready = new Promise<void>(resolve => { release = resolve })
    await page.route(`**/api/groups/${group.id}`, async route => { await ready; await route.fallback() })
    await page.goto(`/playgroups/${group.id}/games/new`)
    await expect(page.getByRole('status').filter({ hasText: 'Gruppenberechtigung wird geprüft…' })).toBeVisible()
    expect(await page.evaluate(() => scrollY)).toBe(0)
    release()
    await expect(page.getByRole('heading', { level: 3, name: 'Spieler' })).toBeFocused()
    expect((await expectPlayersInView(page)).scrollY).toBeGreaterThan(0)
  })

  test('reduced motion lands without animation and shows the cards fully opened', async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 600 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await freezeUnrolls(page)
    await mockApi(page)
    await page.goto(`/playgroups/${group.id}/games/new`)
    await expect(page.getByRole('heading', { level: 3, name: 'Spieler' })).toBeFocused()
    await expectPlayersInView(page)
    expect(await unrolls(page)).toBe(0)
    expect(await unrollState(page, 1)).toMatchObject({ count: 0, rollLeft: -7, clip: 'none' })
    await capture(page, info, 'record-entry-reduced-motion-390')
  })

  test('forced colours land at the player section with legible, unanimated cards', async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 600 })
    await page.emulateMedia({ forcedColors: 'active' })
    await freezeUnrolls(page)
    await mockApi(page)
    await page.goto(`/playgroups/${group.id}/games/new`)
    await expect(page.getByRole('heading', { level: 3, name: 'Spieler' })).toBeFocused()
    expect(await unrolls(page)).toBe(0)
    await expect(page.getByRole('button', { name: 'Spieler 1 auswählen' })).toBeVisible()
    await capture(page, info, 'record-entry-forced-colors-390')
  })
})
