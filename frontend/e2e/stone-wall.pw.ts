import { expect, test, type Locator, type Page } from '@playwright/test'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'
import { listEntries } from './groupList.ts'

const id = (n: number) => `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`
const owner = { userId: id(1), username: 'Ada', role: 'OWNER' }
const admin = { userId: id(2), username: 'Emil', role: 'ADMIN' }
const member = { userId: id(3), username: 'Mara', role: 'MEMBER' }
const people = [owner, admin, member]
const quickProfiles = Array.from({ length: 10 }, (_, index) => ({
  userId: id(10 + index), username: `Quick profile ${index + 1}`, role: 'MEMBER', quickProfile: true,
}))
const group = { id: id(100), name: 'Friday Commander' }
const base = `/playgroups/${group.id}`
const statistics = `${base}/statistics`
const apiBase = `/api/groups/${group.id}`
const invite = 'AbCdEfGhIjKlMnOpQrSt_-'
const transfer = { id: id(80), groupId: group.id, requesterId: owner.userId, requesterUsername: owner.username,
  targetUserId: admin.userId, targetUsername: admin.username, state: 'PENDING', createdAt: '2026-11-01T10:00:00Z', resolvedAt: null }

const commander = {
  name: 'Karn, Silver Golem', position: 1, oracleId: id(401), selectionRef: { scryfallCardId: id(301) },
  scryfallCardId: id(301), canBeSoleCommander: true, requiresChosenColor: false, chosenColor: null,
  colorIdentity: [], effectiveColorIdentity: [], artworkFaceIndex: null, artCropUrl: null, illustrationId: null,
  artist: null, scryfallUri: null, pairing: { roles: [], partnerWith: [], variants: [] },
}
const deck = { name: 'Dragon Engine', colorIdentity: [], archived: false, commanders: [commander] }
const game = { id: id(20), groupId: group.id, creatorId: owner.userId, recordedAt: '2026-11-09T10:00:00Z',
  playedOn: '2026-11-08', result: 'WIN', winnerUserId: owner.userId, alternateWinCon: false,
  participants: people.slice(0, 2).map(({ userId, username }, index) => ({
    userId, username, startPosition: index + 1, placement: index + 1, stillInGame: index === 0, deckId: id(40 + index),
    deck: { ...deck, id: id(40 + index) },
  })),
}
const statsData = (empty: boolean, size: number) => {
  const counts = { games: 12, wins: 3, winRatePercent: 25 }
  const chart = empty ? { games: 0, wins: 0, winRatePercent: null } : counts
  return {
    players: empty ? [] : people.map(({ userId, username }) => ({ userId, username, ...counts })),
    decks: empty ? [] : [{ ...deck, deckId: id(40), ownerUserId: owner.userId, ownerUsername: owner.username, ...counts }],
    startPositions: (size ? [size] : [2, 3, 4, 5, 6]).map(playerCount => ({
      playerCount, seats: Array.from({ length: playerCount }, (_, index) => ({ startPosition: index + 1, ...chart })),
    })),
    manaColors: ['W', 'U', 'B', 'R', 'G', 'C'].map(color => ({ color, ...chart })),
    duration: empty ? { games: 0, measuredGames: 0, medianMillis: null, averageMillis: null }
      : { games: 12, measuredGames: 3, medianMillis: 3_600_000, averageMillis: 4_200_000 },
  }
}

type ReadState = 'empty' | 'loading' | 'error'
type Role = 'OWNER' | 'ADMIN' | 'MEMBER'
type Scenario = {
  list?: ReadState
  group?: ReadState
  games?: ReadState
  nextPage?: ReadState
  stats?: ReadState
  backgroundError?: boolean
  role?: Role
  quick?: boolean
  transfer?: 'pending' | 'stale' | 'outcome'
  leaveError?: boolean
}

function holdRead() {
  let release!: () => void
  const promise = new Promise<void>(resolve => { release = resolve })
  return { promise, release }
}

