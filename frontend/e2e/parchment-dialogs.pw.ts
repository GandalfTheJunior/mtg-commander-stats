import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test'
import { expectNoMidWordBreaks } from './wordBreaks.ts'
import { transitionsFinished } from './animations.ts'

// #457: the playgroup and profile-claim dialogs on the parchment sheet with stamped wax-seal main actions,
// with synthetic, non-sensitive API responses.
const id = (value: number) => `eeeeeeee-eeee-4eee-8eee-${String(value).padStart(12, '0')}`
const groupId = id(100)
const base = `/api/groups/${groupId}`
const profileId = id(5)
const invitationPath = `${base}/quick-profiles/${profileId}/invitation`
const code = 'Qr5tUvWxYz0123456789_-'
type Member = { userId: string; username: string; role: 'OWNER' | 'ADMIN' | 'MEMBER'; quickProfile?: boolean }
const owner: Member = { userId: id(1), username: 'Gandalf', role: 'OWNER' }
const admin: Member = { userId: id(2), username: 'Saruman', role: 'ADMIN' }
const roster: Member[] = [owner, admin, { userId: id(3), username: 'Aragorn', role: 'MEMBER' },
  { userId: profileId, username: 'Flinker Waschbär', role: 'MEMBER', quickProfile: true }]
const transfer = { id: id(70), groupId, requesterId: owner.userId, requesterUsername: owner.username, targetUserId: admin.userId,
  targetUsername: admin.username, state: 'PENDING', createdAt: '2026-11-01T10:00:00Z', resolvedAt: null }
type Options = { viewer?: Member; pending?: boolean; active?: boolean; user?: { id: string; username: string }; accept?: Promise<number> }

async function mockApi(page: Page, { viewer = owner, pending = false, active = false, user, accept }: Options = {}) {
  await page.route('**/api/**', async route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const method = request.method()
    if (path === '/api/me') await route.fulfill({ json: user ?? { id: viewer.userId, username: viewer.username } })
    else if (path === '/api/csrf') await route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'demo' } })
    else if (path === '/api/groups') await route.fulfill({ json: [{ id: groupId, name: 'Commander-Runde', role: viewer.role }] })
    else if (path === base) await route.fulfill({ json: { id: groupId, name: 'Commander-Runde', role: viewer.role, members: roster } })
    else if (path === `${base}/ownership-transfer`) await route.fulfill(pending ? { json: transfer } : { status: 404, json: {} })
    else if (path === `${base}/quick-profiles` && method === 'POST')
      await route.fulfill({ status: 201, json: { userId: id(9), username: 'Hairy Zombie', role: 'MEMBER', quickProfile: true } })
    else if (path === invitationPath && method === 'GET')
      await route.fulfill({ json: { active, expiresAt: active ? new Date(Date.now() + 45 * 60_000).toISOString() : null } })
    else if (path === invitationPath && method === 'POST')
      await route.fulfill({ status: 201, json: { code, expiresAt: new Date(Date.now() + 60 * 60_000).toISOString() } })
    else if (path === `/api/profile-invitations/${code}/accept` && accept) await route.fulfill({ status: await accept, json: {} })
    else if (path === `/api/profile-invitations/${code}`) await route.fulfill({ json: { groupName: 'Commander-Runde', profileName: 'Flinker Waschbär' } })
    else await route.fulfill({ json: [] })
  })
}
const withShare = (page: Page) => page.addInitScript(() => {
  Object.defineProperty(Navigator.prototype, 'share', { value: () => Promise.resolve(), configurable: true })
  Object.defineProperty(Navigator.prototype, 'canShare', { value: () => true, configurable: true })
})

