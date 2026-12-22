const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const Score = require('../web/score.js')

const decks = [
  { player: 'Ada', deck: 'Golem', commanders: ['Karn, Silver Golem'], german: ['Karn, der Silbergolem'] },
  { player: 'Bruno', deck: 'Goblins', commanders: ['Krenko, Mob Boss'], german: ['Krenko der Boss'] },
  { player: 'Dara', deck: 'Duo', commanders: ['Tymna the Weaver', 'Thrasios, Triton Hero'] }
]
const single = (title, deck) => ({ grouping: 'single', titles: [title], deck })
const karn = single('Karn, Silver Golem', 'Ada | Golem'), krenko = single('Krenko der Boss', 'Bruno | Goblins')
const duo = { grouping: 'stacked', titles: ['Tymna the Weaver', 'Thrasios, Triton Hero'], deck: 'Dara | Duo' }
const photo = (seats, extra) => ({ id: 'a', kind: 'phone', conditions: ['x'], roster: 'r', image: 'a.jpg', seats, ...extra })
const answer = (...lines) => Score.parse(lines.map(l => l + '\n').join(''), decks)
const score = (seats, seen, cards = seen.flatMap(s => s.texts).length, failure = null) =>
  Score.scoreCase(photo(seats), decks, { failure, cards, seats: seen, seconds: 1 })

