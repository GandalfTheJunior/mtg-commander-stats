import { expect, test, type Page, type TestInfo } from '@playwright/test'
import jsQRModule from 'jsqr'
import { expectNoClippedText, expectNoMidWordBreaks } from './wordBreaks.ts'
import { rollUp, stampsAfterInk, transitionsFinished, unrollAt, unrolled } from './animations.ts'

// jsqr is CommonJS; its typings describe only the default export it also provides at runtime.
const jsQR = (jsQRModule as unknown as { default: (data: Uint8ClampedArray, width: number, height: number) => { data: string } | null }).default

// #200 single-use invitations with synthetic, non-sensitive API responses.
const id = (value: number) => `cccccccc-cccc-4ccc-8ccc-${String(value).padStart(12, '0')}`
const groupId = id(100)
const base = `/api/groups/${groupId}`
const code = 'AbCdEfGhIjKlMnOpQrSt_-'
const groupName = 'Friday Commander'
const owner = { id: id(1), username: 'Gandalf' }
const guest = { id: id(2), username: 'Frodo' }
type Options = { user?: typeof owner | null; preview?: number; join?: number; create?: number; previewRetryAfter?: string }

async function mockApi(page: Page, options: Options = {}) {
  const state = { user: options.user === undefined ? owner : options.user, joins: 0, creates: 0, previews: [] as Record<string, string>[] }
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const method = request.method()
    if (path === '/api/me') await route.fulfill(state.user ? { json: state.user } : { status: 401, json: {} })
    else if (path === '/api/csrf') await route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'demo' } })
    else if (path === '/api/session' && method === 'POST') { state.user = guest; await route.fulfill({ json: guest }) }
    else if (path === '/api/users' && method === 'POST') await route.fulfill({ status: 201, json: guest })
    else if (path === `/api/invitations/${code}`) {
      state.previews.push(await request.allHeaders())
      const status = options.preview ?? 200
      await route.fulfill(status === 200 ? { json: { groupName }, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } }
        : { status, json: {}, headers: options.previewRetryAfter ? { 'Retry-After': options.previewRetryAfter } : {} })
    } else if (path === '/api/groups/join') {
      state.joins++
      await new Promise(resolve => setTimeout(resolve, 150))
      const status = options.join ?? 200
      await route.fulfill(status === 200 ? { json: { id: groupId, name: groupName, role: 'MEMBER' } } : { status, json: {} })
    } else if (path === `${base}/invitations` && method === 'POST') {
      state.creates++
      await new Promise(resolve => setTimeout(resolve, 150))
      const status = options.create ?? 201
      await route.fulfill(status === 201 ? { status, json: { code, expiresAt: '2026-11-13T18:40:00Z' } } : { status, json: {} })
    } else if (path === base) await route.fulfill({ json: { id: groupId, name: groupName, role: 'MEMBER',
      members: [{ userId: owner.id, username: owner.username, role: 'OWNER' }, { userId: guest.id, username: guest.username, role: 'MEMBER' }] } })
    else if (path === `${base}/ownership-transfer`) await route.fulfill({ status: 404, json: {} })
    else if (path === `${base}/games/history`) await route.fulfill({ json: { games: [], nextCursor: null } })
    else if (path === `${base}/statistics`) await route.fulfill({ json: { players: [], decks: [],
      startPositions: [2, 3, 4, 5, 6].map(n => ({ playerCount: n, seats: Array.from({ length: n }, (_, i) => ({ startPosition: i + 1, games: 0, wins: 0, winRatePercent: null })) })),
      manaColors: ['W', 'U', 'B', 'R', 'G', 'C'].map(color => ({ color, games: 0, wins: 0, winRatePercent: null })),
      duration: { games: 0, measuredGames: 0, medianMillis: null, averageMillis: null } } })
    else await route.fulfill({ json: [] })
  })
  return state
}

