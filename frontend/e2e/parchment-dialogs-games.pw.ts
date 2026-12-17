import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { parchmentDialogsLeft, readyForInput, rollUp, stampsAfterInk, unrollAt, unrolled } from './animations.ts'
import { expectNoClippedText, expectNoMidWordBreaks } from './wordBreaks.ts'

// #462: the game, deck and editor-leave dialogs on the unrolling parchment sheet with stamped wax seals.
// Synthetic, non-sensitive fixtures; every API call is intercepted.
const id = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, '0')}`
const card = (name: string) => ({ name, position: 1, oracleId: id(400), selectionRef: { scryfallCardId: id(300) }, scryfallCardId: id(300),
  canBeSoleCommander: true, requiresChosenColor: false, chosenColor: null, colorIdentity: [], effectiveColorIdentity: [],
  artworkFaceIndex: null, artCropUrl: null, illustrationId: null, artist: null, scryfallUri: null, pairing: { roles: [], partnerWith: [], variants: [] } })
const people = ['Aragorn', 'Gandalf', 'Legolas']
const group = { id: id(10), name: 'Die Gefährten', role: 'OWNER',
  members: people.map((username, i) => ({ userId: id(i + 1), username, role: i ? 'MEMBER' : 'OWNER', quickProfile: false })) }
const deck = (n: number) => ({ id: id(100 + n), name: `Deck ${people[n - 1]}`, commanders: [card(`Commander ${people[n - 1]}`)], colorIdentity: [] })
const game = { id: id(20), groupId: group.id, creatorId: id(1), recordedAt: '2026-11-01T08:14:00Z', playedOn: '2026-10-31', result: 'WIN',
  winnerUserId: id(1), alternateWinCon: false,
  participants: [1, 2].map(n => ({ userId: id(n), username: people[n - 1], startPosition: n, placement: n === 1 ? 1 : null, stillInGame: n === 1,
    deckId: id(100 + n), deck: { ...deck(n), archived: false, manaBoxUrl: null, companion: null } })) }
const ownDeck = { ...deck(1), companion: null, everUsed: false, archived: false, manaBoxUrl: null }

async function mockApi(page: Page, { holdDeckWrites = false, members = group.members, memberDecks = (): Promise<void> | void => undefined } = {}) {
  await page.route('**/api/**', async route => {
    const request = route.request(), pathname = new URL(request.url()).pathname, method = request.method()
    if (pathname === '/api/me') return route.fulfill({ json: { id: id(1), username: 'Aragorn' } })
    if (pathname === '/api/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'synthetic' } })
    if (pathname === `/api/groups/${group.id}`) return route.fulfill({ json: { ...group, members } })
    const member = pathname.match(/\/members\/([^/]+)\/decks$/)
    if (member) {
      await memberDecks()
      const n = Number(member[1].slice(-2))
      return route.fulfill({ json: n <= people.length ? [deck(n)] : [] })
    }
    // Writes answer at once: a dialog must still finish rolling up before the page moves on.
    if (pathname === `/api/groups/${group.id}/games/${game.id}` && method === 'DELETE') return route.fulfill({ status: 204 })
    if (pathname === `/api/groups/${group.id}/games/${game.id}`) return route.fulfill({ json: game })
    if (pathname.endsWith('/games/history')) return route.fulfill({ json: { games: [], nextCursor: null } })
    if (pathname === '/api/decks' && method === 'GET') return route.fulfill({ json: [ownDeck] })
    // A held deck write keeps the dialog busy for as long as the test looks at it.
    if (pathname.startsWith(`/api/decks/${ownDeck.id}`) && holdDeckWrites) return
    if (pathname === `/api/decks/${ownDeck.id}` && method === 'DELETE') return route.fulfill({ status: 204 })
    if (pathname === `/api/decks/${ownDeck.id}/archive`) return route.fulfill({ json: { ...ownDeck, archived: true } })
    return route.fulfill({ json: [] })
  })
}

/** Review evidence only: like the other specs, screenshots are taken only when MTG_SCREENSHOTS names a folder. */
async function shot(page: Page, info: TestInfo, name: string) {
  if (!process.env.MTG_SCREENSHOTS) return
  const file = path.join(process.env.MTG_SCREENSHOTS, `${info.project.name}-${name}.png`)
  await mkdir(path.dirname(file), { recursive: true })
  await page.screenshot({ path: file })
}

const stamps = (sheet: Locator) => sheet.evaluate(paper => Array.from(paper.querySelectorAll('.wax-seal'))
  .map(seal => seal.getAnimations().map(animation => animation.effect!.getTiming().delay as number)))
const finish = (sheet: Locator) => sheet.evaluate(paper => paper.getAnimations({ subtree: true }).forEach(animation => animation.finish()))
/** #548: seeks a covered sheet that closes beneath another one and reads whether it shows, where, and with its content. */
const vanishAt = (sheet: Locator, time: number) => sheet.evaluate((paper, at) => {
  const own = paper.getAnimations().filter(animation => (animation.effect as KeyframeEffect).target === paper)
  for (const animation of own) { animation.pause(); animation.currentTime = at }
  const ink = Array.from(paper.children).filter(child => !child.hasAttribute('data-roll-track'))
  return { count: own.length, visibility: getComputedStyle(paper).visibility, transform: getComputedStyle(paper).transform,
    ink: Math.min(...ink.map(child => Number(getComputedStyle(child).opacity))) }
}, time)

/**
 * Unrolls a blank sheet from the bottom, fades in its content, stamps its one seal once after that, lays out the seal
 * above the ink buttons, and rolls up (#509).
 */
async function expectSealedSheet(page: Page, sheet: Locator, seal: string, inkButtons: string[], info: TestInfo, name: string) {
  const start = await unrollAt(sheet, 0)
  expect(start).toMatchObject({ count: 3, phase: 'travel', ink: 0 })
  expect(start.rollTop).toBeGreaterThan(start.height - 20)
  const middle = await unrollAt(sheet, 300)
  expect(middle.rollTop).toBeGreaterThan(-7)
  expect(middle.rollTop).toBeLessThan(start.rollTop)
  expect(middle.ink).toBe(0)
  // Nothing is stamped while the sheet is blank; the seal comes down once its content has faded in.
  expect((await stamps(sheet)).flat()).toEqual([])
  const after = await stampsAfterInk(sheet)
  expect(after.inks).toBeGreaterThan(0)
  expect(after.stamps).toHaveLength(1)
  expect(after.stamps[0]).toBeGreaterThanOrEqual(-1)
  await unrolled(sheet)
  await finish(sheet)
  expect(await unrollAt(sheet)).toMatchObject({ count: 0, rollTop: -7, clip: 'none' })
  const sealButton = sheet.getByRole('button', { name: seal })
  await expect(sealButton).toBeVisible()
  await expect(sealButton.getByText(seal)).toBeVisible()
  const paperBox = (await sheet.boundingBox())!, sealBox = (await sealButton.boundingBox())!
  expect(Math.abs(sealBox.x + sealBox.width / 2 - (paperBox.x + paperBox.width / 2))).toBeLessThan(2)
  for (const ink of inkButtons) expect((await sheet.getByRole('button', { name: ink }).boundingBox())!.y).toBeGreaterThan(sealBox.y + sealBox.height - 1)
  expect(await sheet.evaluate(paper => paper.scrollWidth <= paper.clientWidth + 1)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await expectNoMidWordBreaks(sheet)
  await expectNoClippedText(sheet)
  await shot(page, info, name)
  // Stamped once per opening: nothing stamps again while the dialog stays open.
  expect((await stamps(sheet)).flat()).toEqual([])
}

async function expectRollUp(sheet: Locator) {
  const rolling = await rollUp(sheet)
  // #509: a revealed sheet first lifts its seals and fades its content, then rolls down.
  expect(rolling).toMatchObject({ count: 3, start: -7, inert: true, delay: 120 })
  expect(rolling.middle).toBeGreaterThan(-7)
  expect(rolling.end).toBeGreaterThan(rolling.middle)
  expect(rolling.end).toBeLessThanOrEqual(rolling.height - 11)
}

/**
 * Activates the seal of a dialog whose write the server confirms at once, and measures for how long after its
 * roll-up started the sheet stays and the page stays where it was.
 */
const confirmAndLeave = (sheet: Locator, seal: string) => sheet.evaluate(async (paper, name) => {
  const button = Array.from(paper.querySelectorAll('button')).find(candidate => candidate.textContent?.trim() === name)!
  const from = location.pathname
  button.click()
  while (!paper.hasAttribute('inert')) await new Promise(resolve => setTimeout(resolve, 5))
  // #543: the sheet, which carries the roll, and its paint moving against it.
  const own = paper.getAnimations({ subtree: true }).filter(animation => (animation.effect as KeyframeEffect).target === paper)
  const rolling = own.length
  // Anchor at the roll-up's own start: polling for inert can lag on a loaded runner.
  const started = performance.now() - Math.max(0, ...own.map(animation => Number(animation.currentTime ?? 0)))
  let shown = 0, stayed = 0
  while (!shown || !stayed) {
    await new Promise(resolve => setTimeout(resolve, 5))
    if (!shown && !paper.isConnected) shown = performance.now() - started
    if (!stayed && location.pathname !== from) stayed = performance.now() - started
  }
  return { rolling, shown, stayed }
}, seal)

async function expectRolledUpBeforeLeaving(sheet: Locator, seal: string) {
  const left = await confirmAndLeave(sheet, seal)
  expect(left.rolling).toBe(3)
  // Neither the sheet nor the page leaves before the 450ms roll-up (#548) is (nearly) over.
  expect(left.shown).toBeGreaterThanOrEqual(400)
  expect(left.stayed).toBeGreaterThanOrEqual(400)
}

const leftAll = parchmentDialogsLeft

async function choose(page: Page, slot: number, n: number) {
  await page.getByRole('button', { name: `Spieler ${slot} auswählen` }).click()
  // The pickers' unroll is checked above; here it is skipped (#462 helpers in animations.ts).
  const members = page.getByRole('dialog', { name: 'Gruppenmitglied auswählen' })
  await unrolled(members)
  await members.getByRole('button', { name: new RegExp(`^${people[n - 1]} · `) }).click()
  const decks = page.getByRole('dialog', { name: 'Deck auswählen' })
  await unrolled(decks)
  await decks.getByRole('button', { name: `Commander ${people[n - 1]} · Deck ${people[n - 1]}` }).click()
  await expect(page.getByRole('button', { name: `Spieler ${slot} bearbeiten` })).toBeVisible()
  await leftAll(page)
}

for (const width of [320, 1280]) {
  test(`game editor dialogs unroll, stamp their seals and roll up at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 })
    await mockApi(page)
    await page.goto(`/playgroups/${group.id}/games/new`)

    // Pickers: the parchment sheet without a seal; choosing an entry stays their main action.
    await page.getByRole('button', { name: 'Spieler 1 auswählen' }).click()
    const members = page.getByRole('dialog', { name: 'Gruppenmitglied auswählen' })
    await expect(members.getByRole('button', { name: /^Gandalf · / })).toBeVisible()
    expect((await unrollAt(members, 0)).count).toBe(3)
    expect(await members.locator('.wax-seal').count()).toBe(0)
    await unrolled(members)
    await shot(page, info, `picker-member-${width}`)
    await expectRollUp(members)
    await leftAll(page)
    await expect(page.getByRole('button', { name: 'Spieler 1 auswählen' })).toBeFocused()

    for (const n of [1, 2, 3]) await choose(page, n, n)
    await page.getByRole('button', { name: 'Aragorn: Sieger des Spiels' }).click()
    await page.getByLabel('Ergebnis für Gandalf').selectOption('2')
    await page.getByRole('button', { name: 'Spiel speichern' }).click()
    const partial = page.getByRole('dialog', { name: 'Fehlende Platzierungen' })
    await expect(partial).toBeVisible()
    await expect(partial.getByRole('button', { name: 'Anpassen' })).toBeFocused()
    await expectSealedSheet(page, partial, 'Anpassen', ['Spiel ohne Platzierungen speichern'], info, `partial-${width}`)
    await expectRollUp(partial)
    await leftAll(page)

    // Leaving the dirty editor: the discard seal, "stay" keeps the initial focus.
    await page.getByRole('link', { name: 'Zur Spielehistorie' }).click()
    const leave = page.getByRole('dialog', { name: 'Änderungen verwerfen?' })
    await expect(leave).toBeVisible()
    await expect(leave.getByRole('button', { name: 'Im Editor bleiben' })).toBeFocused()
    await expectSealedSheet(page, leave, 'Verwerfen und verlassen', ['Im Editor bleiben'], info, `leave-${width}`)
    await expectRollUp(leave)
    await leftAll(page)
    await expect(page).toHaveURL(new RegExp(`/games/new$`))

    // The nested deck form: discarding its draft returns to the deck picker.
    await page.getByRole('button', { name: 'Spieler 1 bearbeiten' }).click()
    await page.getByRole('button', { name: 'Deck ändern' }).click()
    await page.getByRole('dialog', { name: 'Deck auswählen' }).getByRole('button', { name: /Deck erstellen/ }).click()
    await page.getByRole('textbox', { name: /Deckname/ }).fill('Halb gebaut')
    await page.getByRole('button', { name: 'Abbrechen' }).click()
    const nested = page.getByRole('dialog', { name: 'Änderungen verwerfen?' })
    await expect(nested.getByRole('button', { name: 'Im Editor bleiben' })).toBeFocused()
    await expectSealedSheet(page, nested, 'Verwerfen und zurück', ['Im Editor bleiben'], info, `nested-discard-${width}`)
    await nested.getByRole('button', { name: 'Verwerfen und zurück' }).click()
    await expect(page.getByRole('dialog', { name: 'Deck auswählen' })).toBeVisible()
  })

  test(`the game delete dialog stamps its seal at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 })
    await mockApi(page)
    await page.goto(`/playgroups/${group.id}/games/${game.id}`)
    await page.getByRole('button', { name: 'Spiel löschen' }).click()
    const sheet = page.getByRole('dialog', { name: 'Spiel endgültig löschen?' })
    await expect(sheet.getByRole('button', { name: 'Abbrechen' })).toBeFocused()
    await expectSealedSheet(page, sheet, 'Endgültig löschen', ['Abbrechen'], info, `game-delete-${width}`)
    await expectRollUp(sheet)
    await leftAll(page)
    await expect(page.getByRole('button', { name: 'Spiel löschen' })).toBeFocused()
  })

  test(`the deck delete and archive dialogs stamp their seals and show the busy seal at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 })
    await mockApi(page, { holdDeckWrites: true })
    await page.goto('/decks')
    await page.getByRole('button', { name: `${ownDeck.name} bearbeiten`, exact: true }).click()
    for (const [action, seal] of [['Archivieren', 'Deck archivieren'], ['Löschen', 'Deck löschen']] as const) {
      await page.getByRole('button', { name: 'Deckaktionen' }).click()
      await page.getByRole('menuitem', { name: action }).click()
      const sheet = page.getByRole('dialog', { name: `${seal}?` })
      await expect(sheet.getByRole('button', { name: 'Abbrechen' })).toBeFocused()
      await expectSealedSheet(page, sheet, seal, ['Abbrechen'], info, `deck-${action === 'Löschen' ? 'delete' : 'archive'}-${width}`)
      if (action === 'Archivieren') { await expectRollUp(sheet); await leftAll(page); continue }
      await sheet.getByRole('button', { name: seal }).click()
      const busy = sheet.getByRole('button', { name: 'Bitte warten…' })
      await expect(busy).toHaveAttribute('aria-busy', 'true')
      await expect(busy.getByText('Bitte warten…')).toBeVisible()
      await expect(busy).toBeDisabled()
      await expectNoMidWordBreaks(sheet)
      await shot(page, info, `deck-delete-busy-${width}`)
    }
  })
}

