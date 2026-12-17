import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'

// #543: the parchment roll and the edge up to which the sheet is revealed move as one unit, so they cannot
// separate while the page's main thread is busy. This records what the compositor actually shows (Chromium's
// screencast) while the main thread is blocked for 250ms during the motion, and checks in every frame that the
// sheet begins under the roll: no sheet without the roll, and no sheet showing past it.
// The roll is painted plain red and the sheet plain blue, the sheet's text and artwork are hidden, so both can be
// found in the frames by colour. Only colours change; what moves, and how, stays as shipped.
test.skip(({ browserName }) => browserName !== 'chromium', 'Page.startScreencast is a Chromium DevTools Protocol method')

const id = (n: number) => `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`
const groupId = id(10)
const members = [
  { userId: id(1), username: 'Aragorn', role: 'OWNER', quickProfile: false },
  { userId: id(2), username: 'Gandalf', role: 'MEMBER', quickProfile: false },
  { userId: id(3), username: 'Flinker Waschbär', role: 'MEMBER', quickProfile: true },
]
const BLOCK = 250

async function mockApi(page: Page) {
  await page.route('**/api/**', async route => {
    if (await fulfillNoOwnershipTransfer(route)) return
    const path = new URL(route.request().url()).pathname
    if (path === '/api/me') return route.fulfill({ json: { id: id(1), username: 'Aragorn' } })
    if (path === '/api/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'synthetic' } })
    if (path === `/api/groups/${groupId}`) return route.fulfill({ json: { id: groupId, name: 'Die Gefährten', role: 'OWNER', members } })
    return route.fulfill({ json: [] })
  })
}

const sheets = '.MuiDialog-paper, .MuiMenu-paper, [data-parchment-unroll]'
const testPaint = `
  :is([data-parchment-roll], [data-roll-track] > span) { background: #f00 !important; box-shadow: none !important; filter: none !important }
  :is([data-parchment-roll], [data-roll-track] > span)::before, :is([data-parchment-roll], [data-roll-track] > span)::after { display: none !important }
  :is(${sheets}), :is(${sheets})::after { background: #00f !important; border-color: #00f !important; box-shadow: none !important }
  :is(${sheets})::before { display: none !important }
  :is(${sheets}) > :not([data-roll-track]) { opacity: 0 !important }`

type Scan = { roll?: [number, number]; sheet?: number }
type Frame = { t: number; data: string }

/**
 * Records the screencast while `act` starts a motion, then blocks the main thread for {@link BLOCK}ms once
 * `moving` (evaluated in the page) holds, `after` ms into the motion. Returns the frames with the block's span.
 */
async function recordBlocked(page: Page, act: () => Promise<unknown>, moving: string, sheet: string, after: number) {
  const cdp = await page.context().newCDPSession(page)
  const frames: Frame[] = []
  cdp.on('Page.screencastFrame', frame => {
    frames.push({ t: frame.metadata.timestamp!, data: frame.data })
    cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {})
  })
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 })
  const blocked = page.evaluate(async ({ moving, sheet, after, block }) => {
    // The condition is written in this test file, never taken from the page.
    const ready = new Function(`return ${moving}`) as () => boolean
    while (!ready()) await new Promise(resolve => setTimeout(resolve, 2))
    const start = Date.now() / 1000
    // The sheet stands untransformed in its layout box when the motion starts.
    const { x, y, width, height } = document.querySelector(sheet)!.getBoundingClientRect()
    await new Promise(resolve => setTimeout(resolve, after))
    const from = Date.now() / 1000
    const end = performance.now() + block
    while (performance.now() < end) { /* busy main thread */ }
    return { start, from, to: Date.now() / 1000, box: { x, y, width, height } }
  }, { moving, sheet, after, block: BLOCK })
  await act()
  const span = await blocked
  await page.waitForTimeout(900)
  await cdp.send('Page.stopScreencast')
  await cdp.detach()
  return { span, frames: frames.filter(frame => frame.t >= span.start - 0.05 && frame.t <= span.start + 0.9) }
}

