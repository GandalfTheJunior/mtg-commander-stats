import type { Stone } from '../../theme/theme'

/**
 * The stone wall of the Lounge experiment (#158, `src/playground/StoneWall.tsx`) as one tile
 * that repeats downwards without a seam (#421).
 *
 * The masonry is the experiment's drawing: the same courses, block widths, split blocks,
 * contours and raised accents, built once with no runtime randomness. Its courses start at
 * the top of the tile and end exactly at its bottom, so the next tile continues with an
 * ordinary bed joint. Shadows fall to the upper left across that joint, so the first course is
 * drawn again below the tile and the last course again above it; the tile's edges cut both
 * copies, and the shadow that crosses an edge reappears on the other side of the seam.
 *
 * The warm edge highlights and the shadows cast to the upper left follow the firelight (#451):
 * `fire` is the experiment's energy (`--card-fire`², 0.09 at its resting light). The tile is
 * drawn once per energy; the backdrop cross-fades a dim and a bright drawing instead of
 * redrawing the wall while the fire flickers.
 */
export const STONE_TILE_WIDTH = 1600

const courses = [180, 230, 155, 210, 190, 245, 165, 220, 175, 235, 195, 160,
  225, 185, 240, 170, 215, 200, 180, 230, 155, 220, 205, 195]
export const STONE_TILE_HEIGHT = courses.reduce((sum, height) => sum + height, 0)

// Art-directed accents of the experiment: 16 of 156 blocks, with unequal gaps.
const raisedStones = new Set([2, 11, 17, 25, 30, 43, 51, 61, 70, 82, 94, 103, 115, 127, 140, 152])

/** The experiment's firelight energy at rest (`--card-fire` 0.3, squared). */
export const RESTING_FIRE = 0.3 * 0.3

/**
 * The wall as it shows where a drawing at energy `bright` lies over one at energy `dim` with
 * opacity `blend`, as the firelight cross-fades them. Drawn as one tile, it shows a resting fire
 * without the layers of the cross-fade.
 */
export type FireBlend = { dim: number; bright: number; blend: number }

// The experiment's CSS: edge = 0.1 + energy·0.9 and shadow = 0.06 + energy·0.85; raised
// blocks 0.04 + energy·1.3 and 0.04 + energy·1.25. A cross-fade mixes the two drawings' levels
// as they render, where an opacity above 1 shows as 1.
const level = (fire: number | FireBlend, at: (energy: number) => number) => typeof fire === 'number'
  ? at(fire)
  : (1 - fire.blend) * Math.min(1, at(fire.dim)) + fire.blend * Math.min(1, at(fire.bright))
const fireEdge = (fire: number | FireBlend) =>
  ({ flat: level(fire, e => 0.1 + e * 0.9), raised: level(fire, e => 0.04 + e * 1.3) })
const fireShadow = (fire: number | FireBlend) =>
  ({ flat: level(fire, e => 0.06 + e * 0.85), raised: level(fire, e => 0.04 + e * 1.25) })

type Block = { x: number; y: number; w: number; h: number; row: number }

const blocks: Block[] = []
{
  let top = 0
  for (const [row, height] of courses.entries()) {
    let left = -150 - (row * 83 % 220)
    let col = 0
    while (left < STONE_TILE_WIDTH) {
      const width = 230 + ((row * 113 + col * 157) % 260)
      if ((row + col * 3) % 7 === 2) {
        blocks.push({ x: left, y: top, w: width, h: height * .43, row },
          { x: left, y: top + height * .43, w: width, h: height * .57, row })
      } else blocks.push({ x: left, y: top, w: width, h: height, row })
      left += width
      col++
    }
    top += height
  }
}

/** Number of distinct blocks in one tile and how many of them are raised accents. */
export const stoneBlockCount = blocks.length
export const raisedStoneCount = blocks.filter((_, i) => raisedStones.has(i)).length

const n = (value: number) => String(Math.round(value))

const contour = ({ w, h }: Block, i: number) => {
  const nick = 7 + i * 13 % 15, chip = 3 + i * 7 % 9
  return [[10, 8], [w * .42, 5 + i % 5], [w * .71, chip], [w - nick, 7],
    [w - 6, 19], [w - chip, h * .38], [w - 8, h * .6], [w - 12, h - 9],
    [w * .54, h - 6], [w * .22, h - chip], [8, h - 11], [chip, h * .65], [5, h * .38]]
}
const contourPath = (points: number[][], x = 0, y = 0) =>
  `M${points.map(([px, py]) => `${n(px + x)} ${n(py + y)}`).join('L')}Z`

