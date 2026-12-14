import { expect, test, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const card = (name: string, position: number, role?: string) => ({
  name, position, oracleId: id(100 + position), scryfallCardId: id(10 + position),
  selectionRef: { scryfallCardId: id(10 + position) }, canBeSoleCommander: true,
  requiresChosenColor: false, chosenColor: null, colorIdentity: ['U'], effectiveColorIdentity: ['U'],
  pairing: { roles: role ? [role] : [], partnerWith: [], variants: [] },
  artworkFaceIndex: null, artCropUrl: `https://cards.scryfall.io/editor-${position}.svg`,
  illustrationId: null, artist: null, scryfallUri: null, cardFaces: null,
})
const first = card('LongnamedCommanderWithNoSpacesBeyondTheAvailableWidth', 1, 'PARTNER')
const second = card('Second Commander', 2, 'PARTNER')
const companion = card('Sample Companion', 3)
const doctor = card('The Doctor', 4, 'DOCTOR')
const deck = { id: id(2), name: 'Sample deck', format: 'COMMANDER', commanders: [first, second], companion,
  manaBoxUrl: 'https://manabox.app/decks/Synthetic_123', colorIdentity: ['U'], everUsed: false, archived: false }
const editPath = `/decks/${deck.id}/edit`
const stone = '[data-stone-backdrop]'
const form = (page: Page) => page.getByRole('form')
const nameInput = (page: Page) => page.getByRole('textbox', { name: 'Deckname' })
const cancel = (page: Page) => form(page).getByRole('button', { name: 'Abbrechen', exact: true })
const search = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true })