/** The sheet's own animations (its clip and its roll), sought to `at` when given; the seals are stamped separately. */
function sheet(dialog: Locator, at?: number) {
  return dialog.evaluate((paper, time) => {
    const animations = paper.getAnimations({ subtree: true }).filter(animation => (animation.effect as KeyframeEffect).target === paper)
    if (time !== undefined) for (const animation of animations) { animation.pause(); animation.currentTime = time }
    return { count: animations.length, rollLeft: parseFloat(getComputedStyle(paper, '::after').left), width: paper.getBoundingClientRect().width }
  }, at)
}
/** Each seal's keyframe animations (its stamp), with their delays. */
const stamps = (dialog: Locator) => dialog.evaluate(paper => Array.from(paper.querySelectorAll('.wax-seal'))
  .map(seal => seal.getAnimations().filter(animation => animation instanceof CSSAnimation).map(animation => animation.effect!.getTiming().delay as number)))
const finish = (dialog: Locator) => dialog.evaluate(paper => paper.getAnimations({ subtree: true }).forEach(animation => animation.finish()))
const noHorizontalOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)

async function shot(page: Page, info: TestInfo, name: string) {
  await transitionsFinished(page)
  await page.screenshot({ path: info.outputPath(`${name}.png`) })
  if (process.env.MTG_SCREENSHOTS) await page.screenshot({ path: `${process.env.MTG_SCREENSHOTS}/${name}.png` })
}

/**
 * The dialog unrolls from the right edge to the left, its seals (named in order) are stamped once after the unroll,
 * and at rest the sheet fits the viewport without broken words; secondary actions follow below the seal.
 */
