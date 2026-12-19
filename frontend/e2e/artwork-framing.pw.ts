import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const card = (name: string, position: number) => ({
  name, position, oracleId: id(100 + position), scryfallCardId: id(10 + position),
  selectionRef: { scryfallCardId: id(10 + position) }, canBeSoleCommander: true,
  requiresChosenColor: false, chosenColor: null, colorIdentity: ['U'], effectiveColorIdentity: ['U'],
  pairing: { roles: ['PARTNER'], partnerWith: [], variants: [] },
  artworkFaceIndex: null, artCropUrl: `https://cards.scryfall.io/fixture-${position}.svg`,
  illustrationId: null, artist: 'Synthetic', scryfallUri: null, cardFaces: null,
})
const deck = { id: id(2), name: 'Sternenwacht', format: 'COMMANDER', commanders: [card('Mira', 1), card('Elio', 2)],
  companion: card('Nox', 3), manaBoxUrl: null, colorIdentity: ['U'], everUsed: true, archived: false }

// A synthetic owl near the top edge of the source image.
const scene = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#132340"/><stop offset="1" stop-color="#549f98"/></linearGradient></defs>
  <rect width="800" height="600" fill="url(#sky)"/>
  <circle cx="401" cy="142" r="127" fill="#ffdb93"/>
  <path fill="#33607a" d="M0 180L205 370L270 319L500 460L736 210L800 275V600H0"/>
  <path fill="#153d48" d="M0 338L151 427L340 356L620 520L800 300V600H0"/>
  <path stroke="#102435" stroke-width="24" fill="none" d="M0 460Q350 251 800 407M210 369L92 250M622 365L800 210"/>
  <ellipse cx="400" cy="231" rx="93" ry="129" fill="#452f43"/>
  <ellipse cx="400" cy="229" rx="62" ry="111" fill="#c37448"/>
  <path fill="#652f38" d="M300 37L359 70Q400 55 441 70L500 37L490 137Q400 260 310 137Z"/>
  <path fill="#ffdaa3" d="M315 88Q365 73 400 124Q435 73 485 88Q477 169 400 188Q323 169 315 88"/>
  <g fill="#132340" stroke="#e89c46" stroke-width="7"><circle cx="361" cy="123" r="22"/><circle cx="439" cy="123" r="22"/></g>
  <g fill="white"><circle cx="366" cy="116" r="6"/><circle cx="444" cy="116" r="6"/></g>
  <path fill="#e89c46" d="M386 151L400 137L414 151L400 180Z"/>
  <path fill="#fac886" d="M177 113L181 132L200 136L181 140L177 159L173 140L154 136L173 132ZM654 49L657 67L675 70L657 73L654 91L651 73L633 70L651 67Z"/>
</svg>`

async function setup(page: Page) {
  let saved = deck
  const writes: unknown[] = []
  await page.route('https://cards.scryfall.io/**', route => route.fulfill({ contentType: 'image/svg+xml', body: scene }))
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url()).pathname
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON()
      writes.push(body)
      const commanders = saved.commanders.map((item, index) => ({ ...item, ...body.commanders[index] }))
      saved = { ...saved, commanders }
      return route.fulfill({ json: saved })
    }
    const body = url === '/api/me' ? { id: id(1), username: 'Owner' }
      : url === '/api/csrf' ? { headerName: 'X-CSRF-TOKEN', token: 'test-token' }
      : url === '/api/decks' ? [saved] : url === '/api/groups' ? []
      : url.endsWith('/artworks') ? [...deck.commanders, deck.companion].filter(item => url.includes(item.scryfallCardId)) : null
    return route.fulfill({ status: body === null ? 404 : 200, json: body ?? {} })
  })
  await page.goto(`/decks/${deck.id}/edit`)
  return writes
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const adjust = (page: Page) => button(page, 'Ausschnitt anpassen')
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Ausschnitt anpassen' })
const slider = (page: Page) => page.getByRole('slider', { name: 'Zoom' })
const stage = (page: Page) => page.getByRole('group', { name: 'Bild verschieben' })

for (const width of [390, 1280]) {
  test.describe(`Artwork framing at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 }, isMobile: width < 500, hasTouch: width < 500 })
    test('pan, reset, keyboard zoom, cancel, save and reload an older partner deck', async ({ page }, info) => {
      test.setTimeout(60_000)
      const capture = async (label: string) => {
        if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: path.join(process.env.MTG_SCREENSHOTS, `${info.project.name}-${label}-${width}.png`) })
      }
      const writes = await setup(page)
      const trigger = button(page, 'Artwork für Mira wählen')
      await trigger.press('Enter')
      await expect(adjust(page)).toBeEnabled()
      await capture('gallery')
      if (width === 390) await adjust(page).tap()
      else await adjust(page).press('Enter')
      await expect(slider(page)).toBeEnabled()
      await expect(slider(page)).toHaveValue('100')
      await capture('initial')
      await slider(page).press('End')
      await expect(slider(page)).toHaveValue('300')
      const area = (await stage(page).boundingBox())!
      await page.mouse.move(area.x + 50, area.y + 35)
      await page.mouse.down()
      await page.mouse.move(area.x + 70, area.y + 95, { steps: 4 })
      await page.mouse.up()
      await expect.poll(() => stage(page).locator('img').evaluate(img => img.getBoundingClientRect().top - img.parentElement!.getBoundingClientRect().top))
        .toBeGreaterThan(-area.height * 1.5)
      await button(page, 'Zurücksetzen').click()
      await expect(slider(page)).toHaveValue('100')
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toHaveCount(0)
      await expect(adjust(page)).toBeFocused()
      await adjust(page).press('Enter')
      await expect(slider(page)).toBeEnabled()
      await slider(page).press('End')
      for (let i = 0; i < 18; i++) await stage(page).press('ArrowDown')
      const previews = page.getByRole('group', { name: 'Live-Vorschau' }).locator('img')
      await expect(previews).toHaveCount(3)
      await expect.poll(() => previews.evaluateAll(images => images.every(img => {
        const rect = img.getBoundingClientRect(), frame = img.parentElement!.getBoundingClientRect()
        const eye = rect.y + rect.height * 123 / 600
        return Math.abs(rect.width / rect.height - 4 / 3) < 0.01 && rect.width >= frame.width && rect.height >= frame.height
          && eye > frame.top && eye < frame.bottom
      }))).toBe(true)
      await capture('adjust')
      await button(page, 'Übernehmen').press('Enter')
      await expect(adjust(page)).toBeFocused()
      await capture('draft')
      await button(page, 'Fertig').press('Enter')
      await expect(trigger).toBeFocused()
      expect(writes).toEqual([])
      await capture('editor')
      await button(page, 'Änderungen speichern').click()
      await expect.poll(() => writes.length).toBe(1)
      expect(writes[0]).toEqual({ name: deck.name, commanders: [
        { selectionRef: deck.commanders[0].selectionRef, artworkPositionX: 0.5, artworkPositionY: expect.closeTo(0.2), artworkZoom: 3 },
        { selectionRef: deck.commanders[1].selectionRef },
      ] })
      await page.goto('/decks')
      await expect(page.getByAltText('Illustration für Mira')).toHaveCSS('position', 'absolute')
      await expect(page.getByAltText('Illustration für Elio')).toHaveCSS('object-fit', 'contain')
      await capture('saved')
      await button(page, 'Artwork ändern: Sternenwacht').click()
      await button(page, 'Commander Mira').click()
      await adjust(page).click()
      await expect(slider(page)).toHaveValue('300')
      await page.setViewportSize({ width: width === 390 ? 640 : 900, height: 800 })
      await expect(slider(page)).toHaveValue('300')
      await button(page, 'Zurücksetzen').click()
      await button(page, 'Übernehmen').click()
      await button(page, 'Abbrechen').click()
      expect(writes).toHaveLength(1)
    })
  })
}

