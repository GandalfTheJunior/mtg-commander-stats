'use strict'
// Draws synthetic card rows for cases without a photo. Deterministic apart from the installed fonts.
const Render = (() => {
  const RATIO = 894 / 640
  const FONTS = ['Liberation Serif', 'Times New Roman', 'Georgia']
  const COLORS = ['#7ba1b1', '#c26443', '#769569', '#c19655', '#7f668d', '#b07588']

  function card(g, title, width, color) {
    const s = width / 640
    g.scale(s, s)
    g.fillStyle = '#101216'
    g.beginPath()
    g.roundRect(0, 0, 640, 894, 30)
    g.fill()
    g.fillStyle = '#f1e7d0'
    g.fillRect(34, 42, 572, 66)
    g.fillStyle = '#17171a'
    g.textBaseline = 'middle'
    if (title) {
      g.font = `bold 36px ${FONTS.map(f => `"${f}"`).join(', ')}, serif`
      g.fillText(title, 48, 77, 440)
    }
    // Stand-ins for mana symbols, which must stay outside the title strip.
    for (const x of [545, 583]) {
      g.beginPath()
      g.arc(x, 75, 16, 0, 7)
      g.fillStyle = x === 545 ? '#a9835f' : '#6b7f94'
      g.fill()
    }
    g.fillStyle = color
    g.fillRect(34, 118, 572, 400)
    g.fillStyle = '#e4d9bf'
    g.fillRect(34, 528, 572, 320)
    g.fillStyle = '#55504a'
    for (let y = 560; y < 780; y += 34) g.fillRect(56, y, 500 - (y * 7) % 170, 8)
  }

  // Options: width, height, tilt (degrees), uneven, light (0 to 1), shadow, glare (card index),
  // covered (card index, hides the upper edge), clutter, offset (front card of a stack, in 1/640 of the card width).
  function row(seats, options, canvas) {
    const { width = 4032, height = 3024, tilt = 0, uneven = false, light = 1, shadow = false, glare = null, covered = null, clutter = false, offset = 210 } = options
    const photo = canvas(width, height), g = photo.getContext('2d')
    g.fillStyle = '#b5a58d'
    g.fillRect(0, 0, width, height)
    const columns = seats.flatMap(s => s.grouping === 'adjacent' ? s.titles.map(t => [t]) : [s.titles])
    const cardWidth = Math.min(width * .92 / (columns.length * 1.1), height * .72 / RATIO)
    const pitch = Math.min(width * .92 / columns.length, cardWidth * 1.22)
    if (clutter) {
      g.fillStyle = '#23262b'
      g.fillRect(width * .02, height * .02, width * .13, height * .1)
      g.fillRect(width * .72, height * .9, width * .2, height * .07)
    }
    const positions = []
    g.save()
    g.translate(width / 2, height / 2)
    g.rotate(tilt * Math.PI / 180)
    columns.forEach((titles, i) => titles.forEach((title, k) => {
      const x = (i - (columns.length - 1) / 2) * pitch + (uneven ? Math.sin(i * 2.4) * (pitch - cardWidth) * .3 : 0)
      const y = (uneven ? Math.cos(i * 3.1) * cardWidth * .18 : 0) + k * offset * cardWidth / 640
      g.save()
      g.translate(x, y)
      if (uneven) g.rotate(Math.sin(i * 1.7) * .045)
      g.translate(-cardWidth / 2, -cardWidth * RATIO / 2)
      positions.push(g.getTransform().transformPoint({ x: cardWidth * .4, y: cardWidth * .12 }))
      card(g, title, cardWidth, COLORS[(i + k) % COLORS.length])
      g.restore()
    }))
    g.restore()
    if (covered !== null) {
      g.fillStyle = '#eeeeee'
      g.fillRect(positions[covered].x - cardWidth * .5, positions[covered].y - cardWidth * .2, cardWidth * 1.15, cardWidth * .32)
    }
    if (glare !== null) {
      const p = positions[glare], r = cardWidth * .3
      const shine = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
      shine.addColorStop(0, '#fffffff2')
      shine.addColorStop(.35, '#ffffffb0')
      shine.addColorStop(1, '#ffffff00')
      g.fillStyle = shine
      g.fillRect(p.x - r, p.y - r, 2 * r, 2 * r)
    }
    if (shadow) {
      const shade = g.createLinearGradient(width * .2, 0, width * .8, height * .5)
      shade.addColorStop(0, '#0000')
      shade.addColorStop(.5, '#0008')
      shade.addColorStop(1, '#000a')
      g.fillStyle = shade
      g.fillRect(0, 0, width, height)
    }
    if (light < 1) {
      g.fillStyle = `rgba(0,0,0,${1 - light})`
      g.fillRect(0, 0, width, height)
    }
    return photo
  }
  // The first installed font of the list. A font counts as installed when it changes the text width.
  function font(canvas) {
    const g = canvas(10, 10).getContext('2d')
    const width = family => { g.font = `40px ${family}`; return g.measureText('Vollgrimm die Phiolenwerferin').width }
    return FONTS.find(f => width(`"${f}", monospace`) !== width('monospace')) ?? 'system serif, results are not comparable'
  }
  return { row, font }
})()