test('a confirmed game deletion rolls the sheet up before leaving the page', async ({ page }) => {
  await mockApi(page)
  await page.goto(`/playgroups/${group.id}/games/${game.id}`)
  await page.getByRole('button', { name: 'Spiel löschen' }).click()
  const sheet = page.getByRole('dialog', { name: 'Spiel endgültig löschen?' })
  await expect(sheet.getByRole('button', { name: 'Abbrechen' })).toBeFocused()
  await finish(sheet)
  await readyForInput(sheet)
  await expectRolledUpBeforeLeaving(sheet, 'Endgültig löschen')
  await expect(page).toHaveURL(new RegExp(`/playgroups/${group.id}/games$`))
  await expect(page.getByText('Spiel gelöscht. Die bisherige Decknutzung bleibt erhalten.')).toBeVisible()
})

for (const [action, seal, done] of [['Archivieren', 'Deck archivieren', 'archiviert'], ['Löschen', 'Deck löschen', 'gelöscht']] as const) {
  test(`a confirmed deck ${action === 'Löschen' ? 'deletion' : 'archival'} rolls the sheet up before leaving the editor`, async ({ page }) => {
    await mockApi(page)
    await page.goto('/decks')
    await page.getByRole('button', { name: `${ownDeck.name} bearbeiten`, exact: true }).click()
    await page.getByRole('button', { name: 'Deckaktionen' }).click()
    await page.getByRole('menuitem', { name: action }).click()
    const sheet = page.getByRole('dialog', { name: `${seal}?` })
    await expect(sheet.getByRole('button', { name: 'Abbrechen' })).toBeFocused()
    await finish(sheet)
    await readyForInput(sheet)
    await expectRolledUpBeforeLeaving(sheet, seal)
    await expect(page).toHaveURL(/\/decks$/)
    await expect(page.getByText(`${ownDeck.name} wurde ${done}.`)).toBeVisible()
  })
}