async function shot(page: Page, info: TestInfo, name: string) {
  await transitionsFinished(page)
  const fullPage = await page.getByRole('dialog').count() === 0
  await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage })
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/${name}.png`, fullPage })
}
const noHorizontalOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
const withoutShare = (page: Page) => page.addInitScript(() => {
  Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true })
  Object.defineProperty(Navigator.prototype, 'canShare', { value: undefined, configurable: true })
})
const withShare = (page: Page) => page.addInitScript(() => {
  const shared: unknown[] = []
  Object.defineProperty(window, '__shared', { value: shared })
  Object.defineProperty(Navigator.prototype, 'share', { value: (data: unknown) => { shared.push(data); return Promise.resolve() }, configurable: true })
  Object.defineProperty(Navigator.prototype, 'canShare', { value: () => true, configurable: true })
})

/** Rasterize the rendered QR SVG in the page and decode its pixels like a camera would. */
async function decodeQr(page: Page) {
  const image = await page.getByRole('img', { name: 'QR-Code mit dem Einladungslink' }).evaluate(async svg => {
    const markup = new XMLSerializer().serializeToString(svg)
    const source = new Image()
    source.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
    await source.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 400
    const context = canvas.getContext('2d')!
    context.drawImage(source, 0, 0, 400, 400)
    return Array.from(context.getImageData(0, 0, 400, 400).data)
  })
  return jsQR(Uint8ClampedArray.from(image), 400, 400)?.data
}

for (const width of [320, 375, 390, 1280]) {
  test(`invitation dialog, QR and share/copy at ${width}px`, async ({ page, baseURL }, info) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 })
    await withShare(page)
    const api = await mockApi(page)
    await page.goto(`/playgroups/${groupId}/members`)
    const trigger = page.getByRole('button', { name: /Spieler einladen/ })
    // A rapid double activation must still create only one invitation.
    await trigger.evaluate((button: HTMLElement) => { button.click(); button.click() })
    const dialog = page.getByRole('dialog', { name: 'Spieler einladen' })
    await expect(dialog.getByText('Einladung erstellt')).toBeVisible()
    expect(api.creates).toBe(1)
    await expect(dialog.getByText('Einmalig verwendbar')).toBeVisible()
    await expect(dialog.getByText(/^Gültig bis \d\d\.\d\d\., \d\d:\d\d Uhr$/)).toBeVisible()
    const share = dialog.getByRole('button', { name: 'Link teilen' })
    const copy = dialog.getByRole('button', { name: 'Link kopieren' })
    for (const control of [share, copy, dialog.getByRole('button', { name: 'QR-Code anzeigen' }), dialog.getByRole('button', { name: 'Schließen' })])
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    expect(await noHorizontalOverflow(page)).toBe(true)
    await shot(page, info, `invite-01a-dialog-${width}`)

    await dialog.getByRole('button', { name: 'QR-Code anzeigen' }).click()
    const qr = dialog.getByRole('img', { name: 'QR-Code mit dem Einladungslink' })
    await expect(qr).toBeVisible()
    const box = (await qr.boundingBox())!
    expect(Math.abs(box.width - box.height)).toBeLessThan(1)
    expect(box.width).toBeGreaterThanOrEqual(200)
    const expected = new URL(`/invite/${code}`, baseURL).href
    expect(await decodeQr(page)).toBe(expected)
    // The dialog scrolls instead of cropping the code or its actions on short phones.
    await share.scrollIntoViewIfNeeded()
    await expect(share).toBeInViewport()
    await expect(copy).toBeVisible()
    expect(await noHorizontalOverflow(page)).toBe(true)
    await qr.scrollIntoViewIfNeeded()
    await shot(page, info, `invite-01b-qr-${width}`)
    await share.click()
    expect(await page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared)).toEqual([{ title: 'Playgroup-Einladung', url: expected }])
    await dialog.getByRole('button', { name: 'QR-Code ausblenden' }).click()
    await expect(qr).toHaveCount(0)
    expect(api.creates).toBe(1)
  })
}

test('without native share, copying is primary and works or falls back truthfully', async ({ page, browserName, baseURL }, info) => {
  await withoutShare(page)
  if (browserName === 'chromium') await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  else await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true }))
  await mockApi(page)
  await page.goto(`/playgroups/${groupId}/members`)
  await page.getByRole('button', { name: /Spieler einladen/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Spieler einladen' })
  await expect(dialog.getByRole('button', { name: 'Link teilen' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Link kopieren' }).click()
  const expected = new URL(`/invite/${code}`, baseURL).href
  if (browserName === 'chromium') {
    await expect(dialog.getByText('Link kopiert')).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected)
  } else {
    await expect(dialog.getByRole('textbox', { name: 'Einladungslink' })).toHaveValue(expected)
    await expect(dialog.getByText('Link kopiert')).toHaveCount(0)
    // The read-only fallback keeps the sheet's own surface instead of the legacy light read-only fill.
    expect(await dialog.getByRole('textbox', { name: 'Einladungslink' }).evaluate(input => getComputedStyle(input).backgroundColor)).toBe('rgba(0, 0, 0, 0)')
  }
  await shot(page, info, `invite-01c-copy-${browserName}`)
})

test('closing and reopening issues a new invitation; keyboard operation works', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(`/playgroups/${groupId}/members`)
  await page.getByRole('button', { name: /Spieler einladen/ }).focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Spieler einladen' })
  await expect(dialog.getByText('Einladung erstellt')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Spieler einladen/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog.getByText('Einladung erstellt')).toBeVisible()
  expect(api.creates).toBe(2)
})

for (const width of [320, 1280]) {
  test(`the invitation sheet unrolls from bottom to top at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 })
    await mockApi(page)
    await page.goto(`/playgroups/${groupId}/members`)
    await page.getByRole('button', { name: /Spieler einladen/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Spieler einladen' })
    await expect(dialog).toBeAttached()
    const start = await unrollAt(dialog, 0)
    expect(start).toMatchObject({ count: 3, phase: 'travel', ink: 0 })
    expect(start.rollTop).toBeGreaterThan(start.height - 20)
    const middle = await unrollAt(dialog, 300)
    expect(middle.rollTop).toBeGreaterThan(-7)
    expect(middle.rollTop).toBeLessThan(start.rollTop)
    // #509: the sheet stays blank while it travels, whatever the invitation request has delivered meanwhile.
    expect(middle.ink).toBe(0)
    await expect(dialog.getByText('Einladung erstellt')).toBeAttached()
    await page.screenshot({ path: info.outputPath(`invite-unroll-middle-${width}.png`) })
    if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/invite-unroll-middle-${width}.png` })
    await unrolled(dialog)
    await page.locator('.MuiDialog-paper').evaluate(paper => paper.getAnimations({ subtree: true }).forEach(animation => animation.finish()))
    const rest = await unrollAt(dialog)
    expect(rest).toMatchObject({ count: 0, rollTop: -7, clip: 'none' })
    expect(rest.rollWidth).toBeCloseTo(rest.width, 0)
    expect(rest.rollHeight).toBe(18)
    expect(rest.viewportTop).toBeGreaterThan(0)
    await shot(page, info, `invite-unroll-rest-${width}`)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })
}

test('the roll settles once and a partial reveal closes from its current edge (#507)', async ({ page }) => {
  await mockApi(page)
  await page.goto(`/playgroups/${groupId}/members`)
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route(`**${base}/invitations`, async route => { await pending; await route.fallback() })
  // #509: pause the travel only; the closed roll's hold must still end for the travel to start.
  await page.addStyleTag({ content: '.MuiDialog-paper[data-phase="travel"], .MuiDialog-paper[data-phase="travel"]::before, .MuiDialog-paper[data-phase="travel"]::after { animation-play-state: paused !important }' })
  await page.getByRole('button', { name: /Spieler einladen/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Spieler einladen' })
  await expect(dialog.getByText('Einladung wird erstellt…')).toBeAttached()
  const pendingHeight = (await unrollAt(dialog, 150)).height
  release()
  await expect(dialog.getByText('Einladung erstellt')).toBeAttached()
  expect(Math.abs((await unrollAt(dialog, 150)).height - pendingHeight)).toBeLessThan(2)
  // #509: 550 ms of travel to the single overshoot, then 100 ms of settling.
  expect((await unrollAt(dialog, 550)).rollTop).toBeCloseTo(-9, 1)
  expect((await unrollAt(dialog, 649)).rollTop).toBeCloseTo(-7, 1)
  const partial = await unrollAt(dialog, 150)
  expect(partial.rollTop).toBeGreaterThan(0)
  const closing = await rollUp(dialog)
  expect(closing.start).toBeCloseTo(partial.rollTop, 1)
  expect(closing.middle).toBeGreaterThan(closing.start)
  expect(closing.end).toBeGreaterThan(closing.middle)
  await expect(page.locator('[data-parchment-dialog]')).toHaveCount(0)
})

// #456: share and copy seals are stamped on once the content shows on the unrolled sheet (#509), and only once per opening.
const sealAnimations = (page: Page) => page.getByRole('dialog').evaluate(dialog =>
  Array.from(dialog.querySelectorAll('.wax-seal')).map(seal => seal.getAnimations().map(animation => ({
    delay: animation.effect!.getTiming().delay as number, state: animation.playState }))))

test('the seals are stamped once after the content has appeared; closing rolls the sheet up', async ({ page }, info) => {
  await withShare(page)
  await mockApi(page)
  await page.goto(`/playgroups/${groupId}/members`)
  await page.getByRole('button', { name: /Spieler einladen/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Spieler einladen' })
  const share = dialog.getByRole('button', { name: 'Link teilen' })
  const copy = dialog.getByRole('button', { name: 'Link kopieren' })
  await expect(copy).toBeAttached()
  // #509: nothing is stamped on the blank sheet; once the content has faded in, the share seal is stamped and the
  // copy seal shortly after it.
  expect((await sealAnimations(page)).flat()).toEqual([])
  const after = await stampsAfterInk(dialog)
  expect(after.stamps).toHaveLength(2)
  expect(after.stamps[0]).toBeGreaterThanOrEqual(-1)
  expect(after.stamps[1]).toBeGreaterThan(after.stamps[0])
  await page.getByRole('dialog').evaluate(dialog => dialog.getAnimations({ subtree: true }).forEach(animation => {
    animation.pause(); animation.currentTime = Number(animation.effect!.getTiming().delay) + 150
  }))
  await page.screenshot({ path: info.outputPath('invite-stamp-middle.png') })
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/invite-stamp-middle.png` })
  await page.getByRole('dialog').evaluate(dialog => dialog.getAnimations({ subtree: true }).forEach(animation => animation.finish()))
  await expect(dialog.getByText('Link teilen')).toBeVisible()
  await expect(dialog.getByText('Link kopieren')).toBeVisible()
  for (const seal of [share, copy]) expect((await seal.boundingBox())!.height).toBeGreaterThanOrEqual(48)
  await shot(page, info, 'invite-seals-390')
  // Showing the QR code keeps the seals mounted: no second stamp.
  await dialog.getByRole('button', { name: 'QR-Code anzeigen' }).click()
  await expect(dialog.getByRole('img', { name: 'QR-Code mit dem Einladungslink' })).toBeVisible()
  expect((await sealAnimations(page)).flat()).toEqual([])
  await shot(page, info, 'invite-seals-qr-390')

  const rolling = await rollUp(dialog)
  expect(rolling).toMatchObject({ count: 3, start: -7, mounted: true, delay: 120 })
  expect(rolling.middle).toBeGreaterThan(-7)
  expect(rolling.end).toBeGreaterThan(rolling.middle)
  expect(rolling.end).toBeLessThanOrEqual(rolling.height - 11)
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Spieler einladen/ })).toBeFocused()
})

