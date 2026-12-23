import { expect, test, type Page } from '@playwright/test'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'
import { listEntries } from './groupList.ts'

const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`
const user = { id: id(2), username: 'Demo' }
const group = { id: id(1), name: 'Friday Night Commander', role: 'OWNER', members: [{ userId: user.id, username: user.username, role: 'OWNER' }] }
const groupPath = `/playgroups/${group.id}`
const stats = { players: [], decks: [],
  startPositions: [2, 3, 4, 5, 6].map(playerCount => ({ playerCount, seats: Array.from({ length: playerCount }, (_, i) => ({ startPosition: i + 1, games: 0, wins: 0, winRatePercent: null })) })),
  manaColors: ['W', 'U', 'B', 'R', 'G', 'C'].map(color => ({ color, games: 0, wins: 0, winRatePercent: null })),
  duration: { games: 0, measuredGames: 0, medianMillis: null, averageMillis: null },
}

async function setup(page: Page) {
  const state = { signedIn: true, groups: [group], error: false, block: null as Promise<void> | null }
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ status: state.signedIn ? 200 : 401, json: state.signedIn ? user : {} })
    if (path === '/api/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'synthetic' } })
    if (path === '/api/session') {
      state.signedIn = true
      return route.fulfill({ json: user })
    }
    if (path === '/api/groups') {
      if (state.block) await state.block
      return route.fulfill({ status: state.error ? 503 : 200, json: state.error ? {} : listEntries(state.groups) })
    }
    if (await fulfillNoOwnershipTransfer(route)) return
    if (path === `/api/groups/${group.id}`) return route.fulfill({ json: group })
    if (path.endsWith('/statistics')) return route.fulfill({ json: stats })
    if (path.endsWith('/games/history')) return route.fulfill({ json: { games: [], nextCursor: null } })
    if (path === '/api/decks' || path.endsWith('/running-games')) return route.fulfill({ json: [] })
    throw new Error(`Unexpected request: ${path}`)
  })
  return state
}

async function capture(page: Page, name: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true })
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/${name}.png`, fullPage: true })
}

for (const width of [375, 1280]) {
  test(`sole-group default entry replaces history and deliberate list exits remain available at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    await setup(page)
    await page.goto('/decks')
    await expect(page.getByRole('heading', { name: 'Meine Decks' })).toBeVisible()
    await page.goto('/')
    await expect(page).toHaveURL(groupPath)
    await expect(page.getByRole('tab', { name: 'Overview', selected: true })).toBeVisible()
    await expect(page.getByText('Tamiyo hat noch keine Aufzeichnungen angefertigt. Sobald ihr ein paar Runden gespielt habt, seht ihr hier eure Historie.')).toBeVisible()
    await capture(page, `single-entry-overview-${width}`)
    await page.goBack()
    await expect(page).toHaveURL('/decks')
    await page.goForward()
    await expect(page).toHaveURL(groupPath)
    await page.getByRole('link', { name: 'Zurück zu Playgroups' }).click()
    await expect(page).toHaveURL('/playgroups')
    await expect(page.getByRole('button', { name: group.name, exact: true })).toBeVisible()
    const create = page.getByRole('button', { name: 'Playgroup erstellen', exact: true })
    await create.focus()
    await expect(create).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('textbox', { name: 'Name der Playgroup' })).toBeFocused()
    await page.getByRole('button', { name: 'Abbrechen' }).click()
    await page.getByRole('button', { name: group.name, exact: true }).click()
    await expect(page).toHaveURL(groupPath)
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Playgroups' }).click()
    await expect(page).toHaveURL('/playgroups')
    await expect(create).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: group.name, exact: true })).toBeVisible()
    await expect(page).toHaveURL('/playgroups')
  })
}

test('loading has no list flash; failure replaces with the list and retry stays there', async ({ page }) => {
  const state = await setup(page)
  let release!: () => void
  state.block = new Promise<void>(resolve => { release = resolve })
  state.error = true
  await page.goto('/')
  await expect(page.getByRole('status')).toHaveText('Playgroups werden geladen…')
  await expect(page.getByRole('heading', { name: 'Meine Playgroups' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Playgroup erstellen' })).toHaveCount(0)
  await capture(page, 'single-entry-loading')
  release()
  await expect(page).toHaveURL('/playgroups')
  const retry = page.getByRole('button', { name: 'Playgroups aktualisieren' })
  await expect(retry).toBeVisible()
  await capture(page, 'single-entry-error')
  state.error = false
  await retry.click()
  await expect(page.getByRole('button', { name: group.name, exact: true })).toBeVisible()
  await expect(page).toHaveURL('/playgroups')
})

test('navigation during the entry read cancels automatic opening', async ({ page }) => {
  const state = await setup(page)
  let release!: () => void
  state.block = new Promise<void>(resolve => { release = resolve })
  await page.goto('/')
  await expect(page.getByRole('status')).toHaveText('Playgroups werden geladen…')
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Playgroups' }).click()
  await expect(page).toHaveURL('/playgroups')
  release()
  await expect(page.getByRole('button', { name: group.name, exact: true })).toBeVisible()
  await expect(page).toHaveURL('/playgroups')
})

test('password login from the default entry opens the sole group', async ({ page }) => {
  const state = await setup(page); state.signedIn = false
  await page.goto('/')
  await page.getByRole('textbox', { name: 'E-Mail' }).fill('demo@example.test')
  await page.getByLabel('Passwort', { exact: true }).fill('synthetic-password')
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click()
  await expect(page).toHaveURL(groupPath)
  await expect(page.getByRole('heading', { name: group.name, exact: true })).toBeVisible()
})

test('zero and multiple memberships fall back to the list', async ({ page }) => {
  const state = await setup(page)
  state.groups = []
  await page.goto('/')
  await expect(page).toHaveURL('/playgroups')
  await expect(page.getByText('Du bist noch keiner Playgroup beigetreten. Erstelle eine eigene Playgroup oder öffne einen Einladungslink.')).toBeVisible()
  state.groups = [group, { ...group, id: id(3), name: 'Another group' }]
  await page.goto('/')
  await expect(page).toHaveURL('/playgroups')
  await expect(page.getByRole('list', { name: 'Deine Playgroups' }).getByRole('listitem')).toHaveCount(2)
})