// Shared paint of the experiment, per block kind: f = flat block, r = raised accent.
const styles = (stone: Stone, fire: number | FireBlend) => {
  const lit = fireEdge(fire), shadowed = fireShadow(fire)
  const kinds = { f: { depth: 5, shadow: .22, rim: .09, edge: 4 }, r: { depth: 34, shadow: .75, rim: .3, edge: 16 } } as const
  const round = 'stroke-linejoin:round'
  return Object.entries(kinds).map(([k, { depth, shadow, rim, edge }]) => {
    const kind = k === 'r' ? 'raised' : 'flat'
    return `.s${k}{fill:${stone.shadow};opacity:${shadow}}`
      + `.e${k}{fill:none;stroke:${stone.edgeShadow};stroke-opacity:${shadowed[kind].toFixed(3)};stroke-width:${depth + 7}px;${round};stroke-linecap:round}`
      + `.o${k}{fill:none;stroke:${stone.joint};stroke-opacity:.42;stroke-width:${depth}px;${round}}`
      + `.r${k}{fill:none;stroke:${stone.rim};stroke-opacity:${rim};stroke-width:${depth * .7}px;${round}}`
      + `.l${k}{fill:none;stroke:${stone.edgeLight};opacity:${lit[kind].toFixed(3)};stroke-width:${edge}px;${round};stroke-linecap:round}`
  }).join('')
    + stone.tones.map((tone, t) => `.t${t}{fill:${tone};stroke:${stone.joint};stroke-width:3px;${round}}`).join('')
    + [0, 1, 2, 3].map(f => `.f${f}{fill:${stone.facet};opacity:${(.025 + f * .009).toFixed(3)}}`).join('')
    + `.g{fill:url(#face)}.c{fill:none;stroke:${stone.crack};stroke-opacity:.18;stroke-width:3px}`
    + `.j{fill:${stone.joint};fill-rule:evenodd;stroke:${stone.jointLine};stroke-opacity:.45;stroke-width:3px;${round}}`
}

function stoneBlock(block: Block, i: number, dy: number, tones: number) {
  const { x, y, w, h } = block
  const k = raisedStones.has(i) ? 'r' : 'f'
  const depth = k === 'r' ? 34 : 5
  const nick = 7 + i * 13 % 15
  const chip = 3 + i * 7 % 9
  const opposite = `M8 ${n(h - 11)}L5 ${n(h * .38)}L10 8L${n(w * .42)} ${5 + i % 5}L${n(w - nick)} 7`
  const fireSide = `M${n(w - nick)} 7L${n(w - 6)} 19L${n(w - 8)} ${n(h * .6)}L${n(w - 12)} ${n(h - 9)}L${n(w * .54)} ${n(h - 6)}L8 ${n(h - 11)}`
  return `<g transform='translate(${n(x)} ${n(y + dy)})'>`
    + `<use href='#b${i}' class='s${k}' transform='translate(${n(-depth * .6)} ${n(-depth * .5)})'/>`
    + `<path d='${opposite}' class='e${k}' transform='translate(${n(-depth * .5)} ${n(-depth * .4)})'/>`
    + `<use href='#b${i}' class='t${i % tones}'/><use href='#b${i}' class='g'/>`
    + `<path d='${opposite}' class='o${k}'/><path d='${fireSide}' class='r${k}'/>`
    // Broad chipped mineral planes, with a different contour per block.
    + `<path d='M${n(w * .08)} ${n(h * .28)}l${n(w * .14)} ${-chip}l${n(w * .13)} ${chip * 2}l${n(w * .19)} ${-chip}l${n(-w * .07)} ${n(h * .16)}l${n(-w * .22)} ${-chip}Z`
    + `M${n(w * .53)} ${n(h * .72)}l${n(w * .13)} ${n(-h * .12)}l${n(w * .12)} ${chip}l${n(w * .13)} ${-chip * 2}l${n(-w * .06)} ${n(h * .18)}Z' class='f${i % 4}'/>`
    + `<path d='M${n(w * .12)} ${n(h * .32)}l${n(w * .11)} ${-chip}l${n(w * .13)} ${chip * 2}M${n(w * .56)} ${n(h * .74)}l${n(w * .12)} ${n(-h * .09)}l${n(w * .13)} ${chip}' class='c'/>`
    + `<path d='${fireSide}' class='l${k}'/>`
    + '</g>'
}