test('under reduced motion the invitation sheet appears at rest, unstamped, and leaves at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockApi(page)
  await page.goto(`/playgroups/${groupId}/members`)
  await page.getByRole('button', { name: /Spieler einladen/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Spieler einladen' })
  await expect(dialog.getByRole('button', { name: 'Link kopieren' })).toBeVisible()
  expect(await unrollAt(dialog)).toMatchObject({ count: 0, rollTop: -7, clip: 'none' })
  // Closing in the page: the sheet starts no roll-up, whether or not it has already left one frame later.
  const closing = await dialog.evaluate(async paper => {
    paper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await new Promise(requestAnimationFrame)
    // Keyframe animations only: the button under the pointer may still finish its hover transition.
    return paper.isConnected ? paper.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSAnimation).length : 0
  })
  expect(closing).toBe(0)
  await expect(dialog).toHaveCount(0)
})

test('creation failure dialog offers retry and close only', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const api = await mockApi(page, { create: 500 })
  await page.goto(`/playgroups/${groupId}/members`)
  await page.getByRole('button', { name: /Spieler einladen/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Spieler einladen' })
  await expect(dialog.getByText('Einladung konnte nicht erstellt werden')).toBeVisible()
  await expect(dialog.getByRole('button', { name: /Link|QR/ })).toHaveCount(0)
  await shot(page, info, 'invite-04d-create-failed-320')
  await dialog.getByRole('button', { name: 'Erneut versuchen' }).click()
  await expect(dialog.getByText('Einladung konnte nicht erstellt werden')).toBeVisible()
  expect(api.creates).toBe(2)
  await dialog.getByRole('button', { name: 'Schließen' }).last().click()
  await expect(dialog).toHaveCount(0)
})

for (const width of [320, 390, 1280]) {
  test(`signed-out preview, registration with automatic sign-in and explicit join at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 })
    const api = await mockApi(page, { user: null })
    const document = await page.goto(`/invite/${code}`)
    expect(document!.headers()['cache-control']).toBe('no-store')
    expect(document!.headers()['referrer-policy']).toBe('no-referrer')
    await expect(page.getByRole('heading', { name: groupName })).toBeVisible()
    expect(api.previews.every(headers => !('referer' in headers) && !('cookie' in headers))).toBe(true)
    await expect(page.getByText('Du bist nicht angemeldet.')).toBeVisible()
    expect(await noHorizontalOverflow(page)).toBe(true)
    await shot(page, info, `invite-02a-signed-out-${width}`)
    await page.reload()
    await expect(page.getByRole('heading', { name: groupName })).toBeVisible()

    await page.getByRole('button', { name: 'Registrieren' }).click()
    await expect(page.locator('#auth-register-email')).toBeFocused()
    await expect(page).toHaveURL(new RegExp(`/invite/${code}$`))
    await shot(page, info, `invite-03b-auth-${width}`)
    // An interrupted registration survives a reload on the same invitation.
    await page.reload()
    const register = page.locator('section', { has: page.getByRole('heading', { name: 'Konto erstellen' }) })
    await register.getByLabel('E-Mail').fill('frodo@example.test')
    await register.getByLabel('Benutzername').fill('Frodo')
    await register.getByLabel('Passwort', { exact: true }).fill('correct horse battery')
    // #370: registration signs in right away and returns to the preview.
    await register.getByRole('button', { name: 'Konto erstellen' }).click()

    const join = page.getByRole('button', { name: 'Playgroup beitreten' })
    await expect(join).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/invite/${code}$`))
    expect(api.joins).toBe(0)
    expect(await noHorizontalOverflow(page)).toBe(true)
    await shot(page, info, `invite-02b-signed-in-${width}`)
    await join.dblclick()
    await expect(page).toHaveURL(new RegExp(`/playgroups/${groupId}$`))
    await expect(page.getByText('Du bist der Playgroup beigetreten.')).toBeVisible()
    expect(api.joins).toBe(1)
    await shot(page, info, `invite-05-joined-${width}`)
    await page.reload()
    await expect(page.getByRole('tab', { name: 'Overview', selected: true })).toBeVisible()
    await expect(page.getByText('Du bist der Playgroup beigetreten.')).toHaveCount(0)
  })
}