/**
 * #509: records the stacked deck sheet every frame from the moment it exists until its content rests, together with
 * the member sheet beneath it, in real time: no animation is paused or finished. With `releaseOnTravel`, the recorder
 * calls the page's exposed `releaseDecks` from the first frame the sheet travels, so a held deck response arrives
 * while the sheet still travels however slowly the browser polls or renders.
 */
const recordOpening = (page: Page, releaseOnTravel = false) => page.evaluate(async releaseOnTravel => {
  const frames: { t: number; phase: string | null; top: number; height: number; width: number; rollTop: number; ink: number; list: boolean; under: string }[] = []
  let deck: Element | null = null
  const started = performance.now()
  while (performance.now() - started < 5000) {
    await new Promise(requestAnimationFrame)
    deck ??= document.querySelector('[aria-labelledby^="deck-picker"]')
    if (!deck) continue
    if (releaseOnTravel && deck.getAttribute('data-phase') === 'travel') {
      releaseOnTravel = false
      void (window as unknown as { releaseDecks: () => Promise<void> }).releaseDecks()
    }
    const members = document.querySelector('[aria-labelledby^="member-picker"]')!
    const box = deck.getBoundingClientRect(), roll = deck.querySelector('[data-parchment-roll]')!.getBoundingClientRect()
    // #543: the sheet carries the roll and moves; its bounds and the roll count from where it stands at rest.
    // Rounded: the sheet's offsets are computed from its size, so they can differ from whole pixels in the last digits.
    const round = (value: number) => Math.round(value * 100) / 100
    const top = round(box.top - new DOMMatrixReadOnly(getComputedStyle(deck).transform).m42)
    const ink = Array.from(deck.children).filter(child => !child.hasAttribute('data-roll-track'))
    const under = members.getBoundingClientRect()
    frames.push({ t: performance.now(), phase: deck.getAttribute('data-phase'), top, height: round(box.height), width: round(box.width), rollTop: round(roll.top - top),
      ink: Math.max(...ink.map(child => Number(getComputedStyle(child).opacity))), list: !!deck.querySelector('[aria-label^="Decks von"]'),
      under: `${under.top},${under.height},${members.getAttribute('data-phase')},${members.hasAttribute('inert')}` })
    if (deck.getAttribute('data-phase') === 'open') break
  }
  return frames
}, releaseOnTravel)