async function fixture(page: Page) {
  const state = { deck, readStatus: 200, writeStatus: 200, writes: 0, beforeRead: async () => {}, beforeWrite: async () => {} }
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    const method = route.request().method()
    if (method === 'POST' || method === 'PUT') {
      state.writes++
      await state.beforeWrite()
      if (state.writeStatus >= 400) return route.fulfill({ status: state.writeStatus, json: {} })
      state.deck = { ...state.deck, name: route.request().postDataJSON().name }
      return route.fulfill({ status: method === 'POST' ? 201 : 200, json: state.deck })
    }
    if (url.pathname === '/api/decks') {
      await state.beforeRead()
      return route.fulfill({ status: state.readStatus, json: state.readStatus === 200 ? [state.deck] : {} })
    }
    const query = url.searchParams.get('q')
    const body = url.pathname === '/api/me' ? { id: id(1), username: 'Owner' }
      : url.pathname === '/api/csrf' ? { headerName: 'X-CSRF-TOKEN', token: 'test-token' }
      : url.pathname === '/api/groups' ? []
      : url.pathname.endsWith('/artworks') ? [first, second, companion, doctor].filter(option => url.pathname.includes(option.scryfallCardId))
      : url.pathname.endsWith('/commanders') ? query === 'Doctor' ? [doctor] : query === 'Second' ? [second] : [first]
      : url.pathname.endsWith('/companions') ? [companion] : null
    await route.fulfill({ status: body === null ? 404 : 200, json: body ?? {} })
  })
  await page.route('https://cards.scryfall.io/**', route => {
    const color = route.request().url().endsWith('2.svg') ? '#725849' : '#355762'
    return route.fulfill({ contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="${color}"/><path d="M0 245L160 80L240 155L380 35L600 260V300H0Z" fill="#91a198"/></svg>` })
  })
  return state
}

async function choose(page: Page, input: string, query: string, name: string) {
  await search(page, input).fill(query)
  await page.getByRole('option', { name, exact: true }).click()
}

function seal(page: Page, label: string) {
  return form(page).getByRole('button', { name: label, exact: true })
}

async function expectSeal(page: Page, label: string, caption: string, type = 'button') {
  const button = seal(page, label)
  await expect(button).toHaveAttribute('type', type)
  await expect(button.locator('.wax-caption')).toHaveText(caption)
  const bounds = (await button.boundingBox())!
  expect(Math.min(bounds.width, bounds.height)).toBeGreaterThanOrEqual(44)
  return button
}

for (const width of [320, 390]) {
  test(`create, contextual seals, validation and dirty cancel at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const state = await fixture(page)
    await page.goto('/decks/new')
    await expect(page.locator(stone)).toHaveCount(1)
    await expect(page.locator('[data-firelight-edges]')).toHaveCount(0)
    await expect(await expectSeal(page, 'Deck erstellen', 'Deck erstellen', 'submit')).toBeDisabled()
    await choose(page, 'Commander', 'Doctor', doctor.name)
    await (await expectSeal(page, "+ Doctor's companion hinzufügen", "Doctor's companion hinzufügen")).click()
    await expect(search(page, "Doctor's companion")).toBeFocused()
    await page.getByRole('button', { name: 'Commander ändern', exact: true }).click()
    await search(page, 'Commander').fill('Partner')
    const longSuggestion = page.getByRole('option', { name: first.name, exact: true })
    await expect(longSuggestion).toBeVisible()
    const { scrollWidth, clientWidth } = await longSuggestion.evaluate(row => ({
      scrollWidth: row.scrollWidth, clientWidth: row.clientWidth,
    }))
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
    await longSuggestion.click()
    await (await expectSeal(page, '+ Zweiten Commander hinzufügen', 'Zweiten Commander hinzufügen')).click()
    await expect(search(page, 'Zweiter Commander')).toBeFocused()
    await choose(page, 'Zweiter Commander', 'Second', second.name)
    await (await expectSeal(page, '+ Companion hinzufügen', 'Companion hinzufügen')).click()
    await expect(search(page, 'Companion')).toBeFocused()
    await choose(page, 'Companion', 'Sample', companion.name)
    const preview = page.getByRole('group', { name: 'Artwork-Vorschau' })
    await expect(preview.getByRole('button')).toHaveCount(3)
    const [left, right, small] = await Promise.all((await preview.getByRole('button').all()).map(button => button.boundingBox()))
    expect(left!.x + left!.width).toBeLessThan(right!.x)
    expect(small!.height).toBeLessThan(left!.height)
    await nameInput(page).fill('Draft deck')
    const submit = seal(page, 'Deck erstellen')
    await expect(submit).toBeEnabled()
    const manaBox = page.getByRole('textbox', { name: 'ManaBox-Link' })
    await manaBox.pressSequentially('invalid')
    await expect(manaBox).toHaveValue('invalid')
    await expect(submit).toBeDisabled()
    await manaBox.press('Tab')
    await expect(manaBox).toHaveAttribute('aria-invalid', 'true')
    await manaBox.clear()
    await expect(submit).toBeEnabled()

    const artworkTarget = preview.getByRole('button', { name: 'Artwork für Second Commander wählen' })
    await artworkTarget.click()
    await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click()
    await expect(artworkTarget).toBeFocused()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    for (const paper of await form(page).locator('section').all()) {
      expect(await paper.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
    }
    await (await expectSeal(page, 'Abbrechen', 'Abbrechen')).click()
    const leave = page.getByRole('dialog', { name: 'Änderungen verwerfen?' })
    await expect(leave.getByRole('button', { name: 'Weiter bearbeiten' })).toBeFocused()
    await leave.getByRole('button', { name: 'Weiter bearbeiten' }).click()
    await expect(nameInput(page)).toHaveValue('Draft deck')
    expect(state.writes).toBe(0)
    await cancel(page).click()
    await leave.getByRole('button', { name: 'Änderungen verwerfen' }).click()
    await expect(page).toHaveURL(/\/decks$/)
    // The collection keeps the one shared wall (#503).
    await expect(page.locator(stone)).toHaveCount(1)
    expect(state.writes).toBe(0)
  })
}

test('creates a personal deck once through the submit seal', async ({ page }) => {
  const state = await fixture(page)
  await page.goto('/decks/new')
  await nameInput(page).fill('New deck')
  await choose(page, 'Commander', 'Partner', first.name)
  await seal(page, 'Deck erstellen').click()
  await expect(page).toHaveURL(/\/decks$/)
  await expect(page.locator(stone)).toHaveCount(1)
  expect(state.writes).toBe(1)
  expect(state.deck.name).toBe('New deck')
})

test.describe('desktop personal deck editor', () => {
  test.use({ isMobile: false, hasTouch: false, viewport: { width: 1280, height: 900 } })

  test('locks and archived state survive loading, retry and access loss', async ({ page }) => {
    const state = await fixture(page)
    state.deck = { ...deck, archived: true, everUsed: true }
    let resolveRead!: () => void
    state.beforeRead = () => new Promise(resolve => { resolveRead = resolve })
    state.readStatus = 500
    await page.goto(editPath)
    await expect(page.getByText('Deck wird geladen…').locator('xpath=ancestor::*[@data-parchment-sheet]')).toBeVisible()
    await expect(page.locator(stone)).toHaveCount(1)
    await expect.poll(() => typeof resolveRead).toBe('function')
    resolveRead()
    await expect(page.getByRole('alert')).toContainText('Dieses Deck ist nicht verfügbar')
    state.beforeRead = async () => {}
    state.readStatus = 200
    await page.getByRole('button', { name: 'Erneut prüfen' }).click()
    await expect(page.getByText('Archiviertes Deck')).toBeVisible()
    const locked = form(page).getByRole('button', { name: 'Commander 2 ändern (gesperrt)' })
    await expect(locked).toHaveAttribute('aria-disabled', 'true')
    await locked.press('Enter')
    await expect(page.getByText(/dieses Deck wurde bereits gespielt/)).toBeVisible()
    await expect(form(page).getByRole('button', { name: /hinzufügen/ })).toHaveCount(0)
    await nameInput(page).fill('Changed name')
    state.writeStatus = 403
    await seal(page, 'Änderungen speichern').click()
    await expect(page.getByText(/du hast keinen Zugriff mehr/)).toBeVisible()
    await expect(nameInput(page)).toHaveCount(0)
    await expect(page.locator(stone)).toHaveCount(1)
    await page.getByRole('link', { name: 'Zur Deckübersicht' }).click()
    await page.getByRole('dialog', { name: 'Änderungen verwerfen?' }).getByRole('button', { name: 'Änderungen verwerfen' }).click()
    await expect(page).toHaveURL(/\/decks$/)
    // The collection keeps the one shared wall (#503).
    await expect(page.locator(stone)).toHaveCount(1)
  })

  test('busy save and uncertain reconciliation keep native submit eligibility', async ({ page }) => {
    const state = await fixture(page)
    let release!: () => void
    state.beforeWrite = () => new Promise(resolve => { release = resolve })
    state.writeStatus = 500
    await page.goto(editPath)
    await expect(nameInput(page)).toHaveValue(deck.name)
    await expect(cancel(page)).toBeEnabled()
    await cancel(page).click()
    await expect(page).toHaveURL(/\/decks$/)
    // The collection keeps the one shared wall (#503).
    await expect(page.locator(stone)).toHaveCount(1)
    expect(state.writes).toBe(0)
    await page.goto(editPath)
    await nameInput(page).fill('Updated deck')
    await seal(page, 'Änderungen speichern').click()
    const busy = await expectSeal(page, 'Wird gespeichert…', 'Wird gespeichert…', 'submit')
    await expect(busy).toHaveAttribute('aria-busy', 'true')
    await expect(busy).toBeDisabled()
    await expect(cancel(page)).toBeDisabled()
    await expect.poll(() => typeof release).toBe('function')
    release()
    await expect(seal(page, 'Speichern erst nach Statusprüfung')).toBeDisabled()
    await nameInput(page).press('Enter')
    expect(state.writes).toBe(1)
    await page.getByRole('button', { name: 'Gespeicherten Stand prüfen' }).click()
    await expect(seal(page, 'Änderungen speichern')).toBeEnabled()
    state.beforeWrite = async () => {}
    state.writeStatus = 200
    await seal(page, 'Änderungen speichern').click()
    await expect(page).toHaveURL(/\/decks$/)
    expect(state.writes).toBe(2)
  })
})

test('forced colors mark keyboard focus, the selected format and the active search option', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' })
  await fixture(page)
  await page.goto('/decks/new')
  const selected = page.getByRole('radio', { name: 'Commander', exact: true })
  await expect(selected).toHaveCSS('border-top-width', '2px')
  await expect(page.locator('[data-stone-firelight]')).toBeHidden()
  await page.keyboard.press('Tab')
  await cancel(page).focus()
  await expect(cancel(page)).toHaveCSS('outline-width', '3px')

  await page.route('**/api/scryfall/commanders?**', route => route.fulfill({ json: [first, second] }))
  const commander = search(page, 'Commander')
  await commander.fill('Commander')
  const firstOption = page.getByRole('option', { name: first.name, exact: true })
  const secondOption = page.getByRole('option', { name: second.name, exact: true })
  await expect(firstOption).toHaveAttribute('aria-selected', 'true')
  await expect(firstOption).toHaveCSS('outline-style', 'solid')
  await expect(secondOption).toHaveCSS('outline-style', 'none')
  await commander.press('ArrowDown')
  await expect(firstOption).toHaveCSS('outline-style', 'none')
  await expect(secondOption).toHaveAttribute('aria-selected', 'true')
  await expect(secondOption).toHaveCSS('outline-style', 'solid')
  await commander.press('Enter')
  await expect(form(page).getByText(second.name, { exact: true })).toBeVisible()
})

for (const [name, width, height] of [['phone', 390, 844], ['desktop', 1280, 900]] as const) {
  test.describe(`capture ${name}`, () => {
    test.use({ isMobile: name === 'phone', hasTouch: name === 'phone', viewport: { width, height } })
    test('captures personal create and edit against synthetic data', async ({ page }, info) => {
      const directory = process.env.MTG_SCREENSHOTS
      test.skip(!directory, 'Set MTG_SCREENSHOTS to capture comparison images.')
      await mkdir(directory!, { recursive: true })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await fixture(page)
      for (const [view, url] of [['new', '/decks/new'], ['edit', editPath]]) {
        await page.goto(url)
        await expect(nameInput(page)).toBeVisible()
        if (view === 'edit') {
          const artwork = page.getByRole('group', { name: 'Artwork-Vorschau' }).locator('img')
          await expect(artwork).toHaveCount(3)
          await expect.poll(() => artwork.evaluateAll(images => images.every(image => (image as HTMLImageElement).naturalWidth > 0))).toBe(true)
        }
        await page.screenshot({ fullPage: true, path: path.join(directory!, `${info.project.name}-${view}-${name}.png`) })
      }
    })
  })
}
