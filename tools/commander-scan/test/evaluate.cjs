// Runs the evaluation page on the synthetic matrix and on a small private-style folder. Started by "node run.mjs browser-test".
const { chromium } = require('./playwright.cjs')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const path = require('node:path')
const base = process.env.BASE_URL || 'http://127.0.0.1:8765'

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
  const folder = mkdtempSync(path.join(tmpdir(), 'commander-scan-'))
  const input = path.join(folder, 'input')
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const finished = () => page.waitForFunction(() => /ausgewertet\.$|abgebrochen/.test(document.querySelector('#status').textContent), null, { timeout: 240000 })
    await page.goto(base + '/evaluate.html')

    await page.click('#synthetic')
    await finished()
    const report = await page.textContent('#markdown')
    console.log(await page.locator('#cases tr').evaluateAll(rows => rows.map(r => [...r.children].map(c => c.textContent).join(' | ')).join('\n')))
    console.log(report)
    assert.match(report, /No phone photos were evaluated/)
    assert.doesNotMatch(report, /Karn|Tymna|Ada/)
    assert.match(report, /- OCR: tesseract \d/)
    // Only the path from photo to suggestions is timed, not the comparison with simple crops.
    assert.match(report, /Seconds per photo on this computer, median \/ maximum \| [\d.]+ \/ [\d.]+ \| not measured \|/)
    const save = async (id, name) => {
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#' + id)])
      assert.equal(download.suggestedFilename(), name)
      await download.saveAs(path.join(process.env.REPORT_DIR || folder, name))
    }
    await save('report', 'report.md')
    await save('details', 'private-results.json')
    const details = JSON.parse(readFileSync(path.join(process.env.REPORT_DIR || folder, 'private-results.json'), 'utf8'))
    const outcome = id => details.detected.find(r => r.id === id)
    for (const id of ['six-players', 'three-singles-one-stack', 'twelve-cards-mixed']) assert.equal(outcome(id).correct, outcome(id).specific, id)
    assert.equal(outcome('three-singles-one-stack').cardCount, true)
    // Known defect: a card without a visible upper edge is dropped and later seats move up.
    assert.equal(outcome('covered-card').cardCount, false)

    // A photo file with expected results takes the same path as private phone photos.
    const example = JSON.parse(readFileSync(path.join(__dirname, '../web/synthetic-cases.json'), 'utf8'))
    const { render, ...source } = example.cases.find(c => c.id === 'two-players')
    const jpeg = await page.evaluate(seats => Render.row(seats, {}, Pipeline.canvas).toDataURL('image/jpeg', .9).split(',')[1], source.seats)
    mkdirSync(path.join(input, 'photos'), { recursive: true })
    writeFileSync(path.join(input, 'photos', 'one.jpg'), Buffer.from(jpeg, 'base64'))
    const write = cases => writeFileSync(path.join(input, 'cases.json'), JSON.stringify({ ...example, cases }))
    write([{ ...source, kind: 'phone', image: 'photos/one.jpg', device: "Ada's iPhone", conditions: ['private-tag'] }])
    await page.setInputFiles('#folder', input)
    await finished()
    assert.doesNotMatch(await page.textContent('#markdown'), /Ada|private-tag/)
    assert.match(await page.textContent('#markdown'), /false confident suggestions \*\*met\*\*.*correct seats \*\*met\*\*/)

    write([{ ...source, kind: 'phone', image: 'photos/missing.jpg' }])
    await page.setInputFiles('#folder', input)
    await page.waitForFunction(() => document.querySelector('#problems').textContent.includes('photos/missing.jpg is not in the folder'))
    assert.equal(await page.isVisible('#output'), false)
    assert.deepEqual(errors, [])
    console.log('Evaluation checks passed')
  } finally {
    await browser.close()
    rmSync(folder, { recursive: true, force: true })
  }
}
main().catch(e => { console.error(e); process.exitCode = 1 })