for (const [width, height] of [[320, 640], [1280, 844], [640, 320]]) {
  test(`deck unrolls blank over the resting member sheet in real time; closing rolls up only the deck sheet at ${width}×${height}px (#480, #509, #548)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height })
    let release = () => {}
    let held = true
    await mockApi(page, { memberDecks: () => held ? new Promise<void>(resolve => { release = resolve }) : undefined })
    await page.exposeFunction('releaseDecks', () => { held = false; release() })
    await page.goto(`/playgroups/${group.id}/games/new`)
    await page.getByRole('button', { name: 'Spieler 1 auswählen' }).click()
    const members = page.locator('[aria-labelledby^="member-picker"]')
    const decks = page.locator('[aria-labelledby^="deck-picker"]')
    await unrolled(members)
    const rest = await unrollAt(members)
    expect(rest).toMatchObject({ count: 0, rollTop: -7, clip: 'none', phase: 'open', ink: 1 })
    expect(rest.viewportTop).toBeGreaterThanOrEqual(8)
    expect(rest.rollWidth).toBeCloseTo(rest.width, 0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await shot(page, info, `members-rest-${width}`)

    // The deck list answers only while the blank sheet travels: later than the sheet waits for it. The recorder
    // releases it from the first travel frame; a release timed from the test process could land after the travel.
    const recording = recordOpening(page, true)
    await members.getByRole('button', { name: /^Aragorn · / }).click()
    const frames = await recording
    await expect(decks.getByRole('button', { name: /Commander Aragorn/ })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect(members).toHaveAttribute('inert')
    expect(await unrollAt(members)).toEqual(rest)

    // Every phase in order: an invisible bounded wait for the decks, then a closed roll at the bottom that the browser
    // displayed.
    const phases = frames.map(frame => frame.phase).filter((phase, i, all) => phase !== all[i - 1])
    expect(phases).toEqual(['waiting', 'closed', 'travel', 'reveal', 'open'])
    const waiting = frames.filter(frame => frame.phase === 'waiting')
    expect(waiting.at(-1)!.t - waiting[0].t).toBeLessThan(500 + 150)
    const closed = frames.filter(frame => frame.phase === 'closed'), travel = frames.filter(frame => frame.phase === 'travel')
    expect(closed[0].rollTop).toBeGreaterThan(closed[0].height - 20)
    // Blank and with stable bounds while it travels and settles, although the list arrived meanwhile.
    expect(travel.some(frame => !frame.list) && travel.some(frame => frame.list)).toBe(true)
    for (const frame of [...closed, ...travel]) {
      expect(frame.ink).toBe(0)
      expect(frame).toMatchObject({ height: closed[0].height, width: closed[0].width })
      // #543: the sheet's place is read back through its transform, which WebKit snaps to a fraction of a pixel.
      expect(frame.top).toBeCloseTo(closed[0].top, 0)
    }
    // The roll travels continuously upwards, then settles at the top edge.
    const rolls = travel.map(frame => frame.rollTop)
    expect(rolls.at(-1)).toBeLessThan(0)
    expect(rolls.filter((roll, i) => i && roll > rolls[i - 1] + 3)).toEqual([])
    // The member sheet stays still and inert beneath it the whole time, only slightly dimmed by the deck's backdrop.
    expect(new Set(frames.map(frame => frame.under)).size).toBe(1)
    expect(await decks.evaluate(paper => getComputedStyle(paper.closest('[data-parchment-dialog]')!.querySelector(':scope > .MuiBackdrop-root')!).backgroundColor))
      .toBe('rgba(0, 0, 0, 0.25)')
    const opening = frames.at(-1)!.t - closed[0].t
    const intervals = travel.slice(1).map((frame, i) => frame.t - travel[i].t)
    info.annotations.push({ type: 'deck opening', description: `${Math.round(opening)} ms; travel frames ${travel.length}, longest interval ${Math.round(Math.max(...intervals))} ms` })
    expect(opening).toBeGreaterThanOrEqual(100 + 650 + 120 - 50)
    expect(opening).toBeLessThan(3000)
    await shot(page, info, `stack-rest-${width}`)

    // Stop the exit timer while inspecting both sheets and capturing the same point in their motion.
    await page.clock.install()
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 2000))
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    for (const sheet of [members, decks]) await expect(sheet).toHaveAttribute('inert')
    // #548: only the deck sheet rolls up, after its content fade. The member sheet beneath rests where it was, with its
    // content, and disappears at once as the deck sheet starts to roll.
    expect(await unrollAt(decks, 0)).toMatchObject({ count: 3, rollTop: -7 })
    expect(await vanishAt(members, 119)).toEqual({ count: 1, visibility: 'visible', transform: 'none', ink: 1 })
    expect(await vanishAt(members, 121)).toEqual({ count: 1, visibility: 'hidden', transform: 'none', ink: 1 })
    const closing = await unrollAt(decks, 120 + 300)
    expect(closing.rollTop).toBeGreaterThan(0)
    expect(closing.rollTop).toBeLessThan(closing.height - 11)
    await shot(page, info, `stack-closing-${width}`)
    await page.clock.runFor(700)
    await leftAll(page)
    await expect(page.getByRole('button', { name: 'Deck auswählen' })).toBeFocused()
  })
}

for (const [width, height] of [[390, 844], [1280, 844]]) {
  test(`a deck sheet whose decks answer promptly unrolls straight to the size of the list at ${width}×${height}px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await mockApi(page, { memberDecks: () => new Promise<void>(resolve => setTimeout(resolve, 150)) })
    await page.goto(`/playgroups/${group.id}/games/new`)
    await page.getByRole('button', { name: 'Spieler 1 auswählen' }).click()
    const members = page.locator('[aria-labelledby^="member-picker"]')
    await unrolled(members)
    const recording = recordOpening(page)
    await members.getByRole('button', { name: /^Aragorn · / }).click()
    const frames = await recording
    const phases = frames.map(frame => frame.phase).filter((phase, i, all) => phase !== all[i - 1])
    expect(phases).toEqual(['waiting', 'closed', 'travel', 'reveal', 'open'])
    // The list is in place when the closed roll appears; from then on the sheet never changes its bounds.
    const shown = frames.filter(frame => frame.phase !== 'waiting')
    const rest = shown.at(-1)!
    for (const frame of shown) {
      expect(frame.list).toBe(true)
      expect(frame).toMatchObject({ height: rest.height, width: rest.width })
      // #543: read back through the sheet's transform, which WebKit snaps to a fraction of a pixel.
      expect(frame.top).toBeCloseTo(rest.top, 0)
    }
  })
}

