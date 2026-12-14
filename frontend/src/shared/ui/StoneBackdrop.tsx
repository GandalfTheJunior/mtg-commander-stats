import Box from '@mui/material/Box'
import GlobalStyles from '@mui/material/GlobalStyles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Stone } from '../../theme/theme'
import { createHearthLight, EDGE_REGIONS, RESTING_HEARTH } from './hearthLight'
import { rasterizeTile, rasterSize } from './rasterTile'
import { STONE_TILE_HEIGHT, STONE_TILE_WIDTH, stoneJointsImage, stoneWallImage, stoneWallSource } from './stoneWall'

// The stones keep the experiment's scale: the tile is as wide as the window, but never
// narrower than 760px, so phones show a centered crop of massive blocks. Its height is rounded to
// whole pixels, so the bitmap of the bright wall repeats on exactly the rows of the wall beneath.
const MIN_TILE_WIDTH = 760
const TILE_ASPECT = STONE_TILE_HEIGHT / STONE_TILE_WIDTH
const TILE_WIDTH = `max(100vw, ${MIN_TILE_WIDTH}px)`
const TILE_HEIGHT = `round(calc(${TILE_WIDTH} * ${TILE_ASPECT}), 1px)`
const tile = (image: string, height = TILE_HEIGHT) => `${image} center top / ${TILE_WIDTH} ${height} repeat-y`
// Browsers without CSS `round()` would drop the whole background: they get the tile's own height.
const tiled = (background: (height?: string) => string) => ({
  background: background(),
  '@supports not (width: round(1.5px, 1px))': { background: background('auto') },
})
// The fire is sampled at the Lounge's 30 frames per second and handed to the browser in
// segments of 20 seconds; each segment continues the signal, so the light never repeats.
const FRAME_MS = 1000 / 30
const SEGMENT_FRAMES = 600
/** Id of the never-ending firelight animations, so waits for page transitions can skip them. */
export const FIRELIGHT_ANIMATION = 'stone-firelight'
// The fire flickers only on touch screens without a mouse, such as phones and tablets (PO decision
// of 2026-12-10, mobile first): desktop browsers composite the large light layers at a visible cost.
const TOUCH_SCREEN = '(hover: none) and (pointer: coarse)'

// Firelight energy of the edge highlights and cast edge shadows (the experiment's `--card-fire`²)
// in the dim and the bright drawing of the wall. The bright one exceeds the Lounge's strong level.
const DIM_FIRE = .03
const BRIGHT_FIRE = 1
// A resting fire is drawn into the wall itself: the bright drawing at its resting opacity over the dim one.
const RESTING_WALL = { dim: DIM_FIRE, bright: BRIGHT_FIRE, blend: RESTING_HEARTH.edges[0] }

let cached: { stone: Stone; dim: string; resting: string; bright: string; joints: string } | undefined
const wallImages = (stone: Stone) => {
  if (cached?.stone !== stone) {
    cached = { stone, dim: stoneWallImage(stone, DIM_FIRE), resting: stoneWallImage(stone, RESTING_WALL),
      bright: stoneWallSource(stone, BRIGHT_FIRE), joints: stoneJointsImage(stone) }
  }
  return cached
}
// Soft masks that split the wall into regions across its width. The two copies lie over each
// other rather than adding up, so where both masks are partial the bright share is
// 1 − (1 − m₀a₀)(1 − m₁a₁): at the centre of the band 0.38 instead of 0.42 at rest and 0.75
// instead of 1 at the brightest flare. The band is kept narrow for that reason.
const regionMask = (region: number) => region === 0
  ? 'linear-gradient(to right, #000 40%, transparent 60%)'
  : 'linear-gradient(to right, transparent 40%, #000 60%)'
const wall = (stone: Stone, image: string) => tiled(height =>
  `linear-gradient(${stone.glaze}, ${stone.glaze}), ${tile(image, height)} ${stone.joint}`)


/**
 * Stone wall behind the playgroups list and group pages (#421), the personal deck editor (#473),
 * the public pages (#490), the personal deck collection (#503) and member deck pages (#505),
 * lit by a flickering off-screen fireplace (#451).
 *
 * Like the wood table (#392), the wall is the document (`:root`) background: it scrolls with
 * the content, repeats downwards without a seam for any page height and fills Safari's bar and
 * overscroll areas. An even glaze darkens the whole wall. The empty marker element lets the
 * app shell drop its own background while such a page is shown; the styles are removed again
 * when the page unmounts.
 *
 * Where the fire flickers, the wall shows dim edge light and the firelight cross-fades bright copies
 * over it. Where it rests, the wall is drawn with the resting edge light itself and has no copies.
 */
export function StoneBackdrop() {
  const resting = useRestingFire()
  return <>
    <GlobalStyles styles={theme => ({
      ':root': {
        backgroundColor: theme.palette.stone.joint,
        ...wall(theme.palette.stone, wallImages(theme.palette.stone)[resting ? 'resting' : 'dim']),
        // The firelight's bright walls and mortar span the whole document, so they scroll exactly with this one.
        position: 'relative',
      },
    })} />
    <Box aria-hidden="true" data-page-backdrop="" data-stone-backdrop="" sx={{ display: 'none' }} />
    <StoneFirelight resting={resting} />
  </>
}

/**
 * Whether the fire rests: under reduced motion, and on devices with a mouse or trackpad such as
 * desktop computers. It flickers only on touch screens (PO decision of 2026-12-10, mobile first).
 */
function useRestingFire() {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true })
  const touch = useMediaQuery(TOUCH_SCREEN, { noSsr: true })
  return reduced || !touch
}

