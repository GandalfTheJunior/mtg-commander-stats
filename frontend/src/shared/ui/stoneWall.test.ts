import { expect, test } from 'vitest'
import { appTheme } from '../../theme/theme'
import { RESTING_FIRE, raisedStoneCount, STONE_TILE_HEIGHT, STONE_TILE_WIDTH, stoneBlockCount, stoneJointsImage, stoneWallImage, stoneWallTile } from './stoneWall'

const stone = appTheme.palette.stone
const parse = (markup: string) => new DOMParser().parseFromString(markup, 'image/svg+xml')
const offsetY = (group: Element) => Number(/translate\(\S+ (-?\d+)\)/.exec(group.getAttribute('transform')!)![1])

test('the tile is a static drawing without animation, filters, images or scripts (#421)', () => {
  const svg = parse(stoneWallTile(stone))
  expect(svg.querySelector('parsererror')).toBeNull()
  expect(svg.documentElement.getAttribute('viewBox')).toBe(`0 0 ${STONE_TILE_WIDTH} ${STONE_TILE_HEIGHT}`)
  expect(svg.querySelector('animate, animateTransform, set, filter, image, script, foreignObject')).toBeNull()
  expect(stoneWallTile(stone)).toBe(stoneWallTile(stone))
})

test('the masonry keeps the experiment: 156 blocks with 16 irregularly spaced raised accents (#421)', () => {
  expect(stoneBlockCount).toBe(156)
  expect(raisedStoneCount).toBe(16)
  expect(STONE_TILE_HEIGHT).toBe(4780)
})

test('the first and last course are drawn again across the edges, so the tile repeats without a seam (#421)', () => {
  const groups = [...parse(stoneWallTile(stone)).querySelectorAll('svg > g')]
  const above = groups.filter(group => offsetY(group) < 0)
  const below = groups.filter(group => offsetY(group) >= STONE_TILE_HEIGHT)
  const tile = groups.slice(above.length, above.length + stoneBlockCount)
  // The first course is 180 high; split blocks start partway down it.
  const first = tile.filter(group => offsetY(group) < 180)
  expect(above.length).toBeGreaterThan(0)
  expect(below.map(group => offsetY(group) - STONE_TILE_HEIGHT)).toEqual(first.map(offsetY))
  expect(groups).toHaveLength(stoneBlockCount + above.length + below.length)
  // The copies above the tile are the last course (195 high), which ends exactly where the first one begins.
  const last = tile.filter(group => offsetY(group) >= STONE_TILE_HEIGHT - 195 && offsetY(group) < STONE_TILE_HEIGHT)
  expect(above.map(group => offsetY(group) + STONE_TILE_HEIGHT)).toEqual(last.map(offsetY))
})