/**
 * Starts watching for a parchment dialog and returns how to read the state it was first committed in, observed before
 * the browser painted it.
 */
async function watchFirstState(page: Page, selector: string) {
  await page.evaluate(found => {
    (window as unknown as { firstState: Promise<unknown> }).firstState = new Promise(resolve => {
      const observer = new MutationObserver(() => {
        const paper = document.querySelector(found)
        if (!paper) return
        observer.disconnect()
        resolve({ phase: paper.getAttribute('data-phase'), list: !!paper.querySelector('[aria-label^="Decks von"]'),
          ink: Math.max(...Array.from(paper.children).filter(child => !child.hasAttribute('data-roll-track')).map(child => Number(getComputedStyle(child).opacity))) })
      })
      observer.observe(document.body, { childList: true, subtree: true })
    })
  }, selector)
  return () => page.evaluate(() => (window as unknown as { firstState: Promise<unknown> }).firstState)
}

test('repeated and cached openings run the whole sequence; closing during the opening never shows the content (#509)', async ({ page }) => {
  await mockApi(page)
  await page.goto(`/playgroups/${group.id}/games/new`)
  await choose(page, 1, 1)
  for (const round of [1, 2]) {
    await page.getByRole('button', { name: 'Spieler 1 bearbeiten' }).click()
    const first = await watchFirstState(page, '[aria-labelledby^="deck-picker"]')
    await page.getByRole('button', { name: 'Deck ändern' }).click()
    // The member's decks are cached: the list is ready at once, yet the sheet opens blank from the closed roll.
    const decks = page.getByRole('dialog', { name: 'Deck auswählen' })
    expect(await first(), `round ${round}`).toEqual({ phase: 'closed', list: true, ink: 0 })
    await unrolled(decks)
    if (round === 1) {
      await decks.getByRole('button', { name: /Commander Aragorn/ }).click()
      await leftAll(page)
      continue
    }
    // Closing a revealed sheet: the content has faded before the roll leaves the top edge.
    const frames = await decks.evaluate(async paper => {
      const roll = paper.querySelector('[data-parchment-roll]')!
      paper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      const seen: { rollTop: number; ink: number }[] = []
      while (paper.isConnected) {
        seen.push({ rollTop: Math.round((roll.getBoundingClientRect().top - paper.getBoundingClientRect().top + new DOMMatrixReadOnly(getComputedStyle(paper).transform).m42) * 100) / 100,
          ink: Math.max(...Array.from(paper.children).filter(child => !child.hasAttribute('data-roll-track')).map(child => Number(getComputedStyle(child).opacity))) })
        await new Promise(requestAnimationFrame)
      }
      return seen
    })
    const top = frames[0].rollTop
    expect(frames[0].ink).toBe(1)
    expect(frames.some(frame => frame.rollTop > top + 20)).toBe(true)
    for (const frame of frames.filter(frame => frame.rollTop > top + 1)) expect(frame.ink).toBe(0)
    await expect(page.getByRole('button', { name: 'Deck ändern' })).toBeFocused()
  }
  // Escape while the blank sheet travels: it rolls down from where it is, its content never shows.
  await page.getByRole('button', { name: 'Spieler 2 auswählen' }).click()
  const members = page.getByRole('dialog', { name: 'Gruppenmitglied auswählen' })
  await expect(members).toHaveAttribute('data-phase', 'travel')
  const closing = await members.evaluate(async paper => {
    paper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    const inks: number[] = []
    while (paper.isConnected) {
      inks.push(Math.max(...Array.from(paper.children).filter(child => !child.hasAttribute('data-roll-track')).map(child => Number(getComputedStyle(child).opacity))))
      await new Promise(requestAnimationFrame)
    }
    return inks
  })
  expect(Math.max(...closing)).toBe(0)
  await expect(page.getByRole('button', { name: 'Spieler 2 auswählen' })).toBeFocused()
  // Reopened at once by keyboard: one fresh opening, no stale sheet left behind.
  await page.keyboard.press('Enter')
  await expect(members).toHaveAttribute('data-phase', 'closed')
  await unrolled(members)
  await expect(page.locator('[data-parchment-dialog]')).toHaveCount(1)
  await expect(members.getByRole('button', { name: /^Gandalf · / })).toBeVisible()
})