// The state lives in the fixtures. Navigating away releases held reads from the retired route.
async function stonePage(page: Page) {
  let scenario: Scenario = {}
  let gate = holdRead()
  let loaded = false
  page.on('close', () => gate.release())
  await page.route('**/api/**', async route => {
    const { pathname, searchParams } = new URL(route.request().url())
    const { role = 'OWNER', list, group: groupState, games, nextPage, stats, backgroundError, quick = true,
      transfer: transferState, leaveError } = scenario
    const roster = [
      { ...owner, role },
      { ...admin, role: role === 'OWNER' ? 'ADMIN' : 'OWNER' },
      { ...member, role: role === 'MEMBER' ? 'ADMIN' : 'MEMBER' },
    ]
    const reply = (json: unknown, status = 200) => route.fulfill({ json, status })
    const failure = () => reply({ status: 503, detail: 'Synthetic service failure' }, 503)
    const respond = async (state: ReadState | undefined, json: unknown) => {
      if (state === 'loading') await gate.promise
      return state === 'error' ? failure() : reply(json)
    }
    if (pathname === '/api/me') return reply({ id: owner.userId, username: owner.username })
    if (pathname === '/api/csrf') return reply({ headerName: 'X-CSRF-TOKEN', token: 'synthetic' })
    if (pathname === `/api/invitations/${invite}`) return reply({ groupName: group.name })
    if (pathname === '/api/groups/join') return reply({ ...group, role: 'MEMBER' })
    if (pathname === '/api/groups') return respond(list, list === 'empty' ? [] : listEntries([
      { ...group, role }, { id: id(101), name: 'Sunday Commander', role: 'MEMBER' },
    ]))
    if (pathname === apiBase) return respond(groupState, { ...group, role, members: quick ? [...roster, ...quickProfiles] : roster })
    if (pathname === `${apiBase}/membership` && leaveError) return failure()
    if (pathname === `${apiBase}/ownership-transfer`) {
      if (transferState === 'pending') return reply(role === 'ADMIN' ? {
        ...transfer, requesterId: admin.userId, requesterUsername: admin.username, targetUserId: owner.userId, targetUsername: owner.username,
      } : transfer)
      if (transferState === 'stale') return failure()
    }
    if (pathname === `${apiBase}/ownership-transfer/notices` && transferState === 'outcome') {
      return reply([{ ...transfer, state: 'ACCEPTED', resolvedAt: '2026-11-03T10:00:00Z' }])
    }
    if (pathname.startsWith(`${apiBase}/ownership-transfer/notices/`)) return route.fulfill({ status: 204 })
    if (await fulfillNoOwnershipTransfer(route)) return
    if (pathname === `${apiBase}/games/history`) {
      const cursor = searchParams.has('cursor')
      return respond(cursor ? nextPage : games, {
        games: games === 'empty' ? [] : [game], nextCursor: nextPage && !cursor ? 'next' : null,
      })
    }
    if (pathname === `${apiBase}/statistics`) {
      const size = Number(searchParams.get('playerCount'))
      if (backgroundError && size === 6) {
        await gate.promise
        return failure()
      }
      return respond(stats, statsData(stats === 'empty', size))
    }
    return reply([])
  })

  function state(next: Scenario) {
    gate.release()
    gate = holdRead()
    scenario = next
  }

  // Keep the frontend bundle loaded while exercising fresh route components.
  const navigate = (path: string) => page.evaluate(destination => {
    const idx = (window.history.state?.idx ?? 0) + 1
    const entry = { idx, key: `stone-${idx}`, usr: null }
    window.history.pushState(entry, '', destination)
    window.dispatchEvent(new PopStateEvent('popstate', { state: entry }))
  }, path)

  return {
    state,
    release: () => gate.release(),
    open: async (route: string, next: Scenario, ready: Locator) => {
      if (loaded) {
        // The game editor has no wall (it keeps its wood table): the next route mounts a fresh one.
        await navigate(`${base}/games/new`)
        await expect(page.locator('[data-stone-backdrop]')).toHaveCount(0)
        state(next)
        await navigate(route)
      } else {
        state(next)
        await page.goto(route)
        loaded = true
      }
      await expect(ready.first()).toBeVisible({ timeout: 10_000 })
      await expectWallClear(page)
    },
  }
}