// The mortar: the tile minus every stone face.
const mortar = `M0 0H${STONE_TILE_WIDTH}V${STONE_TILE_HEIGHT}H0Z`
  + blocks.map((block, i) => contourPath(contour(block, i), block.x, block.y)).join('')

/**
 * One seamless tile of the wall as SVG markup (attributes in single quotes, so it can sit in
 * a double-quoted CSS `url()`), coloured from the `stone` theme tokens. The even `glaze` is not
 * part of the tile; the backdrop lays it over the whole wall. `fire` sets the firelight energy of
 * the edge highlights and cast edge shadows, or the cross-fade of two energies.
 */
export function stoneWallTile(stone: Stone, fire: number | FireBlend = RESTING_FIRE) {
  const last = courses.length - 1
  const tones = stone.tones.length
  const parts: string[] = []
  // The last course again above the tile, beneath the first one, as on the wall it continues.
  blocks.forEach((block, i) => { if (block.row === last) parts.push(stoneBlock(block, i, -STONE_TILE_HEIGHT, tones)) })
  blocks.forEach((block, i) => parts.push(stoneBlock(block, i, 0, tones)))
  // The first course again below the tile, so its shadow falls on the last course.
  blocks.forEach((block, i) => { if (block.row === 0) parts.push(stoneBlock(block, i, STONE_TILE_HEIGHT, tones)) })
  const outlines = blocks.map((block, i) => `<path id='b${i}' d='${contourPath(contour(block, i))}'/>`).join('')
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${STONE_TILE_WIDTH} ${STONE_TILE_HEIGHT}' width='${STONE_TILE_WIDTH}' height='${STONE_TILE_HEIGHT}'>`
    + `<style>${styles(stone, fire)}</style>`
    + `<defs><linearGradient id='face' x1='0%' y1='0%' x2='90%' y2='100%'>`
    + `<stop stop-color='${stone.sheen}' stop-opacity='.07'/><stop offset='.5' stop-color='${stone.sheen}' stop-opacity='0'/>`
    + `<stop offset='1' stop-color='${stone.shade}' stop-opacity='.17'/></linearGradient>${outlines}</defs>`
    + `<rect width='${STONE_TILE_WIDTH}' height='${STONE_TILE_HEIGHT}' fill='${stone.joint}'/>`
    + parts.join('')
    // Mortar on top, so cast shadows never tint the joints.
    + `<path d='${mortar}' class='j'/>`
    + '</svg>'
}

const encode = (markup: string) =>
  markup.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, '%22')

/** The tile as a `data:` URL. */
export function stoneWallSource(stone: Stone, fire: number | FireBlend = RESTING_FIRE) {
  return `data:image/svg+xml,${encode(stoneWallTile(stone, fire))}`
}

/** The tile as a CSS image value. */
export function stoneWallImage(stone: Stone, fire: number | FireBlend = RESTING_FIRE) {
  return `url("${stoneWallSource(stone, fire)}")`
}

// Mixes `color` with the translucent `glaze` (#RRGGBBAA) laid over it.
const glazed = (color: string, glaze: string) => {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
  const alpha = channel(glaze, 3) / 255
  return '#' + [0, 1, 2].map(i => Math.round(channel(color, i) * (1 - alpha) + channel(glaze, i) * alpha)
    .toString(16).padStart(2, '0')).join('')
}

/**
 * Only the mortar of the tile, already under the wall's glaze, as a CSS image (#451). The
 * firelight lies beneath it, so the fire lights the stone faces while the joints stay dark, as
 * the Lounge's `StoneJoints` does.
 */
export function stoneJointsImage(stone: Stone) {
  const markup = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${STONE_TILE_WIDTH} ${STONE_TILE_HEIGHT}' width='${STONE_TILE_WIDTH}' height='${STONE_TILE_HEIGHT}'>`
    + `<path d='${mortar}' fill='${glazed(stone.joint, stone.glaze)}' fill-rule='evenodd' stroke='${glazed(stone.jointLine, stone.glaze)}' `
    + `stroke-opacity='.45' stroke-width='3' stroke-linejoin='round'/></svg>`
  return `url("data:image/svg+xml,${encode(markup)}")`
}
