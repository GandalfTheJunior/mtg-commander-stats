'use strict'
// Pure scoring of scan results against expected results. No DOM, no network.
const Score = (() => {
  const { median } = typeof module === 'undefined' ? Pipeline : require('./pipeline.js')
  const KINDS = ['phone', 'synthetic', 'screenshot']
  const GROUPINGS = ['single', 'adjacent', 'stacked']
  // Only these values reach the public report. Everything else is free text and may identify someone.
  const CONDITIONS = ['2 seats', '3 seats', '4 seats', '5 seats', '6 seats', '12 cards', 'english', 'german', 'mixed languages',
    'uneven spacing', 'skew', 'shadow', 'low light', 'glare', 'background shapes', 'small image', 'portrait', 'missing name',
    'covered card edge', 'unknown card', 'ambiguous owner', 'adjacent partners', 'stacked partners', 'multiple pairs',
    'small offset', 'large offset']
  const DEVICE = /^(iPhone (SE|X|XR|XS|\d{1,2}e?)( (mini|Plus|Pro|Pro Max|Max))?|iPhone Air|iPad|Android phone)(, iOS \d{1,2}(\.\d{1,2}){0,2}|, Android \d{1,2})?$/
  // Agreed in issue 583 before measuring. Only the PO changes these.
  const LIMITS = { falseConfident: .01, correct: .80, seconds: 10 }

  // Same rules as CommanderScan.normalize and CommanderScan.similarity.
  function normalize(text) {
    return text.toLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/[^a-z0-9]/g, '')
  }
  function similarity(first, second) {
    const a = normalize(first), b = normalize(second)
    if (!a || !b) return 0
    let row = Array.from({ length: b.length + 1 }, (_, j) => j)
    for (let i = 1; i <= a.length; i++) {
      const next = [i]
      for (let j = 1; j <= b.length; j++) {
        next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)))
      }
      row = next
    }
    return 1 - row[b.length] / Math.max(a.length, b.length)
  }

  const deckKey = deck => deck.player + ' | ' + deck.deck
  function rosterRows(decks) {
    return decks.map(d => [d.player, d.deck, d.commanders.join(' + '), ...(d.german ? [d.german.join(' + ')] : [])].join(' | '))
  }

  // Returns readable problems instead of evaluating a wrong expectation.
  function validate(data) {
    const problems = []
    const names = list => Array.isArray(list) && [1, 2].includes(list.length) &&
      list.every(n => typeof n === 'string' && normalize(n) && !/[|+\n]/.test(n))
    if (data?.version !== 1 || !Array.isArray(data.cases) || !data.cases.length || !data.rosters) {
      return ['Expected version 1 with "rosters" and at least one case.']
    }
    for (const [id, decks] of Object.entries(data.rosters)) {
      if (!Array.isArray(decks) || !decks.length) { problems.push(`Roster ${id} is empty.`); continue }
      const seen = new Set()
      for (const d of decks) {
        const key = deckKey(d)
        if (![d.player, d.deck].every(s => typeof s === 'string' && s.trim() && !/[|\n]/.test(s))) problems.push(`Roster ${id}: invalid player or deck name.`)
        if (seen.has(key)) problems.push(`Roster ${id}: "${key}" is listed twice.`)
        seen.add(key)
        if (!names(d.commanders)) problems.push(`Roster ${id}: "${key}" needs one or two Commander names.`)
        if (d.german && (!names(d.german) || d.german.length !== d.commanders?.length)) problems.push(`Roster ${id}: "${key}" needs one German name per Commander.`)
      }
    }
    const ids = new Set()
    for (const c of data.cases) {
      const at = `Case ${c.id}`
      if (!c.id || ids.has(c.id)) problems.push(`${at}: missing or repeated id.`)
      ids.add(c.id)
      if (!KINDS.includes(c.kind)) problems.push(`${at}: kind must be ${KINDS.join(', ')}.`)
      if (c.kind === 'synthetic' ? !c.render && !c.image : !c.image) problems.push(`${at}: image is missing.`)
      if (c.kind !== 'synthetic' && c.render) problems.push(`${at}: only synthetic cases can be rendered.`)
      if (!Array.isArray(c.conditions)) problems.push(`${at}: conditions must be a list.`)
      const decks = Array.isArray(data.rosters[c.roster]) ? data.rosters[c.roster] : null
      if (!decks) problems.push(`${at}: unknown roster "${c.roster}".`)
      if (!Array.isArray(c.seats) || c.seats.length < 2 || c.seats.length > 6) { problems.push(`${at}: needs 2 to 6 seats.`); continue }
      for (const [i, seat] of c.seats.entries()) {
        const size = seat.grouping === 'single' ? 1 : 2
        if (!GROUPINGS.includes(seat.grouping)) problems.push(`${at}, seat ${i + 1}: grouping must be ${GROUPINGS.join(', ')}.`)
        if (!Array.isArray(seat.titles) || seat.titles.length !== size || seat.titles.some(t => t !== null && (typeof t !== 'string' || !normalize(t)))) {
          problems.push(`${at}, seat ${i + 1}: needs ${size} printed title(s), or null for an unreadable one.`)
        }
        if (seat.deck === undefined) problems.push(`${at}, seat ${i + 1}: deck is missing. Use null if the seat must stay open.`)
        else if (seat.deck !== null && decks && !decks.some(d => deckKey(d) === seat.deck)) problems.push(`${at}, seat ${i + 1}: "${seat.deck}" is not in the roster.`)
      }
    }
    return problems
  }

  // Parses the tab-separated answer of the local harness.
  function parse(text, decks) {
    return text.split('\n').slice(0, -1).map(line => {
      const [raw, ...fields] = line.split('\t')
      const paired = raw.startsWith('PAIR_')
      return { state: paired ? raw.slice(5) : raw, texts: fields.slice(0, paired ? 2 : 1),
        choices: fields.slice(paired ? 2 : 1).map(i => deckKey(decks[i])) }
    })
  }

  // run: {failure, cards, seats, seconds}. failure is null or DETECTION, FRAMES, GROUPING, OCR.
  function scoreCase(c, decks, run) {
    const titles = c.seats.flatMap(s => s.titles), seats = run.seats ?? []
    const confident = s => s && ['SUGGESTED', 'INFERRED'].includes(s.state)
    const cardCount = run.cards === titles.length
    const grouping = cardCount && !run.failure && seats.length === c.seats.length &&
      seats.every((s, i) => s.texts.length === c.seats[i].titles.length)
    const expectedDecks = c.seats.map(s => s.deck).filter(Boolean)
    const result = { id: c.id, kind: c.kind, conditions: c.conditions, device: c.device ?? null, failure: run.failure, seconds: run.seconds, cardCount, grouping,
      order: null, seats: c.seats.length, extraSeats: Math.max(0, seats.length - c.seats.length),
      specific: 0, correct: 0, open: 0, openKept: 0, falseConfident: 0, shifted: 0, unresolved: 0, deckChoices: 0, readings: [] }
    for (let i = 0; i < Math.max(c.seats.length, seats.length); i++) {
      const expected = c.seats[i], actual = seats[i]
      const right = confident(actual) && expected?.deck != null && actual.choices[0] === expected.deck &&
        actual.texts.length === expected.titles.length
      if (expected) {
        if (expected.deck === null) { result.open++; if (!confident(actual)) result.openKept++ }
        else { result.specific++; if (right) result.correct++; else result.deckChoices++ }
        if (!confident(actual)) result.unresolved++
      }
      if (confident(actual) && actual.choices[0] !== expected?.deck) {
        result.falseConfident++
        if (expectedDecks.includes(actual.choices[0])) result.shifted++
      }
    }
    // Compare readings only when every card has a counterpart.
    const texts = seats.flatMap(s => s.texts)
    if (cardCount && texts.length === titles.length) {
      const all = decks.flatMap(d => d.commanders.map((name, i) => [name, ...(d.german ? [d.german[i]] : [])]))
      let known = titles.every(t => t !== null), ordered = true
      titles.forEach((title, i) => {
        if (title === null) return
        const own = similarity(texts[i], title)
        const closest = Math.max(...titles.filter(t => t !== null).map(t => similarity(texts[i], t)))
        if (closest < .72) known = false
        else if (own < closest) ordered = false
        const same = names => names.some(n => normalize(n) === normalize(title))
        const others = all.filter(names => !same(names)).flat().map(n => similarity(texts[i], n))
        result.readings.push({ own, other: Math.max(0, ...others) })
      })
      result.order = ordered ? (known ? true : null) : false
    }
    return result
  }

  function summarize(results) {
    const sum = pick => results.reduce((n, r) => n + Number(pick(r)), 0)
    const readings = results.flatMap(r => r.readings)
    const times = results.map(r => r.seconds).filter(s => s != null)
    const count = (test) => readings.filter(test).length
    return {
      photos: results.length, notDetected: sum(r => r.failure === 'DETECTION'), rejected: sum(r => r.failure === 'GROUPING'),
      otherFailures: sum(r => r.failure && !['DETECTION', 'GROUPING'].includes(r.failure)),
      cardCount: sum(r => r.cardCount), grouping: sum(r => r.grouping),
      order: sum(r => r.order === true), orderKnown: sum(r => r.order !== null),
      seats: sum(r => r.seats), extraSeats: sum(r => r.extraSeats),
      specific: sum(r => r.specific), correct: sum(r => r.correct), open: sum(r => r.open), openKept: sum(r => r.openKept),
      falseConfident: sum(r => r.falseConfident), shifted: sum(r => r.shifted),
      unresolved: sum(r => r.unresolved), deckChoices: sum(r => r.deckChoices),
      framePhotos: sum(r => !r.cardCount || !r.grouping),
      readings: readings.length, ownStrong: count(r => r.own >= .9), ownCandidate: count(r => r.own >= .72 && r.own < .9),
      ownLost: count(r => r.own < .72), otherCandidate: count(r => r.other >= .72), otherClose: count(r => r.other >= .72 && r.own - r.other < .12),
      medianSeconds: median(times), maxSeconds: times.length ? Math.max(...times) : null
    }
  }
  // Only unmarked phone photos count. Latency is judged separately, on the phone and the reference target.
  function verdict(results) {
    const s = summarize(results.filter(r => r.kind === 'phone'))
    if (!s.photos) return null
    return { falseConfident: s.falseConfident <= LIMITS.falseConfident * s.seats, correct: s.specific > 0 && s.correct >= LIMITS.correct * s.specific }
  }

  const share = (n, of) => of ? `${n} of ${of} (${(100 * n / of).toFixed(1)}%)` : 'none'
  function table(columns) {
    const rows = [
      ['Photos', s => s.photos], ['Correct card count', s => share(s.cardCount, s.photos)],
      ['Correct grouping', s => share(s.grouping, s.photos)], ['Correct order, where readings allow a statement', s => share(s.order, s.orderKnown)],
      ['No clear card row found', s => share(s.notDetected, s.photos)], ['Whole scan rejected for ambiguous pairs', s => share(s.rejected, s.photos)],
      ['Other failures', s => s.otherFailures], ['Seats', s => s.seats], ['Extra seats reported', s => s.extraSeats],
      ['**False confident suggestions**', s => share(s.falseConfident, s.seats)], ['of these, right deck at a wrong seat', s => s.shifted],
      ['**Correct without manual correction**', s => share(s.correct, s.specific)], ['Seats meant to stay open and left open', s => share(s.openKept, s.open)],
      ['Unresolved seats', s => share(s.unresolved, s.seats)], ['Photos needing a frame or pairing correction', s => share(s.framePhotos, s.photos)],
      ['Seats needing a deck choice', s => share(s.deckChoices, s.specific)],
      ['Titles read with similarity of at least 0.90', s => share(s.ownStrong, s.readings)], ['Titles read with 0.72 to 0.90', s => share(s.ownCandidate, s.readings)],
      ['Titles read below 0.72', s => share(s.ownLost, s.readings)], ['Another roster name reaches 0.72', s => share(s.otherCandidate, s.readings)],
      ['Another roster name within 0.12 of the right one', s => share(s.otherClose, s.readings)],
      ['Seconds per photo on this computer, median / maximum', s => s.medianSeconds === null ? 'not measured' : `${s.medianSeconds.toFixed(1)} / ${s.maxSeconds.toFixed(1)}`]
    ]
    const names = Object.keys(columns)
    return [['Measure', ...names], names.concat('').map(() => '---'), ...rows.map(([label, pick]) => [label, ...names.map(n => pick(columns[n]))])]
      .map(row => `| ${row.join(' | ')} |`).join('\n')
  }
  function publicDevices(results) {
    const devices = [...new Set(results.map(r => r.device))]
    const known = devices.filter(d => typeof d === 'string' && DEVICE.test(d)).sort()
    if (devices.some(d => d !== null && !known.includes(d))) known.push('other')
    if (devices.includes(null)) known.push('not recorded')
    return known.join('; ')
  }
  // Aggregates only. Leaves out case ids, players, decks, titles, OCR text and free-form labels, so it can be published.
  function markdown(detected, simple, environment) {
    const columns = {}
    for (const kind of KINDS) {
      const pick = list => list.filter(r => r.kind === kind)
      if (!pick(detected).length) continue
      columns[`${kind}, detected strips`] = summarize(pick(detected))
      columns[`${kind}, simple crops`] = summarize(pick(simple))
    }
    const v = verdict(detected), word = ok => ok ? 'met' : 'missed'
    const lines = ['# Commander Scan evaluation', '', ...Object.entries(environment).map(([k, value]) => `- ${k}: ${value}`),
      `- Capture devices: ${publicDevices(detected)}`, '',
      '## Limits', '', v ? `Phone photos: false confident suggestions **${word(v.falseConfident)}** (at most 1%), correct seats **${word(v.correct)}** (at least 80%). Latency is judged separately.`
        : 'No phone photos were evaluated. There is no go/no-go result.', '', '## Results', '', table(columns)]
    for (const kind of KINDS) {
      const list = detected.filter(r => r.kind === kind)
      const used = new Set(list.flatMap(r => r.conditions))
      const conditions = CONDITIONS.filter(c => used.has(c))
      const other = [...used].filter(c => !CONDITIONS.includes(c)).length
      if (!used.size) continue
      lines.push('', `## Conditions, ${kind}`, '', '| Condition | Photos | Correct card count | Correct seats | False confident |', '| --- | --- | --- | --- | --- |')
      for (const condition of conditions) {
        const s = summarize(list.filter(r => r.conditions.includes(condition)))
        lines.push(`| ${condition} | ${s.photos} | ${share(s.cardCount, s.photos)} | ${share(s.correct, s.specific)} | ${share(s.falseConfident, s.seats)} |`)
      }
      if (other) lines.push('', `${other} other condition tag(s) are left out because they are free text.`)
    }
    return lines.join('\n') + '\n'
  }
  return { CONDITIONS, LIMITS, normalize, similarity, deckKey, rosterRows, validate, parse, scoreCase, summarize, verdict, markdown }
})()
if (typeof module !== 'undefined') module.exports = Score