/**
 * The firelight on the wall (#451). Everything is drawn once: the document shows the wall with
 * dim edge light, and copies drawn with bright edge light lie exactly on it and scroll with it,
 * one per region across the wall's width, so the regions flicker out of step. The bright wall is
 * rasterized once into a bitmap, which costs far less to paint than its vector drawing; the copies
 * show once it is ready. Two warm glows stay fixed to the window, where the fireplace is; the
 * mortar lies once more above them, so the fire lights the stone faces and the joints stay dark.
 * The layers lie behind all page content (`z-index: -1` in the root stacking context), so cards,
 * sheets, plates and the felt header stay unlit.
 *
 * Only the opacity of the layers changes. The light is computed ahead as keyframes and played as
 * Web Animations, which the browser runs on its compositor: neither the page nor the wall is
 * restyled, laid out or repainted while the fire flickers, and scrolling never waits for script.
 * A hidden page pauses the fire and schedules nothing. Forced colours hide the light.
 *
 * A resting fire keeps only the glows and the mortar, at rest. The bright copies are left out and
 * the bitmap is not drawn: even unchanging, the large masked copies made desktop Firefox stutter
 * while scrolling.
 */
function StoneFirelight({ resting }: { resting: boolean }) {
  const edges = useRef<(HTMLDivElement | null)[]>([])
  const glow = useRef<HTMLDivElement>(null)
  const ember = useRef<HTMLDivElement>(null)
  const theme = useTheme()
  const bright = useBrightWall(theme.palette.stone, !resting)

  useEffect(() => {
    const layers = [...edges.current, glow.current, ember.current] as HTMLElement[]
    if (resting || typeof layers[0].animate !== 'function') return
    const hearth = createHearthLight()
    let time = 0, stopped = false
    let running: Animation[] = [], finished: Animation[] = []
    const play = () => {
      const frames: Keyframe[][] = layers.map(() => [])
      for (let i = 0; i <= SEGMENT_FRAMES; i++, time += FRAME_MS) {
        const light = hearth.sample(time)
        light.edges.forEach((level, r) => frames[r].push({ opacity: level }))
        frames[EDGE_REGIONS].push({ opacity: light.glow })
        frames[EDGE_REGIONS + 1].push({ opacity: light.ember })
      }
      // The next segment starts where this one ends.
      time -= FRAME_MS
      // The finished segment keeps filling with its last light until the next one shows (browsers
      // remove it only once that one has finished too); then it is cancelled, so a switch to the
      // resting fire leaves no old light behind.
      finished = running
      running = layers.map((layer, i) => layer.animate(frames[i], { id: FIRELIGHT_ANIMATION, duration: SEGMENT_FRAMES * FRAME_MS, fill: 'forwards' }))
      const handedOver = finished
      running[0].ready.then(() => handedOver.forEach(animation => animation.cancel()), () => {})
      if (document.hidden) running.forEach(animation => animation.pause())
      // A paused segment never finishes, so a hidden page schedules nothing.
      running[0].finished.then(() => { if (!stopped) play() }, () => {})
    }
    const visibility = () => running.forEach(animation => document.hidden ? animation.pause() : animation.play())
    play()
    document.addEventListener('visibilitychange', visibility)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', visibility)
      ;[...finished, ...running].forEach(animation => animation.cancel())
    }
  }, [resting])

  const layer = { position: 'fixed', inset: 0, zIndex: -1, pointerEvents: 'none', willChange: resting ? 'auto' : 'opacity' } as const
  return createPortal(
    <Box aria-hidden="true" data-stone-firelight="" sx={{ display: 'contents', '@media (forced-colors: active)': { display: 'none' } }}>
      {!resting && Array.from({ length: EDGE_REGIONS }, (_, region) =>
        <Box key={region} ref={(element: HTMLDivElement | null) => { edges.current[region] = element }} data-firelight-edges=""
          sx={theme => ({ ...layer, position: 'absolute', opacity: RESTING_HEARTH.edges[region],
            ...bright ? wall(theme.palette.stone, `url("${bright}")`) : { visibility: 'hidden' },
            maskImage: regionMask(region), WebkitMaskImage: regionMask(region) })} />)}
      <Box ref={glow} data-firelight-glow="" sx={theme => ({ ...layer, opacity: RESTING_HEARTH.glow,
        background: `radial-gradient(ellipse at 100% 86%, ${theme.palette.stone.fireGlow}, transparent 77%)` })} />
      <Box ref={ember} data-firelight-glow="" sx={theme => ({ ...layer, opacity: RESTING_HEARTH.ember,
        background: `radial-gradient(ellipse at 86% 100%, ${theme.palette.stone.emberGlow}, transparent 85%)` })} />
      {/* The mortar again above the glows: the fire lights the faces, the joints stay dark. */}
      <Box data-firelight-joints="" sx={theme => ({ position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none',
        ...tiled(height => tile(wallImages(theme.palette.stone).joints, height)) })} />
    </Box>,
    document.body,
  )
}

/** The bitmap of the bright wall, once it is rasterized for this screen, while the fire flickers. */
function useBrightWall(stone: Stone, wanted: boolean) {
  const [bright, setBright] = useState<string>()
  useEffect(() => {
    if (!wanted) return
    let current = true
    // The tile size as the browser resolves `TILE_WIDTH` and `TILE_HEIGHT`.
    const width = Math.max(window.innerWidth, MIN_TILE_WIDTH)
    rasterizeTile(wallImages(stone).bright, rasterSize(width, Math.round(width * TILE_ASPECT))).then(url => { if (current) setBright(url) }, () => {})
    return () => { current = false }
  }, [stone, wanted])
  return bright
}
