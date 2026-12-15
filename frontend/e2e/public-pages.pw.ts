import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test'

// #490: the public sign-in, invitation and claim pages on the shared stone wall, with parchment sheets and
// wax-seal main actions. Synthetic sessions and demo data only.
const code = 'Qr5tUvWxYz0123456789_-'
const guest = { id: 'eeeeeeee-eeee-4eee-8eee-000000000002', username: 'Frodo' }
const longName = 'Freitagsrunde-im-Hinterzimmer-der-Taverne-zum-tanzenden-Pony'

test.use({ deviceScaleFactor: 2 })

async function mockApi(page: Page, signedIn = false) {
  let user: typeof guest | null = signedIn ? guest : null
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const method = request.method()
    if (path === '/api/me') return route.fulfill(user ? { json: user } : { status: 401, json: {} })
    if (path === '/api/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'demo' } })
    if (path === '/api/session' && method === 'DELETE') { user = null; return route.fulfill({ status: 204 }) }
    if (path === '/api/session' && method === 'POST') { user = guest; return route.fulfill({ json: guest }) }
    if (path === `/api/invitations/${code}`) return route.fulfill({ json: { groupName: longName } })
    if (path === `/api/profile-invitations/${code}`) return route.fulfill({ json: { groupName: longName, profileName: 'Hairy Zombie' } })
    if (method === 'GET') return route.fulfill({ json: [] })
    throw new Error(`Unexpected request: ${method} ${path}`)
  })
}