test('every colour of the tile is a stone token and the glaze is not baked in (#421)', () => {
  const markup = stoneWallTile(stone)
  const tokens = new Set([...stone.tones, stone.joint, stone.jointLine, stone.sheen, stone.shade, stone.facet,
    stone.crack, stone.rim, stone.edgeLight, stone.shadow, stone.edgeShadow].map(color => color.toLowerCase()))
  const used = new Set(markup.match(/#[0-9a-f]{6}\b/gi)!.map(color => color.toLowerCase()))
  expect([...used].every(color => tokens.has(color))).toBe(true)
  expect(used.has(stone.glaze.slice(0, 7).toLowerCase())).toBe(false)
  for (const tone of stone.tones) expect(used.has(tone.toLowerCase())).toBe(true)
})

test('the CSS image is a percent-encoded SVG data URL that fits in a double-quoted url() (#421)', () => {
  const image = stoneWallImage(stone)
  expect(image.startsWith('url("data:image/svg+xml,%3Csvg ')).toBe(true)
  const body = image.slice('url("data:image/svg+xml,'.length, -2)
  expect(body).not.toMatch(/[#<>"]/)
  expect(decodeURIComponent(body)).toBe(stoneWallTile(stone))
})

test('the firelight energy changes only the edge highlights and cast edge shadows (#451)', () => {
  const rest = stoneWallTile(stone), dim = stoneWallTile(stone, .0256), bright = stoneWallTile(stone, .1936)
  expect(stoneWallTile(stone, RESTING_FIRE)).toBe(rest)
  const style = (markup: string) => /<style>(.*)<\/style>/.exec(markup)![1]
  const rules = (markup: string) => Object.fromEntries(style(markup).split('}').filter(Boolean).map(rule => rule.split('{')))
  const [d, b] = [rules(dim), rules(bright)]
  const changed = Object.keys(d).filter(selector => d[selector] !== b[selector])
  expect(changed.sort()).toEqual(['.ef', '.er', '.lf', '.lr'])
  // The masonry itself is identical.
  expect(dim.replace(style(dim), '')).toBe(bright.replace(style(bright), ''))
  const opacity = (rule: string) => Number(/(?:stroke-)?opacity:([\d.]+)/.exec(rule)![1])
  for (const selector of changed) expect(opacity(b[selector])).toBeGreaterThan(opacity(d[selector]))
})

test('the mortar layer is only the joints of the tile, coloured as under the glaze (#451)', () => {
  const svg = parse(decodeURIComponent(stoneJointsImage(stone).slice('url("data:image/svg+xml,'.length, -2)))
  expect(svg.querySelector('parsererror')).toBeNull()
  const paths = svg.querySelectorAll('path')
  expect(paths).toHaveLength(1)
  const tile = parse(stoneWallTile(stone))
  expect(paths[0].getAttribute('d')).toBe(tile.querySelector("path.j")!.getAttribute('d'))
  expect(paths[0].getAttribute('fill-rule')).toBe('evenodd')
  // #1B1E22 under 44% of #19171B.
  expect(paths[0].getAttribute('fill')).toBe('#1a1b1f')
})

test('a cross-fade of two energies drawn as one tile mixes their edge levels as they render (#451)', () => {
  const style = (markup: string) => /<style>(.*)<\/style>/.exec(markup)![1]
  const rules = (markup: string) => Object.fromEntries(style(markup).split('}').filter(Boolean).map(rule => rule.split('{')))
  const opacity = (rule: string) => Number(/(?:stroke-)?opacity:([\d.]+)/.exec(rule)![1])
  const levels = (fire: Parameters<typeof stoneWallTile>[1]) => {
    const r = rules(stoneWallTile(stone, fire))
    return Object.fromEntries(['.ef', '.er', '.lf', '.lr'].map(selector => [selector, opacity(r[selector])]))
  }
  // At the ends of the cross-fade the tile is the dim or the bright drawing, an opacity above 1 shown as 1.
  expect(stoneWallTile(stone, { dim: .03, bright: 1, blend: 0 })).toBe(stoneWallTile(stone, .03))
  const dim = levels(.03), bright = levels(1)
  expect(bright['.lr']).toBeGreaterThan(1)
  expect(levels({ dim: .03, bright: 1, blend: 1 })).toEqual({ ...bright, '.er': 1, '.lr': 1 })
  // In between, each level is the mix of the rendered levels (written to three decimals): the backdrop's resting fire.
  const resting = levels({ dim: .03, bright: 1, blend: .42 })
  for (const selector of ['.ef', '.er', '.lf', '.lr']) {
    expect(Math.abs(resting[selector] - (.58 * dim[selector] + .42 * Math.min(1, bright[selector])))).toBeLessThanOrEqual(.0005 + 1e-9)
  }
  // The masonry itself is unchanged.
  const rest = stoneWallTile(stone, { dim: .03, bright: 1, blend: .42 })
  expect(rest.replace(style(rest), '')).toBe(stoneWallTile(stone).replace(style(stoneWallTile(stone)), ''))
})
