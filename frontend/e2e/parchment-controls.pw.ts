import { expect, test, type Locator, type Page } from '@playwright/test'

const id = (n: number) => `bbbbbbbb-bbbb-4bbb-8bbb-${String(n).padStart(12, '0')}`
const names = ['Aragorn', 'Gandalf']
const groupId = id(10)

// Measure the actual textured background under each line, without sampling text anti-aliasing.
async function helperContrast(page: Page, helper: Locator) {
  const sheet = helper.locator('xpath=ancestor::*[@data-parchment-sheet][1]')
  await sheet.scrollIntoViewIfNeeded()
  const metadata = await helper.evaluate(el => {
    const origin = el.closest('[data-parchment-sheet]')!.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(el)
    return {
      color: getComputedStyle(el).color,
      rects: [...range.getClientRects()].map(r => ({ x: r.x - origin.x, y: r.y - origin.y, width: r.width, height: r.height })),
    }
  })
  const previous = await helper.getAttribute('style')
  let background: Buffer
  try {
    await helper.evaluate(el => {
      el.style.setProperty('color', 'transparent', 'important')
      el.style.setProperty('-webkit-text-fill-color', 'transparent', 'important')
      el.style.setProperty('text-shadow', 'none', 'important')
    })
    background = await sheet.screenshot({ animations: 'disabled', scale: 'css' })
  } finally {
    await helper.evaluate((el, style) => style === null ? el.removeAttribute('style') : el.setAttribute('style', style), previous)
  }
  return page.evaluate(async ({ png, color, rects }) => {
    const image = new Image()
    image.src = `data:image/png;base64,${png}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const pixels = context.getImageData(0, 0, image.width, image.height).data
    const luminance = (rgb: number[]) => rgb.map(v => {
      const channel = v / 255
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0)
    const ink = luminance(color.match(/[\d.]+/g)!.slice(0, 3).map(Number))
    let minimum = Infinity
    let count = 0
    for (const rect of rects) {
      for (let y = Math.max(0, Math.ceil(rect.y)); y < Math.min(image.height, Math.floor(rect.y + rect.height)); y++) {
        for (let x = Math.max(0, Math.ceil(rect.x)); x < Math.min(image.width, Math.floor(rect.x + rect.width)); x++) {
          const index = (y * image.width + x) * 4
          const paper = luminance([pixels[index], pixels[index + 1], pixels[index + 2]])
          minimum = Math.min(minimum, (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05))
          count++
        }
      }
    }
    if (!count) throw new Error('No helper background pixels sampled')
    return minimum
  }, { png: background.toString('base64'), ...metadata })
}

// Synthetic reads only; the busy-state test holds and rejects its save request.
async function openEditor(page: Page) {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { id: id(1), username: names[0] } })
    if (path === '/api/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'synthetic' } })
    if (path === `/api/groups/${groupId}`) return route.fulfill({ json: {
      id: groupId, name: 'Die Gefährten', role: 'OWNER',
      members: names.map((username, index) => ({ userId: id(index + 1), username, role: index ? 'MEMBER' : 'OWNER', quickProfile: false })),
    } })
    const member = path.match(/\/members\/([^/]+)\/decks$/)
    if (member) {
      const n = Number(member[1].slice(-2))
      return route.fulfill({ json: [{ id: id(100 + n), name: `Deck ${n}`, colorIdentity: [], commanders: [{
        name: `Commander ${n}`, position: 1, oracleId: id(400 + n), selectionRef: { scryfallCardId: id(300 + n) }, scryfallCardId: id(300 + n),
        canBeSoleCommander: true, requiresChosenColor: false, chosenColor: null, colorIdentity: [], effectiveColorIdentity: [],
        artworkFaceIndex: null, artCropUrl: null, illustrationId: null, artist: null, scryfallUri: null, pairing: { roles: [], partnerWith: [], variants: [] },
      }] }] })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto(`/playgroups/${groupId}/games/new`)
  // The CI WebKit trace shows fast API replies but a cold initial render past 5s.
  // Budget that bootstrap separately; all control/state assertions keep the default timeout.
  await expect(page.getByLabel('Spieldatum')).toBeVisible({ timeout: 10_000 })
}

for (const width of [320, 390, 1280]) {
  test(`parchment controls preserve borders, focus and date feedback at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 })
    await openEditor(page)
    const date = page.getByLabel('Spieldatum')
    const input = page.locator('.MuiOutlinedInput-root').first()
    const outline = page.locator('.MuiOutlinedInput-notchedOutline').first()
    await expect(outline).toHaveCSS('border-top-width', '0px')
    for (const name of ['Sieg', 'Unentschieden']) {
      await expect(page.getByRole('button', { name, exact: true })).toHaveCSS('border-top-width', '0px')
    }
    await date.focus()
    await expect(input).toHaveCSS('outline-style', 'solid')
    expect(await input.evaluate(el => getComputedStyle(el).outlineWidth)).not.toBe('0px')
    await expect(input).toHaveCSS('outline-color', 'rgb(88, 44, 28)') // Parchment interaction.focus (#582C1C).
    if (width === 390 && info.repeatEachIndex === 0) {
      await info.attach('focused-date', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
    }
    await date.fill('')
    await expect(page.getByText('Spieldatum unbekannt')).toBeVisible()
    await expect(date).toHaveAttribute('aria-describedby', 'game-played-on-unknown')
    const unknownContrast = await helperContrast(page, page.getByText('Spieldatum unbekannt'))
    expect(unknownContrast).toBeGreaterThanOrEqual(4.5)
    const normalInk = await input.evaluate(el => getComputedStyle(el, '::before').color)
    await date.fill('2099-12-01')
    await page.getByRole('button', { name: 'Spiel speichern' }).click()
    const error = page.getByText('Bitte heute oder ein früheres Spieldatum wählen.')
    await expect(error).toBeVisible()
    await expect(date).toHaveAttribute('aria-invalid', 'true')
    await expect(date).toHaveAttribute('aria-describedby', 'game-played-on-helper-text')
    const errorInk = await error.evaluate(el => getComputedStyle(el).color)
    expect(await input.evaluate(el => getComputedStyle(el, '::before').color)).toBe(errorInk)
    expect(errorInk).not.toBe(normalInk)
    const errorContrast = await helperContrast(page, error)
    expect(errorContrast).toBeGreaterThanOrEqual(4.5)
    await info.attach('helper-contrast', { body: JSON.stringify({ width, unknownContrast, errorContrast }), contentType: 'application/json' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}

test('parchment frames and controls stay disabled during a pending save', async ({ page }) => {
  await openEditor(page)
  for (const [index, name] of names.entries()) {
    await page.getByRole('button', { name: `Spieler ${index + 1} auswählen` }).click()
    await page.getByRole('dialog', { name: 'Gruppenmitglied auswählen' }).getByRole('button', { name: new RegExp(`^${name} · `) }).click()
    await page.getByRole('dialog', { name: 'Deck auswählen' }).getByRole('button', { name: `Commander ${index + 1} · Deck ${index + 1}` }).click()
  }
  await page.getByRole('button', { name: 'Aragorn: Sieger des Spiels' }).click()
  await page.getByLabel('Ergebnis für Gandalf').selectOption('2')
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route(`**/api/groups/${groupId}/games`, async route => {
    await pending
    await route.fulfill({ status: 503, json: { message: 'Synthetic save failure' } })
  })
  try {
    const saving = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith(`/groups/${groupId}/games`))
    await page.getByRole('button', { name: 'Spiel speichern' }).click()
    await saving
    const date = page.getByLabel('Spieldatum')
    await expect(date).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Sieg', exact: true })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Unentschieden', exact: true })).toBeDisabled()
    await expect(page.getByRole('switch', { name: 'Alternative Siegbedingung' })).toBeDisabled()
    const disabledText = await date.evaluate(el => getComputedStyle(el).webkitTextFillColor)
    expect(await page.locator('.MuiOutlinedInput-root').first().evaluate(el => getComputedStyle(el, '::before').color)).toBe(disabledText)
    await expect(page.getByRole('button', { name: 'Sieg', exact: true })).toHaveAttribute('aria-pressed', 'true')
  } finally { release() }
  await expect(page.getByLabel('Spieldatum')).toBeEnabled()
})

test('forced colors restore native borders and a readable outcome selection', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await openEditor(page)
  await expect(page.locator('.MuiOutlinedInput-notchedOutline').first()).toHaveCSS('border-top-style', 'solid')
  await expect(page.locator('.MuiOutlinedInput-notchedOutline').first()).toHaveCSS('border-top-width', '1px')
  expect(await page.locator('.MuiOutlinedInput-root').first().evaluate(el => getComputedStyle(el, '::before').display)).toBe('none')
  const system = await page.evaluate(() => {
    const probe = document.createElement('span')
    probe.style.cssText = 'forced-color-adjust:none;color:HighlightText;background-color:Highlight'
    document.body.append(probe)
    const { color, backgroundColor } = getComputedStyle(probe)
    probe.remove()
    return { color, backgroundColor }
  })
  for (const name of ['Unentschieden', 'Sieg']) {
    const button = page.getByRole('button', { name, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(button).toHaveCSS('color', system.color)
    await expect(button).toHaveCSS('background-color', system.backgroundColor)
    expect(system.color).not.toBe(system.backgroundColor)
  }
})
