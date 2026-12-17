import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import { fulfillNoOwnershipTransfer } from './ownershipTransfer.ts'

// #543: the parchment roll and the edge up to which the sheet is revealed move as one unit, so they cannot
// separate while the page's main thread is busy. This records what the compositor actually shows (Chromium's
// screencast) while the main thread is blocked for 250ms during the motion and checks every frame: the paper begins
// on the roll, never without it or past it, and wherever the roll stands partway across the sheet the paper fills the
// sheet from the roll to its far edge.
// The production paint layers carry colour markers, with their transforms and stacking untouched: the roll's artwork
// layer is red; the paper's paint layer is blue and its grain layer a half-transparent green over it, so the paper only
// shows its teal where both layers are present. Text and artwork on the sheet are hidden, so nothing else is coloured.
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
  [data-parchment-roll]::after, [data-parchment-unroll] > [data-roll-track] > span { background: #f00 !important; box-shadow: none !important }
  :is(${sheets})::after { background: #00f !important; border-color: #00f !important; box-shadow: none !important }
  :is(${sheets})::before { background: rgb(0 255 0 / .5) !important; box-shadow: none !important }
  :is(${sheets}) > :not([data-roll-track]) { opacity: 0 !important }`

type Scan = { roll?: [number, number]; paper?: [number, number] }
type Frame = { t: number; data: string }

/**
 * Records the screencast while `act` starts a motion, then blocks the main thread for {@link BLOCK}ms once
 * `moving` (evaluated in the page) holds, `after` ms into the motion. Returns the frames with the block's span.
 */
async function recordBlocked(page: Page, act: () => Promise<unknown>, moving: string, sheet: string, after: number, sabotage?: string, block = BLOCK) {
  const cdp = await page.context().newCDPSession(page)
  const frames: Frame[] = []
  cdp.on('Page.screencastFrame', frame => {
    frames.push({ t: frame.metadata.timestamp!, data: frame.data })
    cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {})
  })
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 })
  const blocked = page.evaluate(async ({ moving, sheet, after, block, sabotage }) => {
    // The condition is written in this test file, never taken from the page.
    const ready = new Function(`return ${moving}`) as () => boolean
    while (!ready()) await new Promise(resolve => setTimeout(resolve, 2))
    const start = Date.now() / 1000
    // The sheet stands untransformed in its layout box when the motion starts.
    const { x, y, width, height } = document.querySelector(sheet)!.getBoundingClientRect()
    await new Promise(resolve => setTimeout(resolve, after))
    if (sabotage) {
      // Negative check: a paint layer lost mid-travel. Let it reach the screen, then block as usual.
      document.head.append(Object.assign(document.createElement('style'), { textContent: sabotage }))
      for (let i = 0; i < 2; i++) await new Promise(resolve => requestAnimationFrame(resolve))
    }
    const from = Date.now() / 1000
    const end = performance.now() + block
    while (performance.now() < end) { /* busy main thread */ }
    return { start, from, to: Date.now() / 1000, box: { x, y, width, height } }
  }, { moving, sheet, after, block, sabotage })
  await act()
  const span = await blocked
  await page.waitForTimeout(900)
  await cdp.send('Page.stopScreencast')
  await cdp.detach()
  return { span, frames: frames.filter(frame => frame.t >= span.start - 0.05 && frame.t <= span.start + 0.9) }
}

/** Finds the red roll and the teal paper along one line of each frame, from `from` to `to` (CSS px). */
async function scan(page: Page, frames: Frame[], line: Line): Promise<Scan[]> {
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
        // The roll: its first unbroken red run.
        if (r > 200 && g < 80 && b < 80 && (!result.roll || result.roll[1] === css - 1)) result.roll = result.roll ? [result.roll[0], css] : [css, css]
        // The paper: blue paint under half-transparent green grain.
        if (r < 70 && g > 90 && g < 170 && b > 90 && b < 170) result.paper = result.paper ? [result.paper[0], css] : [css, css]
      }
      results.push(result)
    }
    return results
  }, { frames: frames.map(frame => frame.data), line })
}

type Line = { axis: 'x' | 'y'; at: number; from: number; to: number }
type Recording = Awaited<ReturnType<typeof recordBlocked>>

/**
 * Checks every frame (saved to the test output) and returns what went wrong, plus how many distinct roll positions the
 * compositor drew while the main thread was blocked.
 */
async function rollProblems(page: Page, info: TestInfo, name: string, recording: Recording, axis: 'x' | 'y') {
  const { frames, span } = recording
  const { x, y, width, height } = span.box
  // Across the middle of the sheet, along the direction the roll travels, with room for the roll's overhang.
  const line: Line = axis === 'y' ? { axis, at: x + width / 2, from: y - 30, to: y + height + 30 } : { axis, at: y + height / 2, from: x - 30, to: x + width + 30 }
  // Where the roll rests (on the near edge) and the sheet's far edge, which the paper reaches while it is unrolled.
  const [near, far] = axis === 'y' ? [y, y + height] : [x, x + width]
  const scans = await scan(page, frames, line)
  const problems: string[] = []
  let moving = new Set<number>()
  let checked = 0
  for (const [i, frame] of frames.entries()) {
    const { roll, paper } = scans[i]
    const blocked = frame.t > span.from && frame.t < span.to
    const at = `${name} at ${Math.round((frame.t - span.start) * 1000)}ms${blocked ? ' (blocked)' : ''}`
    await writeFile(info.outputPath(`${name}-${String(i).padStart(2, '0')}-${Math.round((frame.t - span.start) * 1000)}ms-${blocked ? 'blocked' : 'free'}.png`),
      Buffer.from(frame.data, 'base64'))
    if (blocked && roll) moving = new Set([...moving, roll[0]])
    // Paper without the roll: the roll fell behind (or vanished) while the reveal edge went on.
    if (paper && !roll) problems.push(`${at}: paper shown without the roll`)
    // The paper starts on the roll (up to its 1px rim), never ahead of it or after a gap.
    if (paper && roll && (paper[0] < roll[0] - 2 || paper[0] > roll[1] + 2)) problems.push(`${at}: paper starts at ${paper[0]}, roll at ${roll[0]}–${roll[1]}`)
    // Partway across the sheet, the paper fills it from the roll to the far edge (short of its torn edge).
    const partway = roll && roll[0] > near + 10 && roll[1] < far - 10
    if (partway) checked++
    if (partway && (!paper || paper[1] < far - 12)) problems.push(`${at}: roll partway at ${roll[0]}, paper ${paper ? `${paper[0]}–${paper[1]}` : 'missing'} (sheet ends at ${Math.round(far)})`)
  }
  return { problems, moving: moving.size, partway: checked }
}

/** No problems, and the compositor kept drawing the motion while the main thread was blocked (else the check means nothing). */
async function expectRollOnEdge(page: Page, info: TestInfo, name: string, recording: Recording, axis: 'x' | 'y') {
  const { problems, moving, partway } = await rollProblems(page, info, name, recording, axis)
  expect(problems).toEqual([])
  expect(moving, `${name}: distinct roll positions while blocked`).toBeGreaterThanOrEqual(3)
  expect(partway, `${name}: frames with the roll partway across the sheet`).toBeGreaterThanOrEqual(3)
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
  // Tall enough that the opening menu fits below its button and the page does not scroll while it is recorded.
  await page.setViewportSize({ width: 390, height: 1200 })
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

/**
 * #548: the roll's position (its top edge, in CSS px) in every frame of a recording in which it shows, and the frame's
 * time in ms from the start of the recording.
 */
async function rollPath(page: Page, recording: Recording) {
  const { frames, span } = recording
  const { x, y, height } = span.box
  const scans = await scan(page, frames, { axis: 'y', at: x + span.box.width / 2, from: y - 30, to: y + height + 30 })
  return frames.flatMap((frame, i) => scans[i].roll ? [{ t: (frame.t - span.start) * 1000, y: scans[i].roll![0] }] : []).sort((a, b) => a.t - b.t)
}

test('the dialog roll-up takes 450ms and decelerates until the roll reaches the bottom edge (#548)', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockApi(page)
  await page.goto('/playgroups')
  await page.addStyleTag({ content: testPaint })
  const create = page.getByRole('button', { name: 'Playgroup erstellen' }).first()
  await create.click()
  const dialog = page.locator('.MuiDialog-paper')
  await expect(dialog).toHaveAttribute('data-phase', 'open')
  const box = (await dialog.boundingBox())!
  // Recorded without blocking the main thread: the frames show the motion as the compositor draws it.
  const recording = await recordBlocked(page, () => page.keyboard.press('Escape'),
    `document.querySelector('.MuiDialog-paper[data-rolling-up]') !== null`, '.MuiDialog-paper', 0, undefined, 0)
  await expect(dialog).toHaveCount(0)
  const path = await rollPath(page, { ...recording, span: { ...recording.span, box } })
  // From the last frame before the roll moves (the content fades first) to the last frame that shows the roll.
  const from = path.findIndex(point => point.y > path[0].y + 3) - 1
  const moving = path.slice(Math.max(0, from))
  const described = moving.map(point => `${Math.round(point.t)}ms:${point.y}`).join(' ')
  info.annotations.push({ type: 'roll-up path', description: described })
  expect(moving.length, `frames of the roll-up: ${described}`).toBeGreaterThanOrEqual(12)
  const start = moving[0].t, end = moving.at(-1)!.t
  // The roll leaves about 450ms after it started, near the sheet's bottom edge (one frame of tolerance each way).
  expect(end - start, described).toBeGreaterThan(450 - 2 * 17 - 40)
  expect(end - start, described).toBeLessThan(450 + 2 * 17)
  expect(moving.at(-1)!.y).toBeGreaterThan(box.y + box.height - 40)
  for (let i = 1; i < moving.length; i++) {
    expect(moving[i].y, described).toBeGreaterThanOrEqual(moving[i - 1].y - 1)
  }
  // Compare the recorded last third with linear travel across all its samples. A single
  // late screenshot near the boundary should not determine the result.
  const distance = moving.at(-1)!.y - moving[0].y
  const tail = moving.filter(({ t }) => t >= start + (end - start) * 2 / 3)
  const lead = tail.map(({ t, y }) => (y - moving[0].y) / distance - (t - start) / (end - start))
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
  expect(mean(lead), described).toBeGreaterThan(0)

  // CDP can deliver two screenshots almost together after a gap. For exact speeds, seek the
  // browser's actual CSS animations on a second close at uniform 60 Hz intervals.
  await create.click()
  await expect(dialog).toHaveAttribute('data-phase', 'open')
  await page.keyboard.press('Escape')
  const positions = await dialog.evaluate(paper => {
    const roll = paper.querySelector('[data-parchment-roll]')!
    const animations = paper.getAnimations({ subtree: true }).filter(a => (a.effect as KeyframeEffect).target === paper)
    if (!animations.length) throw Error('Missing roll-up animation')
    for (const animation of animations) animation.pause()
    return Array.from({ length: 28 }, (_, frame) => {
      for (const animation of animations) animation.currentTime = Number(animation.effect!.getTiming().delay) + frame * 1000 / 60
      return roll.getBoundingClientRect().top
    })
  })
  // 450ms spans 27 intervals. The last nine should slow down all the way to rest.
  const speeds = positions.slice(1).map((y, i) => y - positions[i])
  const brisk = speeds.slice(0, 18), last = speeds.slice(18)
  expect(Math.min(...speeds)).toBeGreaterThanOrEqual(0)
  expect(mean(last)).toBeLessThan(mean(brisk) * 0.6)
  for (let i = 1; i < last.length; i++) expect(last[i]).toBeLessThan(last[i - 1])
  expect(last.at(-1)!).toBeLessThan(6)
})

// The check itself: losing either paint layer while the sheet travels must be noticed.
for (const [lost, sabotage, expected] of [
  ['roll artwork', '[data-parchment-roll]::after { visibility: hidden !important }', /without the roll/],
  ['paper paint', '.MuiDialog-paper::after { visibility: hidden !important }', /paper missing/],
  ['paper grain', '.MuiDialog-paper::before { visibility: hidden !important }', /paper missing/],
] as const) {
  test(`the check notices the dialog's ${lost} disappearing mid-travel`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 640 })
    await mockApi(page)
    await page.goto('/playgroups')
    await page.addStyleTag({ content: testPaint })
    const create = page.getByRole('button', { name: 'Playgroup erstellen' }).first()
    await create.waitFor()
    const opening = await recordBlocked(page, () => create.click(),
      `document.querySelector('.MuiDialog-paper')?.getAttribute('data-phase') === 'travel'`, '.MuiDialog-paper', 150, sabotage)
    await expect(page.locator('.MuiDialog-paper')).toHaveAttribute('data-phase', 'open')
    const { problems } = await rollProblems(page, info, `sabotaged-${lost.replace(' ', '-')}`, opening, 'y')
    expect(problems.some(problem => expected.test(problem)), problems.join('\n') || 'no problem found').toBe(true)
  })
}