test('similarity follows the Java matcher', () => {
  assert.equal(Score.similarity('KÖNIGIN  Marchesa', 'Königin Marchesa'), 1)
  assert.equal(Score.similarity('Breya, Ätheriumgestalterin', 'Breya, Ätheriumformerin').toFixed(3), '0.708')
  assert.equal(Score.similarity('', 'Karn'), 0)
})
test('a completely right photo', () => {
  const r = score([karn, duo, krenko], answer('SUGGESTED\tKarn, Silver Golem\t0', 'PAIR_SUGGESTED\tTymna the Weaver\tThrasios, Triton Hero\t2', 'INFERRED\tKrenko der Boss\t1'))
  assert.deepEqual([r.cardCount, r.grouping, r.order, r.correct, r.specific, r.falseConfident, r.unresolved], [true, true, true, 3, 3, 0, 0])
  assert.equal(r.readings.length, 4)
})
test('a wrong deck counts as false confident, a review does not', () => {
  const r = score([karn, krenko], answer('SUGGESTED\tKarn\t1', 'REVIEW\tKrenko der Boss\t1'))
  assert.deepEqual([r.correct, r.falseConfident, r.shifted, r.unresolved, r.deckChoices], [0, 1, 1, 1, 2])
})
test('a confident suggestion on a seat that must stay open is false', () => {
  const r = score([karn, single('Unknown', null)], answer('SUGGESTED\tKarn, Silver Golem\t0', 'SUGGESTED\tKrenko\t1'))
  assert.deepEqual([r.open, r.openKept, r.falseConfident, r.shifted], [1, 0, 1, 0])
})
test('a missed card shifts all later seats', () => {
  const r = score([single(null, null), karn, krenko], answer('SUGGESTED\tKarn, Silver Golem\t0', 'SUGGESTED\tKrenko der Boss\t1'))
  assert.deepEqual([r.cardCount, r.order, r.correct, r.falseConfident, r.shifted, r.unresolved], [false, null, 0, 2, 2, 1])
})
test('an extra confident seat is false', () => {
  const r = score([karn, krenko], answer('SUGGESTED\tKarn, Silver Golem\t0', 'SUGGESTED\tKrenko der Boss\t1', 'SUGGESTED\tTymna\t2'))
  assert.deepEqual([r.extraSeats, r.falseConfident, r.correct], [1, 1, 2])
})
test('swapped cards are a wrong order, unreadable ones leave it open', () => {
  assert.equal(score([karn, krenko], answer('REVIEW\tKrenko der Boss\t1', 'REVIEW\tKarn, Silver Golem\t0')).order, false)
  assert.equal(score([karn, krenko], answer('UNKNOWN\t', 'REVIEW\tKrenko der Boss\t1')).order, null)
})
test('without readable titles the order stays open', () => {
  const blank = single(null, null)
  assert.equal(score([blank, blank], answer('UNKNOWN\t', 'UNKNOWN\t')).order, null)
  assert.equal(score([karn, blank], answer('SUGGESTED\tKarn, Silver Golem\t0', 'UNKNOWN\t')).order, null)
  assert.equal(score([karn, krenko, blank], answer('REVIEW\tKrenko der Boss\t1', 'REVIEW\tKarn, Silver Golem\t0', 'UNKNOWN\t')).order, false)
})
test('the median averages the two middle values', () => {
  const timed = seconds => ({ ...score([karn, krenko], []), seconds })
  assert.equal(Score.summarize([9, 1].map(timed)).medianSeconds, 5)
  assert.equal(Score.summarize([9, 1, 2].map(timed)).medianSeconds, 2)
  assert.equal(Score.summarize([9, 1, 2, 4].map(timed)).medianSeconds, 3)
  assert.equal(Score.summarize([timed(undefined)]).medianSeconds, null)
})
test('a failed detection leaves every seat unresolved', () => {
  const r = score([karn, duo], [], null, 'DETECTION')
  assert.deepEqual([r.cardCount, r.grouping, r.order, r.unresolved, r.falseConfident, r.deckChoices], [false, false, null, 2, 0, 2])
})
test('only phone photos decide the limits', () => {
  const good = score([karn, krenko], answer('SUGGESTED\tKarn, Silver Golem\t0', 'SUGGESTED\tKrenko der Boss\t1'))
  assert.deepEqual(Score.verdict([good]), { falseConfident: true, correct: true })
  assert.equal(Score.verdict([{ ...good, kind: 'synthetic' }]), null)
  const bad = score([karn, krenko], answer('SUGGESTED\tKarn\t1', 'UNKNOWN\t'))
  assert.deepEqual(Score.verdict([good, bad]), { falseConfident: false, correct: false })
})
test('the report contains no names, titles or ids', () => {
  const r = { ...score([karn, krenko], answer('SUGGESTED\tKarn, Silver Golem\t0', 'UNKNOWN\tKrenk')), id: 'private-id' }
  const text = Score.markdown([r], [r], { Date: 'today' })
  assert.doesNotMatch(text, /Ada|Bruno|Golem|Krenk|private-id/)
  assert.match(text, /1 of 2 \(50\.0%\)/)
})
test('free-form device names and tags stay out of the report', () => {
  const base = score([karn, krenko], [])
  const report = (device, ...conditions) => Score.markdown([{ ...base, device, conditions }], [{ ...base, device, conditions }], {})
  const text = report("Ada's iPhone", 'glare', 'friday-at-dara')
  assert.doesNotMatch(text, /Ada|friday|dara/i)
  assert.match(text, /Capture devices: other/)
  assert.match(text, /\| glare \|/)
  assert.match(text, /1 other condition tag/)
  assert.match(report('iPhone 15 Pro, iOS 26.1', 'glare'), /Capture devices: iPhone 15 Pro, iOS 26\.1\n/)
  for (const device of ['iPhone 15 of Ada', 'iPhone 15, iOS 26\nAda', 'Ada iPhone 15']) assert.match(report(device), /Capture devices: other\n/)
  assert.match(report(null), /Capture devices: not recorded/)
})
test('validation names every problem', () => {
  const bad = { version: 1, rosters: { r: [decks[0], decks[0]] }, cases: [photo([karn, { ...duo, titles: ['Tymna'] }, { grouping: 'single', titles: ['X'] }], { kind: 'other' })] }
  const text = Score.validate(bad).join('\n')
  for (const part of ['listed twice', 'kind must be', 'needs 2 printed', 'deck is missing', 'not in the roster']) assert.match(text, new RegExp(part))
  assert.deepEqual(Score.validate({ version: 1, rosters: { r: decks }, cases: [photo([karn, krenko])] }), [])
})
test('the synthetic matrix is valid and covers the agreed range', () => {
  const data = JSON.parse(readFileSync(path.join(__dirname, '../web/synthetic-cases.json'), 'utf8'))
  assert.deepEqual(Score.validate(data), [])
  const seats = new Set(data.cases.map(c => c.seats.length)), cards = data.cases.map(c => c.seats.flatMap(s => s.titles).length)
  assert.deepEqual([...seats].sort(), [2, 3, 4, 5, 6])
  assert.equal(Math.max(...cards), 12)
  const conditions = new Set(data.cases.flatMap(c => c.conditions))
  assert.deepEqual([...conditions].filter(c => !Score.CONDITIONS.includes(c)), [])
  for (const c of ['german', 'english', 'shadow', 'glare', 'uneven spacing', 'skew', 'missing name', 'background shapes', 'small image', 'adjacent partners', 'stacked partners', 'multiple pairs', 'ambiguous owner']) assert.ok(conditions.has(c), c)
})
