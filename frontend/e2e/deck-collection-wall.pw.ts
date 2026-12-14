import { expect, test, type Page, type TestInfo } from '@playwright/test'

// #503: the personal deck collection lies on the shared stone wall, with every text and control on parchment.
// Synthetic owner data only; no provider calls or writes.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const commander = (name: string) => ({
  name, position: 1, oracleId: id(401), scryfallCardId: id(301), selectionRef: { scryfallCardId: id(301) },
  canBeSoleCommander: true, requiresChosenColor: false, chosenColor: null, colorIdentity: ['U', 'R'],
  effectiveColorIdentity: ['U', 'R'], pairing: { roles: [], partnerWith: [], variants: [] }, artworkFaceIndex: null,
  artCropUrl: null, illustrationId: null, artist: null, scryfallUri: null,
})
const deck = (n: number, name: string, archived = false) => ({
  id: id(100 + n), name, commanders: [commander('Niv-Mizzet, Parun')], companion: null, colorIdentity: ['U', 'R'],
  everUsed: archived, archived, manaBoxUrl: null,
})
const collection = [
  deck(1, 'Izzet Spellslinger with an unusually long deck name for narrow phones'), deck(2, 'Dragon Engine'),
  deck(3, 'Retired Storm', true),
]

type Read = 'loaded' | 'empty' | 'error' | 'loading'

async function fixture(page: Page, read: Read, decks = collection) {
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()).pathname
    if (url === '/api/me') return route.fulfill({ json: { id: id(1), username: 'Owner' } })
    if (url === '/api/decks') {
      if (read === 'loading') return new Promise<void>(() => {}) // Never answered: the placeholders stay.
      if (read === 'error') return route.fulfill({ status: 503, json: { status: 503, detail: 'Synthetic failure' } })
      return route.fulfill({ json: read === 'empty' ? [] : decks })
    }
    return route.fulfill({ json: [] })
  })
  await page.goto('/decks')
  await expect(page.getByRole('heading', { name: 'Meine Decks' })).toBeVisible()
}

/** Every visible text, control and icon inside the page sits on a parchment sheet or card (#453). */
async function expectEverythingOnParchment(page: Page) {
  await expect(page.locator('[data-stone-backdrop]')).toHaveCount(1)
  const loose = await page.evaluate(() => {
    const main = document.querySelector('main')!
    const visible = (element: Element) => {
      const box = element.getBoundingClientRect()
      return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden'
    }
    return [...main.querySelectorAll('button, a, input, [role="status"], [role="alert"], p, h2, h3, span, svg, li')]
      .filter(element => visible(element) && !element.closest('[data-parchment-sheet], [data-parchment-card]'))
      .map(element => element.outerHTML.slice(0, 80))
  })
  expect(loose).toEqual([])
  // Compare against the configured viewport: an overflowing element can widen the layout viewport itself on phones.
  const configured = page.viewportSize()!.width
  expect(await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])).toEqual([configured, configured])
}

async function shot(page: Page, info: TestInfo, name: string) {
  await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true, animations: 'disabled' })
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/${name}.png`, fullPage: true, animations: 'disabled' })
}

for (const width of [320, 390, 1280]) {
  test.describe(`deck collection on the stone wall at ${width}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width, height: 800 }) })

    test('loaded collection with an expanded archive', async ({ page }, info) => {
      await fixture(page, 'loaded')
      await page.getByRole('button', { name: 'Archivierte Decks' }).click()
      await expect(page.getByRole('list', { name: 'Archivierte Decks' })).toBeVisible()
      await expect(page.getByText('Illustrationen © Wizards of the Coast · Scryfall')).toBeVisible()
      await expectEverythingOnParchment(page)
      await shot(page, info, `decks-loaded-${width}`)
    })

    for (const [read, ready] of [
      ['loading', 'list'], ['error', 'alert'], ['empty', 'seal'],
    ] as const) test(`${read} collection`, async ({ page }, info) => {
      await fixture(page, read)
      if (ready === 'list') await expect(page.getByRole('list', { name: 'Decks werden geladen' })).toBeVisible()
      if (ready === 'alert') await expect(page.getByRole('alert')).toContainText('Deine Decks konnten nicht geladen werden.')
      if (ready === 'seal') await expect(page.getByRole('button', { name: 'Erstes Deck erstellen' })).toBeVisible()
      await expectEverythingOnParchment(page)
      await shot(page, info, `decks-${read}-${width}`)
    })
  })
}

test('search without a match and an archive-only collection keep their texts on parchment', async ({ page }, info) => {
  // A short window makes the collection overflow, so the search field appears.
  await page.setViewportSize({ width: 390, height: 360 })
  await fixture(page, 'loaded', [deck(4, 'Shelved', true), ...Array.from({ length: 4 }, (_, n) => deck(10 + n, `Old ${n}`, true))])
  await expect(page.getByText('Keine aktiven Decks vorhanden.')).toBeVisible()
  await expectEverythingOnParchment(page)
  await page.getByRole('searchbox', { name: 'Deckname oder Commander suchen' }).fill('nothing like this')
  await expect(page.getByRole('status').filter({ hasText: 'Keine passenden Decks gefunden' })).toBeVisible()
  await expectEverythingOnParchment(page)
  await shot(page, info, 'decks-no-match-390')
})