test('another member returns to the same filtered list, scroll position and choice (#480)', async ({ page }) => {
  const many = [...group.members, ...Array.from({ length: 12 }, (_, i) => ({ userId: id(40 + i), username: `Hobbit ${i + 1}`, role: 'MEMBER', quickProfile: false }))]
  await page.setViewportSize({ width: 320, height: 640 })
  await mockApi(page, { members: many })
  await page.goto(`/playgroups/${group.id}/games/new`)
  await page.getByRole('button', { name: 'Spieler 1 auswählen' }).click()
  const members = page.getByRole('dialog', { name: 'Gruppenmitglied auswählen' })
  await unrolled(members)
  const search = members.getByRole('searchbox', { name: 'Mitglied suchen' })
  await search.fill('Hobbit')
  const choice = members.getByRole('button', { name: /^Hobbit 10 · / })
  await choice.scrollIntoViewIfNeeded()
  const scroll = () => members.locator('.MuiDialogContent-root').evaluate(list => list.scrollTop)
  const position = await scroll()
  expect(position).toBeGreaterThan(0)
  await choice.click()
  const decks = page.getByRole('dialog', { name: 'Deck auswählen' })
  await unrolled(decks)
  await expect(decks.getByText('Keine Decks verfügbar')).toBeVisible()
  await decks.getByRole('button', { name: 'Anderes Mitglied auswählen' }).click()
  await expect(search).toHaveValue('Hobbit')
  await expect(choice).toBeFocused()
  expect(await scroll()).toBe(position)
  expect(await unrollAt(members)).toMatchObject({ count: 0, rollTop: -7 })
  await expect(page.locator('[data-parchment-dialog]')).toHaveCount(1)
  await search.fill('Gandalf')
  await members.getByRole('button', { name: /^Gandalf · / }).click()
  await expect(decks.getByRole('button', { name: /Commander Gandalf/ })).toBeVisible()
})

test('under reduced motion the leave dialog appears at rest, unstamped, and leaves at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockApi(page)
  await page.goto(`/playgroups/${group.id}/games/new`)
  await choose(page, 1, 1)
  await page.getByRole('link', { name: 'Zur Spielehistorie' }).click()
  const sheet = page.getByRole('dialog', { name: 'Änderungen verwerfen?' })
  await expect(sheet.getByRole('button', { name: 'Verwerfen und verlassen' })).toBeVisible()
  expect(await unrollAt(sheet)).toMatchObject({ count: 0, rollTop: -7, clip: 'none' })
  expect((await stamps(sheet)).flat()).toEqual([])
  const closing = await sheet.evaluate(async paper => {
    paper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await new Promise(requestAnimationFrame)
    return paper.isConnected ? paper.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSAnimation).length : 0
  })
  expect(closing).toBe(0)
  await leftAll(page)
})

