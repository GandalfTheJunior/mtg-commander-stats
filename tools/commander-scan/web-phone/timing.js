'use strict'
// Runs only on the phone. It sends nothing: the timing server accepts no uploads.
const $ = id => document.getElementById(id)
const LIMIT = 40
$('photos').onchange = async e => {
  const files = [...e.target.files].slice(0, LIMIT)
  e.target.value = ''
  if (!files.length) return
  $('photos').disabled = true
  const rows = []
  for (const [i, file] of files.entries()) {
    $('status').textContent = `Foto ${i + 1} von ${files.length} …`
    await new Promise(resolve => setTimeout(resolve, 50))
    try {
      const start = performance.now()
      const photo = await Pipeline.load(file)
      const gray = Pipeline.gray(photo)
      const loaded = performance.now()
      const { frames, reason } = Pipeline.detect(gray, photo.width, photo.height)
      const strips = (frames ?? []).map(f => Cards.strip(gray, photo.width, f))
      const done = performance.now()
      rows.push({ size: `${photo.width}x${photo.height}`, load: loaded - start, find: done - loaded, total: done - start, cards: reason ?? strips.length })
      photo.width = photo.height = 0
    } catch {
      rows.push({ size: 'unreadable', load: 0, find: 0, total: null, cards: '-' })
    }
  }
  const times = rows.map(r => r.total).filter(t => t !== null).sort((a, b) => a - b)
  const ms = t => Math.round(t)
  $('result').textContent = ['Browser: ' + navigator.userAgent, `Photos: ${rows.length}, unreadable: ${rows.length - times.length}`,
    times.length ? `Total ms, median / maximum: ${ms(times[Math.floor((times.length - 1) / 2)])} / ${ms(times.at(-1))}` : 'No timing', '',
    'photo  size       load ms  find ms  cards',
    ...rows.map((r, i) => `${i + 1}  ${r.size}  ${ms(r.load)}  ${ms(r.find)}  ${r.cards}`)].join('\n')
  $('status').textContent = 'Fertig. Kopiere den Text oder mache einen Screenshot.'
  $('photos').disabled = false
}