const sheet = '[data-parchment-sheet]'

async function expectWallClear(page: Page) {
  await expect(page.locator('[data-stone-backdrop]')).toBeAttached()
  const exposed = await page.locator('main').evaluate(main => {
    const control = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=tab],[role=radio],[role=switch]'
    const icon = 'svg,img,[role=img]'
    const hasFill = (style: CSSStyleProperties) => style.backgroundImage !== 'none' ||
      !['transparent', 'rgba(0, 0, 0, 0)'].includes(style.backgroundColor)
    const hasSurface = (start: Element | null) => {
      for (let element = start; element && element !== main; element = element.parentElement) {
        if (hasFill(getComputedStyle(element))) return true
        // The shared sheet paints its full surface in ::before.
        if (element.hasAttribute('data-parchment-sheet') && hasFill(getComputedStyle(element, '::before'))) return true
      }
      return false
    }
    const visible = (element: Element) => {
      if (element.closest('script,style,option,[hidden],[role=dialog],[role=menu]') ||
          element.closest('button')?.textContent?.trim() === 'Show phone QR code') return false
      for (let ancestor: Element | null = element; ancestor && ancestor !== main; ancestor = ancestor.parentElement) {
        const { display, visibility, clip } = getComputedStyle(ancestor)
        if (display === 'none' || visibility !== 'visible' || clip !== 'auto') return false
      }
      return [...element.getClientRects()].some(rect => rect.width > 0 && rect.height > 0)
    }
    const label = (element: Element) => element.getAttribute('aria-label') ||
      element.textContent?.trim().replace(/\s+/g, ' ') || element.localName
    const found: string[] = []
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim()
      const element = node.parentElement
      if (!text || !element || !visible(element) || hasSurface(element)) continue
      const range = new Range()
      range.selectNodeContents(node)
      if ([...range.getClientRects()].some(rect => rect.width > 0 && rect.height > 0)) found.push(`Text: ${text}`)
    }
    for (const element of main.querySelectorAll(`${control},${icon}`)) {
      // A control's own fill can protect its label, but its focus indicator needs a surrounding surface.
      const surface = element.matches(control) ? element.parentElement : element
      if (visible(element) && !hasSurface(surface)) found.push(`Control or icon: ${label(element)}`)
    }
    const active = document.activeElement
    if (active && active !== main && main.contains(active) && visible(active) && !hasSurface(active.parentElement)) {
      const style = getComputedStyle(active)
      if (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) found.push(`Focus: ${label(active)}`)
    }
    return found
  })
  expect(exposed, `Exposed content at ${new URL(page.url()).pathname}`).toEqual([])
}

const reports = [
  ['players', '[aria-label="Spielerstatistiken"]', 'Noch keine Spielerstatistiken.'],
  ['decks', '[aria-label="Deckstatistiken"]', 'Noch keine Deckstatistiken.'],
  ['starting-seats', '[aria-label="Startplätze bei 4 Spielern"]', 'Noch keine Startplätze aufgezeichnet.'],
  ['mana-colors', 'ul[aria-label="Siegrate nach Manafarbe"]', 'Noch keine Manafarben aufgezeichnet.'],
  ['game-duration', 'dl', 'Noch keine Spiele aufgezeichnet.'],
] as const