/** Finds the red roll and where the blue sheet begins along one line of each frame, from `from` to `to` (CSS px). */
async function scan(page: Page, frames: Frame[], line: { axis: 'x' | 'y'; at: number; from: number; to: number }): Promise<Scan[]> {
  return page.evaluate(async ({ frames, line }) => {
    const results: Scan[] = []
    for (const frame of frames) {
      const image = new Image()
      image.src = `data:image/png;base64,${frame}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0)
      const scale = image.width / innerWidth
      const result: Scan = {}
      for (let css = Math.max(0, line.from); css <= line.to; css++) {
        const [x, y] = line.axis === 'y' ? [line.at, css] : [css, line.at]
        const [r, g, b] = context.getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data
        if (r > 200 && g < 80 && b < 80) result.roll = result.roll ? [result.roll[0], css] : [css, css]
        if (b > 200 && r < 80 && g < 80 && result.sheet === undefined) result.sheet = css
      }
      results.push(result)
    }
    return results
  }, { frames: frames.map(frame => frame.data), line })
}

/** Every frame that shows sheet shows the roll on its reveal edge; the roll kept moving while the page was blocked. */
async function expectRollOnEdge(page: Page, info: TestInfo, name: string, recording: Awaited<ReturnType<typeof recordBlocked>>, axis: 'x' | 'y') {
  const { frames, span } = recording
  const { x, y, width, height } = span.box
  // Across the middle of the sheet, along the direction the roll travels, with room for the roll's overhang.
  const line = axis === 'y' ? { axis, at: x + width / 2, from: y - 30, to: y + height + 30 } : { axis, at: y + height / 2, from: x - 30, to: x + width + 30 }
  const scans = await scan(page, frames, line)
  const blocked = frames.map((frame, i) => ({ ...scans[i], blocked: frame.t > span.from && frame.t < span.to, t: frame.t }))
  for (const [i, frame] of frames.entries()) {
    const phase = blocked[i].blocked ? 'blocked' : 'free'
    await writeFile(info.outputPath(`${name}-${String(i).padStart(2, '0')}-${Math.round((frame.t - span.start) * 1000)}ms-${phase}.png`),
      Buffer.from(frame.data, 'base64'))
  }
  for (const frame of blocked) {
    if (frame.sheet === undefined) continue
    const at = `${name} at ${Math.round((frame.t - span.start) * 1000)}ms${frame.blocked ? ' (blocked)' : ''}`
    // Sheet without the roll: the roll fell behind (or vanished) while the reveal edge went on.
    expect(frame.roll, `${at}: roll shown`).toBeDefined()
    // The sheet starts on the roll (up to its 1px rim), never ahead of it or after a gap.
    expect(frame.sheet, `${at}: sheet not ahead of the roll`).toBeGreaterThanOrEqual(frame.roll![0] - 2)
    expect(frame.sheet, `${at}: sheet not behind the roll`).toBeLessThanOrEqual(frame.roll![1] + 2)
  }
  // The check means something only if the compositor kept drawing the motion while the main thread was blocked.
  const moving = new Set(blocked.filter(frame => frame.blocked && frame.roll).map(frame => frame.roll![0]))
  expect(moving.size, `${name}: distinct roll positions while blocked`).toBeGreaterThanOrEqual(3)
}

test('the dialog roll stays on the reveal edge while the main thread is blocked, unrolling and rolling up', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 640 })
  await mockApi(page)
  await page.goto('/playgroups')
  await page.addStyleTag({ content: testPaint })
  const create = page.getByRole('button', { name: 'Playgroup erstellen' }).first()
  await create.waitFor()

  const opening = await recordBlocked(page, () => create.click(),
    `document.querySelector('.MuiDialog-paper')?.getAttribute('data-phase') === 'travel'`, '.MuiDialog-paper', 150)
  const dialog = page.locator('.MuiDialog-paper')
  await expect(dialog).toHaveAttribute('data-phase', 'open')
  await expectRollOnEdge(page, info, 'dialog-unroll', opening, 'y')

  const closing = await recordBlocked(page, () => page.keyboard.press('Escape'),
    `document.querySelector('.MuiDialog-paper[data-rolling-up]') !== null`, '.MuiDialog-paper', 60)
  await expect(dialog).toHaveCount(0)
  // Rolling up starts from rest, where the sheet is lifted by its full height.
  await expectRollOnEdge(page, info, 'dialog-roll-up', { ...closing, span: { ...closing.span, box: opening.span.box } }, 'y')
})

test('the menu roll stays on the reveal edge while the main thread is blocked', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page)
  await page.goto(`/playgroups/${groupId}/members`)
  await page.addStyleTag({ content: testPaint })
  const trigger = page.getByRole('button', { name: 'Aktionen für Flinker Waschbär' })
  await trigger.waitFor()

  const recording = await recordBlocked(page, () => trigger.click(),
    `document.querySelector('.MuiMenu-paper')?.getAnimations({ subtree: true }).length > 0`, '.MuiMenu-paper', 60)
  await expect.poll(() => page.locator('.MuiMenu-paper').evaluate(paper => paper.getAnimations({ subtree: true }).length)).toBe(0)
  await expectRollOnEdge(page, info, 'menu-unroll', recording, 'y')
})

test('the player card roll stays on the reveal edge while the main thread is blocked', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page)
  await page.goto(`/playgroups/${groupId}/games`)
  await page.addStyleTag({ content: testPaint })
  const record = page.getByRole('link', { name: 'Spiel erfassen' }).first()
  await record.waitFor()

  // The style tag survives the client-side navigation into the editor.
  const recording = await recordBlocked(page, () => record.click(),
    `document.querySelector('[data-parchment-unroll]')?.getAnimations().length > 0`, '[data-parchment-unroll]', 80)
  await expect(page.locator('[data-parchment-unroll]')).toHaveCount(0)
  await expectRollOnEdge(page, info, 'card-unroll', recording, 'x')
})