test('under forced colours the sheet has a system border and the seal stays visible and operable', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Forced colours are emulated in Chromium only.')
  await page.emulateMedia({ forcedColors: 'active' })
  await mockApi(page)
  await page.goto(`/playgroups/${group.id}/games/${game.id}`)
  await page.getByRole('button', { name: 'Spiel löschen' }).click()
  const sheet = page.getByRole('dialog', { name: 'Spiel endgültig löschen?' })
  await finish(sheet)
  expect(await sheet.evaluate(paper => [getComputedStyle(paper, '::before').display, getComputedStyle(paper.querySelector('[data-parchment-roll]')!).display])).toEqual(['none', 'none'])
  const seal = sheet.getByRole('button', { name: 'Endgültig löschen' })
  await expect(seal).toBeVisible()
  expect((await seal.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await seal.focus()
  await expect(seal).toBeFocused()
})

test('nothing in a dialog is activated before it shows, not even by a click that skips the hit test (#509)', async ({ page }) => {
  await mockApi(page)
  const deletes: string[] = []
  page.on('request', request => { if (request.method() === 'DELETE') deletes.push(request.url()) })
  await page.goto(`/playgroups/${group.id}/games/${game.id}`)
  await expect(page.getByRole('button', { name: 'Spiel löschen' })).toBeVisible()
  // From the click that opens it, every frame until the seal is on the paper, a click is dispatched straight to the
  // seal in real time.
  const tried = page.evaluate(async () => {
    Array.from(document.querySelectorAll('button')).find(button => button.textContent?.trim() === 'Spiel löschen')!.click()
    const find = () => document.querySelector('[role="dialog"][aria-labelledby="delete-game-title"]')
    while (!find()) await new Promise(requestAnimationFrame)
    const paper = find()!
    const button = paper.querySelector<HTMLButtonElement>('button[aria-label="Endgültig löschen"]')!
    const wax = button.querySelector('.wax-seal')!
    const seen: { phase: string | null; seal: number }[] = []
    // The seal turns opaque about 90 ms after the sheet opens. On a heavy page (the stone wall behind game details,
    // #522) a slow WebKit frame can swallow that window, so the stamp is held still once the content fades in until
    // a few frames of the open sheet with its unstamped seal have been tried, then it resumes in real time.
    let held: Animation[] | null = null
    let openUnstamped = 0
    for (let seal = Number(getComputedStyle(wax).opacity); paper.getAttribute('data-phase') !== 'open' || seal < 1; seal = Number(getComputedStyle(wax).opacity)) {
      const phase = paper.getAttribute('data-phase')
      if (phase === 'open' && seal < 1) openUnstamped++
      if (held === null && (phase === 'reveal' || phase === 'open') && seal < 1) {
        const stamp = button.getAnimations({ subtree: true })
        if (stamp.length) { stamp.forEach(animation => animation.pause()); held = stamp }
      }
      if (held?.length && openUnstamped >= 3) { held.forEach(animation => animation.play()); held = [] }
      seen.push({ phase, seal })
      button.click()
      await new Promise(requestAnimationFrame)
    }
    return seen
  })
  const sheet = page.getByRole('dialog', { name: 'Spiel endgültig löschen?' })
  const seal = sheet.getByRole('button', { name: 'Endgültig löschen' })
  await expect(sheet.getByRole('button', { name: 'Abbrechen' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(seal).toBeFocused()
  // Enter at the start of the content fade, with the seal still transparent.
  await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.getAttribute('data-phase') === 'reveal', null, { polling: 'raf' })
  await page.keyboard.press('Enter')
  const seen = await tried
  expect(new Set(seen.map(frame => frame.phase))).toEqual(new Set(['closed', 'travel', 'reveal', 'open']))
  expect(seen.some(frame => frame.phase === 'open' && frame.seal < 1)).toBe(true)
  await expect(sheet).toHaveAttribute('data-phase', 'open')
  expect(deletes).toEqual([])
  // Once the seal shows, the same key deletes the game.
  await page.keyboard.press('Enter')
  await expect.poll(() => deletes.length).toBe(1)
})

test('dismissing while the content fades in never makes ink or an unstamped seal more visible (#509)', async ({ page }) => {
  await mockApi(page)
  await page.goto(`/playgroups/${group.id}/games/${game.id}`)
  await page.getByRole('button', { name: 'Spiel löschen' }).click()
  const sheet = page.getByRole('dialog', { name: 'Spiel endgültig löschen?' })
  await expect(sheet).toHaveAttribute('data-phase', /closed|travel/)
  const frames = await sheet.evaluate(async paper => {
    while (paper.getAttribute('data-phase') !== 'reveal') await new Promise(requestAnimationFrame)
    const title = paper.querySelector('#delete-game-title')!
    const wax = paper.querySelector('.wax-seal')!
    const actions = wax.closest('.MuiDialogActions-root')!
    const seen: { title: number; seal: number }[] = []
    const look = () => seen.push({ title: Number(getComputedStyle(title).opacity),
      seal: Number(getComputedStyle(wax).opacity) * Number(getComputedStyle(actions).opacity) })
    look()
    paper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    while (paper.isConnected) {
      await new Promise(requestAnimationFrame)
      if (paper.isConnected) look()
    }
    return seen
  })
  expect(frames.length).toBeGreaterThan(5)
  expect(frames[0].title).toBeLessThan(1)
  for (const [i, frame] of frames.entries()) if (i) {
    expect(frame.title, `frame ${i}`).toBeLessThanOrEqual(frames[i - 1].title + 0.001)
    expect(frame.seal, `frame ${i}`).toBeLessThanOrEqual(frames[i - 1].seal + 0.001)
  }
  // The seal was still waiting for its stamp: it never appears.
  expect(Math.max(...frames.map(frame => frame.seal))).toBe(0)
})

test('Escape while the stacked deck sheet still unrolls rolls it up at once; the member sheet disappears at once (#548)', async ({ page }) => {
  await mockApi(page)
  await page.goto(`/playgroups/${group.id}/games/new`)
  await page.getByRole('button', { name: 'Spieler 1 auswählen' }).click()
  const members = page.locator('[aria-labelledby^="member-picker"]')
  const decks = page.locator('[aria-labelledby^="deck-picker"]')
  await unrolled(members)
  await members.getByRole('button', { name: /^Aragorn · / }).click()
  await expect(decks).toHaveAttribute('data-phase', 'travel')
  const closing = await page.evaluate(async () => {
    const [lower, upper] = ['member-picker', 'deck-picker'].map(id => document.querySelector(`[aria-labelledby^="${id}"]`)!)
    upper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await new Promise(resolve => setTimeout(resolve, 0))
    const delay = (sheet: Element) => Math.max(...sheet.getAnimations({ subtree: true })
      .filter(animation => (animation.effect as KeyframeEffect).target === sheet).map(animation => Number(animation.effect!.getTiming().delay)))
    const delays = [delay(lower), delay(upper)]
    const started = performance.now()
    const left: (number | null)[] = [null, null]
    let upperInk = 0, lowerShown = 0
    while (left.includes(null) && performance.now() - started < 3000) {
      await new Promise(requestAnimationFrame)
      for (const [i, sheet] of [lower, upper].entries()) if (left[i] === null && !sheet.isConnected) left[i] = performance.now() - started
      if (lower.isConnected && getComputedStyle(lower).visibility !== 'hidden') lowerShown = Math.max(lowerShown, Number(getComputedStyle(lower).opacity))
      if (upper.isConnected) upperInk = Math.max(upperInk, ...Array.from(upper.children)
        .filter(child => !child.hasAttribute('data-roll-track')).map(child => Number(getComputedStyle(child).opacity)))
    }
    return { delays, left, upperInk, lowerShown }
  })
  // The blank deck sheet rolls up at once and the member sheet beneath disappears at once; both leave together.
  expect(closing.delays).toEqual([0, 0])
  expect(closing.lowerShown).toBe(0)
  expect(closing.upperInk).toBe(0)
  expect(closing.left.every(time => time !== null)).toBe(true)
  expect(Math.abs(closing.left[0]! - closing.left[1]!)).toBeLessThan(50)
  await expect(page.getByRole('button', { name: 'Deck auswählen' })).toBeFocused()
})

test('choosing a deck rolls up only the deck sheet while nothing beneath moves; then the seat takes the deck (#548)', async ({ page }) => {
  await mockApi(page)
  await page.goto(`/playgroups/${group.id}/games/new`)
  await page.getByRole('button', { name: 'Spieler 1 auswählen' }).click()
  const members = page.getByRole('dialog', { name: 'Gruppenmitglied auswählen' })
  await unrolled(members)
  await members.getByRole('button', { name: /^Aragorn · / }).click()
  const decks = page.getByRole('dialog', { name: 'Deck auswählen' })
  await unrolled(decks)
  const entry = decks.getByRole('button', { name: 'Commander Aragorn · Deck Aragorn' })
  // Watches every frame from the click until both sheets have left: which sheets animate, whether anything on the page
  // beneath animates, and whether the seat card changes.
  const watching = page.evaluate(async firelight => {
    const [lower, upper] = ['member-picker', 'deck-picker'].map(id => document.querySelector(`[aria-labelledby^="${id}"]`)!)
    const seat = document.querySelector('section[aria-label="Spieler 1"]')!
    const before = { html: seat.innerHTML, height: seat.getBoundingClientRect().height }
    while (!upper.hasAttribute('inert')) await new Promise(requestAnimationFrame)
    const frames: { lower: string; upper: number; lowerShown: boolean; beneath: string[]; seatChanged: boolean }[] = []
    while (upper.isConnected || lower.isConnected) {
      const own = (sheet: Element) => sheet.getAnimations({ subtree: true }).filter(animation => (animation.effect as KeyframeEffect).target === sheet)
      const ink = (sheet: Element) => Math.min(...Array.from(sheet.children).filter(child => !child.hasAttribute('data-roll-track'))
        .map(child => Number(getComputedStyle(child).opacity)))
      frames.push({
        // The member sheet's own state: rolling up or not, its transform and its content's opacity.
        lower: lower.isConnected ? `${lower.hasAttribute('data-rolling-up')} ${getComputedStyle(lower).transform} ${ink(lower)}` : 'false none 1',
        upper: upper.isConnected ? own(upper).length : 0,
        lowerShown: lower.isConnected && getComputedStyle(lower).visibility !== 'hidden',
        beneath: document.getAnimations().filter(animation => animation.id !== firelight && animation.playState === 'running')
          .map(animation => (animation.effect as KeyframeEffect).target).filter(target => target && !target.closest('[data-parchment-dialog]'))
          .map(target => `${target!.tagName.toLowerCase()}.${Array.from(target!.classList).join('.')}`),
        seatChanged: seat.innerHTML !== before.html || seat.getBoundingClientRect().height !== before.height,
      })
      await new Promise(requestAnimationFrame)
    }
    return frames
  }, 'stone-firelight')
  await entry.click()
  const frames = await watching
  expect(frames.length).toBeGreaterThan(5)
  for (const [i, frame] of frames.entries()) {
    // Only the deck sheet rolls up; the member sheet neither moves nor fades its content.
    expect(frame.lower, `frame ${i}`).toBe('false none 1')
    expect(frame.beneath, `frame ${i}`).toEqual([])
    expect(frame.seatChanged, `frame ${i}`).toBe(false)
  }
  expect(frames.some(frame => frame.upper === 3)).toBe(true)
  // The member sheet stays while the deck content fades, then disappears at once.
  expect(frames[0].lowerShown).toBe(true)
  expect(frames.some(frame => frame.upper === 3 && !frame.lowerShown)).toBe(true)
  // Then the seat shows the deck and collapses, and its toggle takes the focus.
  const toggle = page.getByRole('button', { name: 'Spieler 1 bearbeiten' })
  await expect(toggle).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('region', { name: 'Spieler 1' }).getByText('Commander Aragorn')).toBeVisible()
})