test('keyboard users reach the auth choices and Back leaves the auth detour', async ({ page }) => {
  await mockApi(page, { user: null })
  await page.goto(`/invite/${code}`)
  await expect(page.getByRole('heading', { name: groupName })).toBeVisible()
  const login = page.getByRole('button', { name: 'Anmelden' })
  for (let i = 0; i < 6 && !(await login.evaluate(element => element === document.activeElement)); i++) await page.keyboard.press('Tab')
  await expect(login).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#auth-login-email')).toBeFocused()
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Anmelden' })).toBeVisible()
})

const states: [string, Options, string, string][] = [
  ['04a-unavailable', { user: null, preview: 400 }, 'Einladung nicht verfügbar', 'Zurück zur Startseite'],
  ['04b-member', { join: 409 }, 'Du bist bereits Mitglied', 'Zu meinen Playgroups'],
  ['04c-load-failed', { user: null, preview: 503 }, 'Einladung konnte nicht geladen werden', 'Erneut versuchen'],
  ['04c-rate-limited', { user: null, preview: 429, previewRetryAfter: '60' }, 'Einladung konnte nicht geladen werden', 'Erneut versuchen'],
]
for (const [name, options, heading, action] of states) {
  test(`${name} state at 320px`, async ({ page }, info) => {
    await page.setViewportSize({ width: 320, height: 640 })
    const api = await mockApi(page, options)
    await page.goto(`/invite/${code}`)
    if (options.join) await page.getByRole('button', { name: 'Playgroup beitreten' }).click()
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    if (name === '04b-member') await expect(page.getByRole('heading', { name: heading })).toBeFocused()
    await expect(page.getByRole(action === 'Erneut versuchen' ? 'button' : 'link', { name: action })).toBeVisible()
    if (name !== '04b-member') await expect(page.getByText(groupName)).toHaveCount(0)
    if (name === '04c-rate-limited') await expect(page.getByRole('button', { name: 'Erneut versuchen' })).toBeDisabled()
    if (name === '04c-load-failed') {
      const before = api.previews.length
      await page.getByRole('button', { name: 'Erneut versuchen' }).click()
      await expect(page.getByRole('heading', { name: heading })).toBeVisible()
      await expect.poll(() => api.previews.length).toBe(before + 1)
    }
    expect(api.joins).toBe(options.join ? 1 : 0)
    expect(await noHorizontalOverflow(page)).toBe(true)
    await shot(page, info, `invite-${name}-320`)
  })
}

// #449: valid, unbroken long names wrap inside the preview cards instead of widening them and being clipped.
const longName = 'Donnerstagsrunde'.repeat(4) // 64 letters without a break opportunity.
for (const user of [null, guest]) for (const width of [320, 390]) {
  test(`long unbroken names wrap in the ${user ? 'signed-in' : 'signed-out'} preview at ${width}px (#449)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await mockApi(page, { user })
    // Registered after mockApi, so this route answers the preview read first.
    await page.route(`**/api/invitations/${code}`, route => route.fulfill({ json: { groupName: longName }, headers: { 'Cache-Control': 'no-store' } }))
    await page.goto(`/invite/${code}`)
    const name = page.getByText(longName, { exact: true }).first()
    await expect(name).toBeVisible()
    expect((await name.boundingBox())!.height).toBeGreaterThan(40) // Wrapped onto several lines.
    expect(await noHorizontalOverflow(page)).toBe(true)
    await expectNoClippedText(page)
    await expectNoMidWordBreaks(page, [longName])
  })
}
