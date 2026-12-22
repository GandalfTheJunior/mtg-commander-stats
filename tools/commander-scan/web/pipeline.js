'use strict'
// Photo to title strips, without any DOM lookups. Shared by the manual harness, the evaluation and the phone timing page.
const Pipeline = (() => {
  const cardsApi = typeof module === 'undefined' ? Cards : require('./cards.js')
  const MAX_EDGE = 4096

  function canvas(width, height) {
    const c = document.createElement('canvas')
    c.width = width
    c.height = height
    return c
  }
  // The browser applies the photo orientation. Large photos are scaled down once.
  async function load(file) {
    const image = await createImageBitmap(file)
    const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height))
    const photo = canvas(image.width * scale, image.height * scale)
    photo.getContext('2d').drawImage(image, 0, 0, photo.width, photo.height)
    image.close()
    return photo
  }
  function gray(photo) {
    const rgba = photo.getContext('2d').getImageData(0, 0, photo.width, photo.height).data
    const out = new Uint8Array(photo.width * photo.height)
    for (let i = 0; i < out.length; i++) out[i] = (77 * rgba[i * 4] + 150 * rgba[i * 4 + 1] + 29 * rgba[i * 4 + 2]) >> 8
    return out
  }
  // Returns the frames of one clear row, or the reason why there is none.
  function detect(data, width, height) {
    const cards = cardsApi.find(data, width, height)
    const widths = cards.map(f => f.width), midY = cards.reduce((sum, f) => sum + f.cy, 0) / cards.length
    if (cards.length < 2 || cards.length > 12 || Math.min(...widths) < .68 * Math.max(...widths) ||
        cards.some(f => Math.abs(f.cy - midY) > f.width * .7)) return { reason: 'NO_CLEAR_ROW' }
    const frames = cardsApi.expand(data, width, height, cards)
    return frames.length > 12 ? { reason: 'TOO_MANY_CARDS' } : { frames, stacks: frames.length - cards.length }
  }
  function stackMask(frames) {
    return frames.reduce((mask, f, i) => f.stacked ? mask | (1 << (i - 1)) : mask, 0)
  }
  // Outer frames may overlap. Only flag reversed positions or nearly identical readings.
  function plausible(frames) {
    const centers = frames.map(f => cardsApi.map(f, (f.box[0] + f.box[2]) / 2, (f.box[1] + f.box[3]) / 2))
    return !frames.some((f, i) => {
      if (!i) return false
      const width = cardsApi.dist(f.q[0], f.q[1])
      if (f.stacked) return centers[i][1] - centers[i - 1][1] < .08 * width
      const prev = frames[i - 1].stacked ? i - 2 : i - 1
      return cardsApi.map(f, 320, 447)[0] <= cardsApi.map(frames[prev], 320, 447)[0] ||
        cardsApi.dist(centers[i], centers[i - 1]) < .15 * width
    })
  }
  // Baseline for comparison: an upright rectangle at the usual title position of the detected card.
  // It ignores perspective, the actual text position and the mana symbols.
  function simpleCrop(frame) {
    const xs = frame.q.map(p => p[0]), ys = frame.q.map(p => p[1])
    const [l, t, r, b] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    return { ...frame, q: [[l, t], [r, t], [r, b], [l, b]], box: [39.68, 43.52, 592, 108.8] }
  }
  // Request format of the local harness: card count, 960 x 120 grayscale strips, UTF-8 roster.
  function request(strips, rosterRows) {
    return new Blob([new Uint8Array([strips.length]), ...strips, rosterRows.join('\n')])
  }
  function median(values) {
    const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1
    return sorted.length ? (sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2) : null
  }
  return { median, canvas, load, gray, detect, stackMask, plausible, simpleCrop, request }
})()
if (typeof module !== 'undefined') module.exports = Pipeline