for (const width of [320, 375, 1280]) {
  test.describe(`Stone wall surfaces at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, isMobile: width < 600, hasTouch: width < 600, reducedMotion: 'reduce' })
    test.describe.configure({ timeout: 60_000 })

    test('Playgroups and the group shell', async ({ page }) => {
      const view = await stonePage(page)
      const loading = page.getByText('Playgroups werden geladen…', { exact: true })
      const error = page.getByRole('button', { name: 'Playgroups aktualisieren' })
      await view.open('/', { list: 'loading' }, loading)
      await view.open('/playgroups', { list: 'loading' }, loading)
      await view.open('/playgroups', { list: 'empty' }, page.getByText(/Du bist noch keiner Playgroup beigetreten/))
      await expect(page.locator(sheet).filter({ has: page.getByRole('heading', { name: 'Meine Playgroups' }) })).toContainText('Du bist noch keiner Playgroup beigetreten.')
      await view.open('/playgroups', { list: 'error' }, error)
      view.state({})
      await error.click()
      await expect(page.getByRole('list', { name: 'Deine Playgroups' })).toBeVisible()
      await expectWallClear(page)
      await view.open(base, { group: 'loading' }, page.getByText('Gruppenberechtigung wird geprüft…'))
      await view.open(base, { group: 'error' }, page.getByRole('button', { name: 'Gruppe erneut laden' }))
    })

    test('Overview states and group notices', async ({ page }) => {
      const view = await stonePage(page)
      const games = page.getByRole('list', { name: 'Letzte Spiele' })
      const stats = page.getByRole('list', { name: 'Gesamtsiegquoten' })
      await view.open(base, {}, games)
      await view.open(base, { role: 'MEMBER' }, stats)
      await view.open(base, { games: 'empty', stats: 'empty' }, page.getByText(/Tamiyo hat noch keine Aufzeichnungen/))
      await view.open(base, { games: 'loading', stats: 'loading' }, page.getByText('Letzte Spiele werden geladen…'))
      await expect(page.locator(sheet).filter({ has: page.getByRole('heading', { name: 'Letzte Spiele' }) }))
        .toContainText('Letzte Spiele werden geladen…')
      const retry = page.getByRole('button', { name: 'Übersicht erneut laden' })
      await view.open(base, { games: 'error', stats: 'error' }, retry)
      await view.open(base, { games: 'error' }, stats)
      await expect(retry).toBeVisible()
      await expectWallClear(page)
      await view.open(base, { stats: 'error' }, games)
      await expect(retry).toBeVisible()
      await expectWallClear(page)
      await view.open(base, { role: 'ADMIN', transfer: 'pending' }, page.getByRole('heading', { name: 'Eigentümerübertragung' }))
      await view.open(base, { role: 'MEMBER', transfer: 'outcome' }, page.getByText(/hat die Eigentümerschaft übernommen/))
      view.state({ role: 'MEMBER' })
      await page.goto(`/invite/${invite}`)
      await page.getByRole('button', { name: 'Playgroup beitreten' }).click()
      await expect(page.getByText('Du bist der Playgroup beigetreten.')).toBeVisible()
      await expectWallClear(page)
    })

    test('Games history, pagination, access recovery and focus', async ({ page }) => {
      const view = await stonePage(page)
      const games = `${base}/games`
      const panel = page.getByRole('tabpanel', { name: 'Games' })
      const record = page.getByRole('link', { name: 'Spiel erfassen' })
      await view.open(games, {}, page.getByText('Du hast das Ende der Bibliothek erreicht.'))
      await expect(panel.locator(sheet).first()).toContainText('Spielehistorie')
      await page.getByRole('tab', { name: 'Games', selected: true }).focus()
      await page.keyboard.press('Shift+Tab')
      await expect(record).toBeFocused()
      await expect(record).toHaveCSS('outline-style', 'solid')
      await expectWallClear(page)
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await expect(panel).toBeFocused()
      await expect(panel.locator(`${sheet} [data-games-panel-focus]`)).toHaveCSS('outline-style', 'solid')
      await expectWallClear(page)
      await view.open(games, { games: 'empty', role: 'MEMBER' }, page.getByText(/Tamiyo hat noch keine Aufzeichnungen/))
      await view.open(games, { games: 'loading' }, page.getByText('Spielehistorie wird geladen…'))
      const retry = page.getByRole('button', { name: 'Refresh games' })
      await view.open(games, { games: 'error' }, retry)
      for (const nextPage of ['loading', 'error'] as const) {
        await view.open(games, { nextPage }, page.getByRole('list', { name: 'Game history' }))
        await page.locator('[data-history-sentinel]').scrollIntoViewIfNeeded()
        const status = nextPage === 'loading' ? 'Weitere Spiele werden geladen…' : 'Weitere Spiele konnten nicht geladen werden.'
        await expect(page.getByText(status)).toBeVisible()
        await expectWallClear(page)
      }
      for (const group of ['loading', 'error'] as const) {
        await view.open(games, { games: 'error' }, retry)
        view.state({ group })
        await retry.click()
        const status = group === 'loading' ? 'Checking group access…' : 'Refresh group access'
        await expect(page.getByText(status, { exact: true })).toBeVisible()
        await expectWallClear(page)
      }
    })

    test('Members roles, empty directory, transfer and leave', async ({ page }) => {
      const view = await stonePage(page)
      const members = `${base}/members`
      const list = page.getByRole('list', { name: 'Aktive Mitglieder' })
      const leave = page.getByRole('button', { name: 'Playgroup verlassen' })
      await view.open(members, {}, list)
      await view.open(members, { role: 'MEMBER' }, leave)
      await page.getByRole('searchbox', { name: 'Mitglieder suchen' }).fill('No such member')
      await expect(page.getByText('Keine Mitglieder gefunden')).toBeVisible()
      await expect(page.locator(sheet).filter({ has: page.getByRole('button', { name: 'Suche zurücksetzen' }) }))
        .toContainText('Keine Mitglieder gefunden')
      await expectWallClear(page)
      await view.open(members, { quick: false }, list)
      await page.getByRole('button', { name: 'Nur Schnellprofile' }).click()
      await expect(page.getByText('Keine Schnellprofile vorhanden')).toBeVisible()
      await expectWallClear(page)
      await view.open(members, { transfer: 'pending' }, page.getByText('Eigentümerübertragung angefragt'))
      await view.open(members, { role: 'ADMIN', transfer: 'pending' }, page.getByRole('heading', { name: 'Eigentümerübertragung' }))
      await view.open(members, { transfer: 'stale' }, page.getByText('Der Status der Eigentümerübertragung konnte nicht geprüft werden.'))
      await view.open(members, { role: 'MEMBER', leaveError: true }, leave)
      await leave.click()
      await page.getByRole('button', { name: 'Gruppe verlassen', exact: true }).click()
      await expect(page.getByText(/Der Austritt wurde nicht bestätigt/)).toBeVisible()
      await expectWallClear(page)
    })

    test('Statistics landing and chooser', async ({ page }) => {
      const view = await stonePage(page)
      await view.open(statistics, {}, page.getByRole('list', { name: 'Decks mit der höchsten Siegrate' }))
      await view.open(statistics, { stats: 'empty' }, page.getByText('Noch keine Deckstatistiken.'))
      await view.open(statistics, { stats: 'loading' }, page.locator('.MuiSkeleton-root'))
      await view.open(statistics, { stats: 'error' }, page.getByText('Die Statistiken konnten nicht geladen werden.'))
      await view.open(`${statistics}/reports`, {}, page.getByRole('heading', { name: 'Alle Statistiken' }))
      await page.getByRole('button', { name: 'Gruppe', exact: true }).click()
      await expect(page.getByRole('link', { name: 'Siegrate nach Manafarbe' })).toBeVisible()
      await expectWallClear(page)
    })

    for (const [report, populated, empty] of reports) {
      test(`Statistics report surfaces for ${report}`, async ({ page }) => {
        const view = await stonePage(page)
        const route = `${statistics}/reports/${report}`
        const result = page.locator(populated)
        const error = page.getByText('Die Statistiken konnten nicht geladen werden.')
        await view.open(route, {}, result)
        // #496: on phones the sort controls head the report's bronze plate instead of a parchment sheet.
        if (width < 600 && (report === 'players' || report === 'decks')) {
          await expect(page.locator('[data-bronze-plate]').getByLabel('Sortieren nach')).toBeVisible()
          await expect(page.locator(sheet).filter({ has: page.getByLabel('Sortieren nach') })).toHaveCount(0)
        }
        await view.open(route, { stats: 'empty' }, page.getByText(empty, { exact: false }))
        await view.open(route, { stats: 'loading' }, page.locator('.MuiSkeleton-root'))
        await view.open(route, { stats: 'error' }, error)
        if (width < 600 && (report === 'players' || report === 'decks')) {
          // Without a result there is no plate and so no sort controls; the retry follows the filter.
          const retry = page.getByRole('button', { name: 'Erneut versuchen' })
          await expect(page.getByLabel('Sortieren nach')).toHaveCount(0)
          await page.getByRole('radio', { name: 'Alle', exact: true }).focus()
          await page.keyboard.press('Tab')
          await expect(retry).toBeFocused()
          await expectWallClear(page)
        }
        await view.open(route, { backgroundError: true }, result)
        view.release()
        await expect(error).toBeVisible()
        await expectWallClear(page)
      })
    }
  })
}

// #451, PO decision of 2026-12-10 (mobile first): the fire flickers only on touch screens without a
// mouse. Desktop browsers show it at rest, drawn into the wall without the bright copies, which made
// desktop Firefox stutter while scrolling even when they did not change.
for (const [device, touch, width] of [['touch screen', true, 375], ['desktop', false, 1280]] as const) {
  test.describe(`Firelight on a ${device}`, () => {
    test.use({ viewport: { width, height: 900 }, isMobile: touch, hasTouch: touch })

    test(touch ? 'the fire flickers' : 'the fire rests', async ({ page }) => {
      const view = await stonePage(page)
      await view.open('/playgroups', {}, page.getByRole('list', { name: 'Deine Playgroups' }))
      const firelight = () => page.evaluate(() => document.getAnimations().filter(animation => animation.id === 'stone-firelight').length)
      const glow = page.locator('[data-firelight-glow]').first()
      // `will-change` follows the same decision that starts the fire, and is set when the layer renders.
      await expect(glow).toHaveCSS('will-change', touch ? 'opacity' : 'auto')
      if (touch) {
        await expect.poll(firelight).toBe(4)
        await expect(page.locator('[data-firelight-edges]')).toHaveCount(2)
        // After a segment boundary the finished segment keeps filling until the next one shows; a
        // switch to the resting fire must still leave no old light behind.
        await page.evaluate(() => document.getAnimations()
          .filter(animation => animation.id === 'stone-firelight').forEach(animation => animation.finish()))
        await expect.poll(() => page.evaluate(() => document.getAnimations()
          .filter(animation => animation.id === 'stone-firelight' && animation.playState === 'running').length)).toBe(4)
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await expect(page.locator('[data-firelight-edges]')).toHaveCount(0)
        await expect.poll(firelight).toBe(0)
        await expect(glow).toHaveCSS('opacity', '0.42')
        await expect(page.locator('[data-firelight-glow]').last()).toHaveCSS('opacity', '0.34')
      } else {
        expect(await firelight()).toBe(0)
        await expect(glow).toHaveCSS('opacity', '0.42')
        await expect(page.locator('[data-firelight-edges]')).toHaveCount(0)
      }
    })
  })
}