async function opensSealed(page: Page, info: TestInfo, dialog: Locator, seals: string[], name: string, below: string[] = []) {
  await expect(dialog).toBeAttached()
  const start = await sheet(dialog, 0)
  expect(start.count).toBe(2)
  expect(start.rollLeft).toBeGreaterThan(start.width - 20)
  const stamped = await stamps(dialog)
  expect(stamped).toHaveLength(seals.length)
  for (const [delay] of stamped) expect(delay).toBeLessThanOrEqual(450)
  await finish(dialog)
  expect(await sheet(dialog)).toMatchObject({ count: 0, rollLeft: -7 })
  for (const label of seals) {
    const seal = dialog.getByRole('button', { name: label, exact: true })
    await expect(seal.locator('.wax-seal')).toBeVisible()
    await expect(seal).toHaveText(label)
    const box = (await seal.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(48)
    for (const other of below) {
      const ink = (await dialog.getByRole('button', { name: other, exact: true }).boundingBox())!
      expect(ink.y).toBeGreaterThanOrEqual(box.y + box.height)
    }
  }
  expect(await noHorizontalOverflow(page)).toBe(true)
  await expectNoMidWordBreaks(dialog) // #449
  await shot(page, info, name)
  // Stamped only once per opening.
  expect((await stamps(dialog)).flat()).toEqual([])
}

/**
 * Closes inside the page and reads the roll-up at fixed points, as the pilot's test does (#456). It reads right after
 * React has committed the close (a few microtasks), not after a frame: WebKit may deliver the next frame only after
 * the dialog's 350ms exit timer has removed the sheet.
 */
async function rollsUp(dialog: Locator) {
  const rolling = await dialog.evaluate(async paper => {
    paper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    for (let i = 0; i < 5; i++) await Promise.resolve()
    const animations = paper.getAnimations({ subtree: true }).filter(animation => (animation.effect as KeyframeEffect).target === paper)
    const rollAt = (time: number) => {
      for (const animation of animations) { animation.pause(); animation.currentTime = time }
      return parseFloat(getComputedStyle(paper, '::after').left)
    }
    return { count: animations.length, start: rollAt(0), middle: rollAt(175), mounted: paper.isConnected }
  })
  expect(rolling).toMatchObject({ count: 2, start: -7, mounted: true })
  expect(rolling.middle).toBeGreaterThan(-7)
  await expect(dialog).toHaveCount(0)
}

for (const width of [320, 1280]) {
  test.describe(`at ${width}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width, height: width === 320 ? 640 : 900 }) })

    test('Playgroup erstellen', async ({ page }, info) => {
      await mockApi(page)
      await page.goto('/playgroups')
      const trigger = page.getByRole('button', { name: 'Playgroup erstellen' })
      await trigger.click()
      const dialog = page.getByRole('dialog', { name: 'Playgroup erstellen' })
      await opensSealed(page, info, dialog, ['Erstellen'], `dialog-create-group-${width}`, ['Abbrechen'])
      await expect(dialog.getByRole('textbox', { name: 'Name der Playgroup' })).toBeFocused()
      await rollsUp(dialog)
      await expect(trigger).toBeFocused()
    })

    test('member confirmations, quick profile created and rename', async ({ page }, info) => {
      await mockApi(page)
      await page.goto(`/playgroups/${groupId}/members`)
      for (const [row, action, title, seal, shotName] of [
        ['Saruman', 'Zum Mitglied zurückstufen', 'Zum Mitglied zurückstufen?', 'Zurückstufung bestätigen', 'demote'],
        ['Aragorn', 'Zum Admin ernennen', 'Zum Admin ernennen?', 'Ernennung bestätigen', 'promote'],
        ['Aragorn', 'Aus Gruppe entfernen', 'Mitglied entfernen?', 'Mitglied entfernen', 'remove'],
        ['Saruman', 'Eigentümerschaft übertragen', 'Eigentümerschaft anbieten?', 'Angebot senden', 'transfer'],
        ['Flinker Waschbär', 'Schnellprofil löschen', 'Schnellprofil löschen?', 'Schnellprofil löschen', 'delete'],
      ]) {
        await page.getByRole('button', { name: new RegExp(`^Aktionen für ${row}`) }).click()
        await page.getByRole('menuitem', { name: action }).click()
        const dialog = page.getByRole('dialog', { name: title })
        await opensSealed(page, info, dialog, [seal], `dialog-${shotName}-${width}`, ['Abbrechen'])
        // The initial focus stays where it was (the dialog), never on the seal.
        await expect(dialog.getByRole('button', { name: seal, exact: true })).not.toBeFocused()
        await rollsUp(dialog)
      }

      await page.getByRole('button', { name: /Aktionen für Flinker Waschbär/ }).click()
      await page.getByRole('menuitem', { name: 'Schnellprofil umbenennen' }).click()
      const rename = page.getByRole('dialog', { name: 'Schnellprofil umbenennen' })
      await opensSealed(page, info, rename, ['Speichern'], `dialog-rename-${width}`, ['Abbrechen'])
      await rollsUp(rename)

      await page.getByRole('button', { name: /Schnellprofil erstellen/ }).click()
      const created = page.getByRole('dialog', { name: 'Schnellprofil erstellt' })
      await opensSealed(page, info, created, ['Übernehmen'], `dialog-profile-created-${width}`, ['Namen ändern'])
      await created.getByRole('button', { name: 'Namen ändern' }).click()
      await expect(page.getByRole('dialog', { name: 'Schnellprofil umbenennen' })).toBeVisible()
    })

    test('Playgroup verlassen and the ownership offer dialogs', async ({ page }, info) => {
      await mockApi(page, { viewer: admin, pending: true })
      await page.goto(`/playgroups/${groupId}/members`)
      await page.getByRole('button', { name: 'Playgroup verlassen' }).click()
      const leave = page.getByRole('dialog', { name: 'Playgroup verlassen?' })
      await opensSealed(page, info, leave, ['Gruppe verlassen'], `dialog-leave-${width}`, ['Abbrechen'])
      await rollsUp(leave)

      await page.getByRole('button', { name: 'Was bedeutet das?' }).click()
      const about = page.getByRole('dialog', { name: 'Was bedeutet das?' })
      await opensSealed(page, info, about, ['Verstanden'], `dialog-transfer-info-${width}`)
      await rollsUp(about)

      await page.getByRole('button', { name: 'Annehmen' }).click()
      const accept = page.getByRole('dialog', { name: 'Eigentümerschaft übernehmen?' })
      await opensSealed(page, info, accept, ['Übernahme bestätigen'], `dialog-transfer-accept-${width}`, ['Abbrechen'])
      await rollsUp(accept)
    })

    test('Profilübernahme einladen with share and copy seals', async ({ page }, info) => {
      await withShare(page)
      await mockApi(page)
      await page.goto(`/playgroups/${groupId}/members`)
      await page.getByRole('button', { name: /Aktionen für Flinker Waschbär/ }).click()
      await page.getByRole('menuitem', { name: 'Zur Profilübernahme einladen' }).click()
      const dialog = page.getByRole('dialog', { name: 'Profilübernahme einladen' })
      // Before an invitation exists, every control stays an ink button.
      await opensSealed(page, info, dialog, [], `dialog-claim-inactive-${width}`)
      await dialog.getByRole('button', { name: 'Einladung erstellen' }).click()
      await expect(dialog.getByText('Neue Einladung erstellt')).toBeVisible()
      // Seals that appear later wait at most for the rest of the unroll (at once once it has ended), the copy seal
      // shortly after the share seal.
      const [share, copy] = await stamps(dialog)
      expect(share[0]).toBeGreaterThanOrEqual(0)
      expect(share[0]).toBeLessThan(450)
      expect(copy[0]).toBeGreaterThan(share[0])
      await finish(dialog)
      for (const label of ['Teilen', 'Link kopieren']) await expect(dialog.getByRole('button', { name: label }).locator('.wax-seal')).toBeVisible()
      expect(await dialog.locator('button:has(> .wax-seal)').count()).toBe(2)
      expect(await noHorizontalOverflow(page)).toBe(true)
      await expectNoMidWordBreaks(dialog)
      await shot(page, info, `dialog-claim-created-${width}`)
      await rollsUp(dialog)
    })

    test('Einladung ersetzen? and Einladung widerrufen?', async ({ page }, info) => {
      await mockApi(page, { active: true })
      await page.goto(`/playgroups/${groupId}/members`)
      await page.getByRole('button', { name: /Aktionen für Flinker Waschbär/ }).click()
      await page.getByRole('menuitem', { name: 'Zur Profilübernahme einladen' }).click()
      const issuer = page.getByRole('dialog', { name: 'Profilübernahme einladen' })
      await expect(issuer.getByText('Aktive Einladung')).toBeVisible()
      await finish(issuer)
      for (const [entry, title, seal, shotName] of [
        ['Neue Einladung erstellen', 'Einladung ersetzen?', 'Neuen Link erstellen', 'replace'],
        ['Einladung widerrufen', 'Einladung widerrufen?', 'Einladung widerrufen', 'revoke'],
      ]) {
        await issuer.getByRole('button', { name: entry }).click()
        const confirm = page.getByRole('dialog', { name: title })
        await opensSealed(page, info, confirm, [seal], `dialog-claim-${shotName}-${width}`, ['Abbrechen'])
        await rollsUp(confirm)
      }
    })

    test('Schnellprofil übernehmen?', async ({ page }, info) => {
      await mockApi(page, { user: { id: id(8), username: 'Frodo' } })
      await page.goto(`/claim/${code}`)
      await page.getByRole('button', { name: 'Profil übernehmen' }).click()
      const dialog = page.getByRole('dialog', { name: 'Schnellprofil übernehmen?' })
      await opensSealed(page, info, dialog, ['Jetzt übernehmen'], `dialog-claim-accept-${width}`, ['Abbrechen'])
      await rollsUp(dialog)
    })
  })
}

test('an error response that clears the claim preview still rolls the confirmation up', async ({ page }) => {
  let respond!: (status: number) => void
  await mockApi(page, { user: { id: id(8), username: 'Frodo' }, accept: new Promise(resolve => { respond = resolve }) })
  await page.goto(`/claim/${code}`)
  await page.getByRole('button', { name: 'Profil übernehmen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Schnellprofil übernehmen?' })
  await expect(dialog.getByRole('button', { name: 'Jetzt übernehmen' })).toBeVisible()
  await finish(dialog)
  await dialog.getByRole('button', { name: 'Jetzt übernehmen' }).click()
  await expect(dialog.getByRole('button', { name: 'Übernahme läuft…' })).toBeDisabled()
  // Installs a watch on the sheet's closing style (its class changes when it closes) before releasing the response,
  // then reads the roll-up at fixed points (as the pilot's test does). A frame-based wait could miss it in WebKit
  // (see `rollsUp`).
  await dialog.evaluate(paper => {
    (window as unknown as { rolling: Promise<unknown> }).rolling = new Promise((resolve, reject) => {
      const check = () => {
        const animations = paper.getAnimations({ subtree: true }).filter(animation => (animation.effect as KeyframeEffect).target === paper)
        if (animations.length !== 2) return
        observer.disconnect()
        const rollAt = (time: number) => {
          for (const animation of animations) { animation.pause(); animation.currentTime = time }
          return parseFloat(getComputedStyle(paper, '::after').left)
        }
        resolve({ start: rollAt(0), middle: rollAt(175), name: paper.textContent ?? '' })
      }
      const observer = new MutationObserver(check)
      observer.observe(paper, { attributes: true, attributeFilter: ['class'] })
      setTimeout(() => { observer.disconnect(); reject(new Error('no roll-up')) }, 5000)
    })
  })
  respond(400)
  const rolling = page.evaluate(() => (window as unknown as { rolling: Promise<{ start: number; middle: number; name: string }> }).rolling)
  const roll = await rolling
  expect(roll.start).toBe(-7)
  expect(roll.middle).toBeGreaterThan(-7)
  expect(roll.name).toContain('Flinker Waschbär')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Einladung nicht verfügbar' })).toBeFocused()
})

test('under reduced motion the dialogs appear at rest, unstamped, and leave at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockApi(page)
  await page.goto(`/playgroups/${groupId}/members`)
  await page.getByRole('button', { name: /Aktionen für Aragorn/ }).click()
  await page.getByRole('menuitem', { name: 'Aus Gruppe entfernen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Mitglied entfernen?' })
  await expect(dialog.getByRole('button', { name: 'Mitglied entfernen' })).toBeVisible()
  expect(await sheet(dialog)).toMatchObject({ count: 0, rollLeft: -7 })
  expect((await stamps(dialog)).flat()).toEqual([])
  const closing = await dialog.evaluate(async paper => {
    paper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await new Promise(requestAnimationFrame)
    return paper.isConnected ? paper.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSAnimation).length : 0
  })
  expect(closing).toBe(0)
  await expect(dialog).toHaveCount(0)
})

test('in forced colours the sheet has a system border and the seals stay visible and operable', async ({ page, browserName }, info) => {
  test.skip(browserName !== 'chromium', 'Forced colours are emulated in Chromium only.')
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' })
  await mockApi(page)
  await page.goto(`/playgroups/${groupId}/members`)
  await page.getByRole('button', { name: /Aktionen für Aragorn/ }).click()
  await page.getByRole('menuitem', { name: 'Zum Admin ernennen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Zum Admin ernennen?' })
  const seal = dialog.getByRole('button', { name: 'Ernennung bestätigen' })
  await expect(seal.locator('.wax-seal')).toBeVisible()
  const paint = await dialog.evaluate(paper => ({ roll: getComputedStyle(paper, '::after').display, border: getComputedStyle(paper).borderTopStyle }))
  expect(paint).toEqual({ roll: 'none', border: 'solid' })
  await seal.focus()
  await expect(seal).toBeFocused()
  await shot(page, info, 'dialog-forced-colors')
})