test('320px quick profile can frame the default printing and read back the new deck without editing rights', async ({ page, browserName }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 320, height: 640 })
  const group = { id: id(3), name: 'Freitag', role: 'OWNER', members: [
    { userId: id(1), role: 'OWNER', username: 'Owner' }, { userId: id(4), role: 'MEMBER', username: 'Gast', quickProfile: true },
  ] }
  const first = deck.commanders[0]
  const member = `/api/groups/${group.id}/members/${id(4)}/decks`
  const create = `/api/groups/${group.id}/quick-profiles/${id(4)}/decks`
  const writes: unknown[] = []
  let saved = { ...deck, commanders: [first], companion: null, everUsed: false }
  await page.route('https://cards.scryfall.io/**', route => route.fulfill({ contentType: 'image/svg+xml', body: scene }))
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url()).pathname
    if (url === create && route.request().method() === 'POST') {
      const body = route.request().postDataJSON()
      writes.push(body)
      saved = { ...saved, commanders: [{ ...first, ...body.commanders[0] }] }
      return route.fulfill({ status: 201, json: saved })
    }
    const body = url === '/api/me' ? { id: id(1), username: 'Owner' }
      : url === '/api/csrf' ? { headerName: 'X-CSRF-TOKEN', token: 'test-token' }
      : url === `/api/groups/${group.id}` ? group
      : url === member || url === create ? [saved]
      : url.endsWith('/artworks') || url.endsWith('/commanders') ? [first] : []
    return route.fulfill({ json: body })
  })
  await page.goto(`/playgroups/${group.id}/members/${id(4)}/decks/new`)
  await page.getByRole('textbox', { name: /Deckname/ }).fill(deck.name)
  await page.getByRole('combobox', { name: 'Commander', exact: true }).fill('Mir')
  await page.getByRole('option', { name: first.name }).tap()
  await expect(page.getByAltText('Illustration für Mira')).toBeVisible()
  await button(page, 'Artwork für Mira wählen').tap()
  await adjust(page).tap()
  await expect(slider(page)).toBeEnabled()
  await expect(dialog(page)).toBeVisible()
  expect(await dialog(page).evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  if (browserName === 'chromium') {
    const session = await page.context().newCDPSession(page)
    const area = (await stage(page).boundingBox())!
    const touches = (spread: number) => [-1, 1].map(side => ({ x: area.x + area.width / 2 + side * spread, y: area.y + area.height / 2 }))
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touches(30) })
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touches(60) })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(slider(page)).toHaveValue('200')
    await button(page, 'Zurücksetzen').tap()
  }
  await button(page, 'Bild nach unten verschieben').tap()
  await button(page, 'Vergrößern').tap()
  await expect(slider(page)).toHaveValue('110')
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: path.join(process.env.MTG_SCREENSHOTS, browserName + '-quick-320.png') })
  await button(page, 'Übernehmen').tap()
  await button(page, 'Fertig').tap()
  expect(writes).toEqual([])
  await button(page, 'Deck erstellen').tap()
  await expect.poll(() => writes.length).toBe(1)
  expect(writes[0]).toMatchObject({ commanders: [{ selectionRef: first.selectionRef, artworkPositionX: 0.5, artworkPositionY: 0.45, artworkZoom: 1.1 }] })
  await expect(page.getByAltText('Illustration für Mira')).toHaveCSS('position', 'absolute')
  await expect(page.getByRole('button', { name: /Artwork ändern/ })).toHaveCount(0)
})