async function shot(page: Page, info: TestInfo, name: string) {
  await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true, animations: 'disabled' })
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/${name}.png`, fullPage: true, animations: 'disabled' })
}

const stoneShown = (page: Page) => page.evaluate(() => Boolean(document.querySelector('[data-stone-backdrop]'))
  && getComputedStyle(document.documentElement).backgroundImage.includes('url('))

/** Every visible text and control inside the page sits on a parchment sheet (#453, #490). */
async function expectEverythingOnParchment(page: Page) {
  const loose = await page.evaluate(() => {
    const main = document.querySelector('main')!
    const visible = (element: Element) => {
      const box = element.getBoundingClientRect()
      return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden'
    }
    return [...main.querySelectorAll('button, a, input, [role="status"], [role="alert"], p, h1, h2, span, svg')]
      .filter(element => visible(element) && !element.closest('[data-parchment-sheet]'))
      .map(element => element.outerHTML.slice(0, 80))
  })
  expect(loose).toEqual([])
}

async function expectSeal(seal: Locator, caption: string) {
  await expect(seal).toBeVisible()
  await expect(seal.locator('.wax-caption')).toHaveText(caption)
  const box = (await seal.boundingBox())!
  expect(box.height).toBeGreaterThanOrEqual(44)
  expect(box.width).toBeGreaterThanOrEqual(44)
  // The seal itself is unlit: it lies above the firelight layers, on its sheet.
  await expect(seal.locator('xpath=ancestor::div[@data-parchment-sheet]')).toHaveCount(1)
}

const noHorizontalOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

for (const width of [320, 390, 1280]) {
  test.describe(`Public pages at ${width}px`, () => {
    test.use({ viewport: { width, height: width < 1000 ? 720 : 900 } })

    test('sign-in and registration: heading sheet, form sheet and the key and add-player seals', async ({ page }, info) => {
      await mockApi(page)
      await page.goto('/')
      await expect(page.getByRole('heading', { name: 'Willkommen zurück!' })).toBeVisible()
      expect(await stoneShown(page)).toBe(true)
      await expect(page.locator('main')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await expect(page.locator('[data-parchment-sheet]').filter({ has: page.getByRole('heading', { level: 1 }) })).toHaveCount(1)
      await expectSeal(page.getByRole('button', { name: 'Anmelden', exact: true }), 'Anmelden')
      await expectEverythingOnParchment(page)
      expect(await noHorizontalOverflow(page)).toBe(true)
      await shot(page, info, `public-01-sign-in-${width}`)

      // Field errors stay legible on parchment.
      await page.getByRole('button', { name: 'Anmelden', exact: true }).click()
      await expect(page.getByText('Bitte gib deine E-Mail-Adresse ein.')).toBeVisible()
      await expect(page.locator('#auth-login-email')).toBeFocused()
      await expectEverythingOnParchment(page)

      await page.getByRole('button', { name: 'Noch kein Konto? Registrieren' }).click()
      await expect(page.getByRole('heading', { name: 'Konto erstellen' })).toBeFocused()
      await expectSeal(page.getByRole('button', { name: 'Konto erstellen' }), 'Konto erstellen')
      expect(await noHorizontalOverflow(page)).toBe(true)
      await shot(page, info, `public-02-register-${width}`)
    })

    test('invitation: signed-out and signed-in previews', async ({ page }, info) => {
      await mockApi(page)
      await page.goto(`/invite/${code}`)
      await expect(page.getByText(longName)).toBeVisible()
      expect(await stoneShown(page)).toBe(true)
      // The back control shares the heading sheet; the footer closes the content sheet.
      const heading = page.locator('[data-parchment-sheet]').filter({ has: page.getByRole('heading', { name: 'Playgroup-Einladung' }) })
      await expect(heading.getByRole('link', { name: 'Zurück' })).toBeVisible()
      await expect(page.locator('[data-parchment-sheet]').filter({ hasText: 'Eine Einladung · Eine Verwendung · 24 Stunden gültig' })
        .getByRole('button', { name: 'Anmelden' })).toBeVisible()
      await expectEverythingOnParchment(page)
      expect(await noHorizontalOverflow(page)).toBe(true)
      for (const name of ['Anmelden', 'Registrieren']) {
        expect((await page.getByRole('button', { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
      await shot(page, info, `public-03-invitation-signed-out-${width}`)

      await page.getByRole('button', { name: 'Anmelden', exact: true }).click()
      await expect(page.getByText('Melde dich an, um mit deiner Playgroup-Einladung fortzufahren.')).toBeVisible()
      await expectEverythingOnParchment(page)
      await shot(page, info, `public-04-sign-in-invitation-context-${width}`)
      await page.locator('#auth-login-email').fill('frodo@example.test')
      await page.locator('#auth-login-password').fill('correct horse battery')
      await page.locator('#auth-login-password').press('Enter')
      await expectSeal(page.getByRole('button', { name: 'Playgroup beitreten' }), 'Playgroup beitreten')
      expect(await stoneShown(page)).toBe(true)
      await expectEverythingOnParchment(page)
      expect(await noHorizontalOverflow(page)).toBe(true)
      await shot(page, info, `public-05-invitation-signed-in-${width}`)
    })

    test('claim: signed-out and signed-in previews', async ({ page }, info) => {
      await mockApi(page, true)
      await page.goto(`/claim/${code}`)
      await expectSeal(page.getByRole('button', { name: 'Profil übernehmen' }), 'Profil übernehmen')
      expect(await stoneShown(page)).toBe(true)
      // Hint, account switch and footer close the content sheet.
      const content = page.locator('[data-parchment-sheet]').filter({ hasText: 'Öffentliche Einladungsansicht' })
      await expect(content.getByRole('button', { name: 'Anderes Konto verwenden' })).toBeVisible()
      await expect(content.getByText('Hinweis', { exact: true })).toBeVisible()
      await expectEverythingOnParchment(page)
      expect(await noHorizontalOverflow(page)).toBe(true)
      await shot(page, info, `public-06-claim-signed-in-${width}`)

      await page.getByRole('button', { name: 'Anderes Konto verwenden' }).click()
      await expect(page.getByRole('button', { name: 'Anmelden', exact: true })).toBeVisible()
      await page.goto(`/claim/${code}`)
      await expect(page.getByRole('button', { name: 'Registrieren' })).toBeVisible()
      await expectEverythingOnParchment(page)
      await shot(page, info, `public-07-claim-signed-out-${width}`)
    })
  })
}

test('the session retry card and its sign-in form are separate sheets', async ({ page }, info) => {
  await page.route('**/api/**', route => new URL(route.request().url()).pathname === '/api/me'
    ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'demo' } }))
  await page.goto('/')
  const retry = page.getByRole('button', { name: 'Erneut prüfen' })
  await expect(retry).toBeVisible()
  const retrySheet = retry.locator('xpath=ancestor::div[@data-parchment-sheet]')
  const formSheet = page.locator('form').locator('xpath=ancestor::div[@data-parchment-sheet]')
  await expect(retrySheet).toHaveCount(1)
  await expect(formSheet).toHaveCount(1)
  expect(await retrySheet.evaluate((sheet, form) => sheet !== form, await formSheet.elementHandle())).toBe(true)
  await expectEverythingOnParchment(page)
  await shot(page, info, 'public-08-session-retry-390')
})

test('the backdrop leaves with the entry after sign-in and returns after sign-out', async ({ page }) => {
  await mockApi(page)
  // A signed-out deep link to the standalone quick-profile deck editor, which has no stone wall (#505 and #522
  // moved member deck pages and game details onto it), returns there after sign-in.
  const quickProfileDeck = '/playgroups/dddddddd-dddd-4ddd-8ddd-000000000001/members/dddddddd-dddd-4ddd-8ddd-000000000002/decks/new'
  await page.goto(quickProfileDeck)
  await expect(page.getByRole('heading', { name: 'Willkommen zurück!' })).toBeVisible()
  expect(await stoneShown(page)).toBe(true)
  await page.locator('#auth-login-email').fill('frodo@example.test')
  await page.locator('#auth-login-password').fill('correct horse battery')
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click()
  await expect(page).toHaveURL(quickProfileDeck)
  await expect(page.getByRole('heading', { name: 'Willkommen zurück!' })).toHaveCount(0)
  await expect(page.locator('[data-stone-backdrop]')).toHaveCount(0)
  await expect(page.locator('[data-stone-firelight]')).toHaveCount(0)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundImage)).toBe('none')

  await page.getByRole('button', { name: guest.username }).click()
  await page.getByRole('menuitem', { name: 'Abmelden' }).click()
  await expect(page.getByRole('heading', { name: 'Willkommen zurück!' })).toBeVisible()
  expect(await stoneShown(page)).toBe(true)
  await expect(page.locator('[data-stone-backdrop]')).toHaveCount(1)
  await expect(page.locator('[data-stone-firelight]')).toHaveCount(1)
})

for (const [device, touch, width] of [['touch screen', true, 375], ['desktop', false, 1280]] as const) {
  test.describe(`Firelight on the sign-in page on a ${device}`, () => {
    test.use({ viewport: { width, height: 900 }, isMobile: touch, hasTouch: touch })

    test(touch ? 'the fire flickers, and rests under reduced motion' : 'the fire rests', async ({ page }) => {
      await mockApi(page)
      await page.goto('/')
      await expect(page.getByRole('heading', { name: 'Willkommen zurück!' })).toBeVisible()
      const firelight = () => page.evaluate(() => document.getAnimations().filter(animation => animation.id === 'stone-firelight').length)
      if (touch) {
        await expect.poll(firelight).toBe(4)
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await expect.poll(firelight).toBe(0)
      } else {
        expect(await firelight()).toBe(0)
      }
      // Only the wall is lit: sheets and seals have no light of their own and lie above the layers.
      await expect(page.locator('[data-firelight-glow]').first()).toHaveCSS('opacity', '0.42')
    })
  })
}

test('forced colours hide the firelight and keep sheets and the seal caption usable', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Forced colours are emulated in Chromium only.')
  await page.emulateMedia({ forcedColors: 'active' })
  await mockApi(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Willkommen zurück!' })).toBeVisible()
  await expect(page.locator('[data-stone-firelight]')).toHaveCSS('display', 'none')
  await expect(page.locator('[data-parchment-sheet]').first()).toHaveCSS('border-top-style', 'solid')
  await expect(page.getByRole('button', { name: 'Anmelden', exact: true }).locator('.wax-caption')).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.locator('#auth-login-email')).toBeFocused()
})
