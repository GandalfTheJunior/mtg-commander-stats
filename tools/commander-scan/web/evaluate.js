'use strict'
const $ = id => document.getElementById(id)
const FAILURES = { DETECTION: 'Keine klare Kartenreihe', FRAMES: 'Rahmen unplausibel', GROUPING: 'Partner mehrdeutig', OCR: 'OCR-Fehler' }

let tesseract = null
async function recognize(strips, stacks, rows) {
  const response = await fetch('/scan', { method: 'POST', headers: { 'X-Local-Scan': '1', 'X-Partners': 'auto', 'X-Stacks': String(stacks) },
    body: Pipeline.request(strips, rows) })
  const text = await response.text()
  if (response.status === 422) return { failure: 'GROUPING' }
  if (!response.ok) return { failure: 'OCR' }
  tesseract = response.headers.get('X-Tesseract')
  return { failure: null, text, ocrMillis: Number(response.headers.get('X-Ocr-Millis')) }
}
// The scan runs without manual help, exactly as the first suggestion a user would see.
async function scan(open, decks) {
  const start = performance.now()
  const photo = await open()
  const gray = Pipeline.gray(photo)
  const { frames, reason } = Pipeline.detect(gray, photo.width, photo.height)
  const seconds = () => (performance.now() - start) / 1000
  if (reason) {
    const none = { failure: 'DETECTION', cards: null, seats: [] }
    return { detected: { ...none, seconds: seconds() }, simple: none }
  }
  const finish = async (list) => {
    if (!Pipeline.plausible(list)) return { failure: 'FRAMES', cards: list.length, seats: [] }
    const strips = list.map(f => Cards.strip(gray, photo.width, f))
    const answer = await recognize(strips, Pipeline.stackMask(list), Score.rosterRows(decks))
    return { failure: answer.failure, cards: list.length, seats: answer.text ? Score.parse(answer.text, decks) : [], ocrMillis: answer.ocrMillis }
  }
  const detected = await finish(frames)
  detected.seconds = seconds()
  // Simple crops reuse the loaded photo and detected cards, so a time for them would not be comparable.
  const simple = await finish(frames.map(Pipeline.simpleCrop))
  return { detected, simple }
}

let running = false
async function evaluate(data, source) {
  if (running) return
  running = true
  $('output').hidden = true
  $('problems').replaceChildren()
  try {
    const problems = Score.validate(data)
    for (const c of data?.cases ?? []) if (c.image && !source(c.image)) problems.push(`Case ${c.id}: ${c.image} is not in the folder.`)
    if (problems.length) {
      $('status').textContent = 'Die Fallliste ist unvollständig. Es wurde nichts ausgewertet.'
      $('problems').replaceChildren(...problems.map(text => Object.assign(document.createElement('li'), { textContent: text })))
      return
    }
    const detected = [], simple = [], runs = []
    for (const [i, c] of data.cases.entries()) {
      $('status').textContent = `Foto ${i + 1} von ${data.cases.length} …`
      const decks = data.rosters[c.roster]
      let run
      try {
        run = await scan(async () => c.image ? Pipeline.load(source(c.image)) : Render.row(c.seats, c.render, Pipeline.canvas), decks)
      } catch (e) {
        throw new Error(`Case ${c.id}: ${e.message}`)
      }
      detected.push(Score.scoreCase(c, decks, run.detected))
      simple.push(Score.scoreCase(c, decks, run.simple))
      runs.push({ id: c.id, ...run })
    }
    if (detected.some(r => r.failure === 'OCR')) throw new Error('OCR failed for at least one case. Check the test server.')
    show(data, detected, simple, runs)
    $('status').textContent = `${detected.length} Fotos ausgewertet.`
  } catch (e) {
    $('status').textContent = 'Auswertung abgebrochen. ' + e.message
  } finally {
    running = false
  }
}
function show(data, detected, simple, runs) {
  const cell = (tag, value) => Object.assign(document.createElement(tag), { textContent: value })
  const line = (tag, values) => {
    const tr = document.createElement('tr')
    tr.append(...values.map(v => cell(tag, v)))
    return tr
  }
  $('cases').replaceChildren(line('th', ['Fall', 'Karten', 'Gruppen', 'Plätze richtig', 'Sicher falsch', 'Offen', 'Hinweis']),
    ...detected.map(r => line('td', [r.id, r.cardCount ? '✓' : '✗', r.grouping ? '✓' : '✗', `${r.correct} / ${r.specific}`, r.falseConfident, r.unresolved, FAILURES[r.failure] ?? ''])))
  const markdown = Score.markdown(detected, simple, { Date: new Date().toISOString().slice(0, 10), 'Evaluation browser': navigator.userAgent,
    OCR: tesseract ?? 'not used', ...(data.cases.some(c => c.render) ? { 'Font of drawn cards': Render.font(Pipeline.canvas) } : {}) })
  $('markdown').textContent = markdown
  link('report', markdown, 'text/markdown')
  link('details', JSON.stringify({ detected, simple, runs }, null, 2), 'application/json')
  $('output').hidden = false
}
function link(id, text, type) {
  if ($(id).href) URL.revokeObjectURL($(id).href)
  $(id).href = URL.createObjectURL(new Blob([text], { type }))
}
$('synthetic').onclick = async () => evaluate(await (await fetch('/synthetic-cases.json')).json(), () => null)
$('folder').onchange = async e => {
  // Paths start with the name of the chosen folder. cases.json uses paths relative to that folder.
  const files = new Map([...e.target.files].map(f => [f.webkitRelativePath.split('/').slice(1).join('/'), f]))
  e.target.value = ''
  if (!files.has('cases.json')) { $('status').textContent = 'Im Ordner fehlt cases.json.'; return }
  let data
  try { data = JSON.parse(await files.get('cases.json').text()) }
  catch (error) { $('status').textContent = 'cases.json ist kein gültiges JSON. ' + error.message; return }
  await evaluate(data, name => files.get(name))
}
