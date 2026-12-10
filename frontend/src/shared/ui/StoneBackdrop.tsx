import Box from '@mui/material/Box'
import GlobalStyles from '@mui/material/GlobalStyles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { Stone } from '../../theme/theme'
import { createHearthLight, EDGE_REGIONS, RESTING_HEARTH, type HearthLight } from './hearthLight'
import { stoneJointsImage, stoneWallImage } from './stoneWall'

// The stones keep the experiment's scale: the tile is as wide as the window, but never
// narrower than 760px, so phones show a centered crop of massive blocks.
const TILE_WIDTH = 'max(100vw, 760px)'
// The fire is sampled at the Lounge's 30 frames per second and handed to the browser in
// segments of 20 seconds; each segment continues the signal, so the light never repeats.
const FRAME_MS = 1000 / 30
const SEGMENT_FRAMES = 600
/** Id of the never-ending firelight animations, so waits for page transitions can skip them. */
export const FIRELIGHT_ANIMATION = 'stone-firelight'

// Firelight energy of the edge highlights and cast edge shadows (the experiment's `--card-fire`²)
// in the dim and the bright drawing of the wall. The bright one exceeds the Lounge's strong level.
const DIM_FIRE = .03
const BRIGHT_FIRE = 1

let cached: { stone: Stone; dim: string; bright: string; joints: string } | undefined
const wallImages = (stone: Stone) => {
  if (cached?.stone !== stone) {
    cached = { stone, dim: stoneWallImage(stone, DIM_FIRE), bright: stoneWallImage(stone, BRIGHT_FIRE), joints: stoneJointsImage(stone) }
  }
  return cached
}
// Soft masks that split the wall into regions across its width; together they cover it once.
const regionMask = (region: number) => region === 0
  ? 'linear-gradient(to right, #000 25%, transparent 75%)'
  : 'linear-gradient(to right, transparent 25%, #000 75%)'
const wall = (stone: Stone, image: string) =>
  `linear-gradient(${stone.glaze}, ${stone.glaze}), ${image} center top / ${TILE_WIDTH} auto repeat-y ${stone.joint}`


/**
 * Stone wall behind the playgroups list and every tab of a group's page
 * (#421), approved for those screens only, lit by a flickering off-screen fireplace (#451).
 *
 * Like the wood table (#392), the wall is the document (`:root`) background: it scrolls with
 * the content, repeats downwards without a seam for any page height and fills Safari's bar and
 * overscroll areas. An even glaze darkens the whole wall. The empty marker element lets the
 * app shell drop its own background while such a page is shown; the styles are removed again
 * when the page unmounts.
 */
export function StoneBackdrop() {
  return <>
    <GlobalStyles styles={theme => ({
      ':root': {
        backgroundColor: theme.palette.stone.joint,
        background: wall(theme.palette.stone, wallImages(theme.palette.stone).dim),
        // The firelight's bright wall spans the whole document, so it scrolls exactly with this one.
        position: 'relative',
      },
    })} />
    <Box aria-hidden="true" data-page-backdrop="" data-stone-backdrop="" sx={{ display: 'none' }} />
    <StoneFirelight />
  </>
}

const shift = ({ shiftX, shiftY }: HearthLight) => `translate(${shiftX.toFixed(2)}%, ${shiftY.toFixed(2)}%)`

/**
 * The firelight on the wall (#451). Everything is drawn once: the document shows the wall with
 * dim edge light, and copies drawn with bright edge light lie exactly on it and scroll with it,
 * one per region across the wall's width, so the regions flicker out of step. Two warm glows stay
 * fixed to the window, where the fireplace is, and drift slightly as the flames move; the mortar
 * lies once more above them, so the fire lights the stone faces and the joints stay dark. The layers
 * lie behind all page content (`z-index: -1` in the root stacking context), so cards, sheets,
 * plates and the felt header stay unlit.
 *
 * Only the opacity of the layers and the small drift of the glows change. The light is computed
 * ahead as keyframes and played as Web Animations, which the browser runs on its compositor:
 * neither the page nor the wall is restyled, laid out or repainted while the fire flickers, and
 * scrolling never waits for script. Under reduced motion the light rests at a steady fire.
 * Forced colours hide the light.
 */
function StoneFirelight() {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true })
  const edges = useRef<(HTMLDivElement | null)[]>([])
  const glow = useRef<HTMLDivElement>(null)
  const ember = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const layers = [...edges.current, glow.current, ember.current] as HTMLElement[]
    if (reduced || typeof layers[0].animate !== 'function') return
    const hearth = createHearthLight()
    let time = 0, stopped = false
    let running: Animation[] = []
    const play = () => {
      const frames: Keyframe[][] = layers.map(() => [])
      for (let i = 0; i <= SEGMENT_FRAMES; i++, time += FRAME_MS) {
        const light = hearth.sample(time)
        light.edges.forEach((level, r) => frames[r].push({ opacity: level }))
        frames[EDGE_REGIONS].push({ opacity: light.glow, transform: shift(light) })
        frames[EDGE_REGIONS + 1].push({ opacity: light.ember, transform: shift(light) })
      }
      // The next segment starts where this one ends.
      time -= FRAME_MS
      running = layers.map((layer, i) => layer.animate(frames[i], { id: FIRELIGHT_ANIMATION, duration: SEGMENT_FRAMES * FRAME_MS, fill: 'forwards' }))
      running[0].finished.then(() => { if (!stopped) play() }, () => {})
    }
    play()
    return () => { stopped = true; running.forEach(animation => animation.cancel()) }
  }, [reduced])

  const layer = { position: 'fixed', inset: 0, zIndex: -1, pointerEvents: 'none', willChange: reduced ? 'auto' : 'opacity' } as const
  // The glows reach past the window, so their drift never shows an edge.
  const glowLayer = { ...layer, inset: '-6%', willChange: reduced ? 'auto' : 'opacity, transform' } as const
  return createPortal(
    <Box aria-hidden="true" data-stone-firelight="" sx={{ display: 'contents', '@media (forced-colors: active)': { display: 'none' } }}>
      {Array.from({ length: EDGE_REGIONS }, (_, region) =>
        <Box key={region} ref={(element: HTMLDivElement | null) => { edges.current[region] = element }} data-firelight-edges=""
          sx={theme => ({ ...layer, position: 'absolute', opacity: RESTING_HEARTH.edges[region],
            background: wall(theme.palette.stone, wallImages(theme.palette.stone).bright),
            maskImage: regionMask(region), WebkitMaskImage: regionMask(region) })} />)}
      <Box ref={glow} data-firelight-glow="" sx={theme => ({ ...glowLayer, opacity: RESTING_HEARTH.glow,
        background: `radial-gradient(ellipse at 95% 82%, ${theme.palette.stone.fireGlow}, transparent 72%)` })} />
      <Box ref={ember} data-firelight-glow="" sx={theme => ({ ...glowLayer, opacity: RESTING_HEARTH.ember,
        background: `radial-gradient(ellipse at 82% 95%, ${theme.palette.stone.emberGlow}, transparent 80%)` })} />
      {/* The mortar again above the glows: the fire lights the faces, the joints stay dark. */}
      <Box data-firelight-joints="" sx={theme => ({ position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none',
        background: `${wallImages(theme.palette.stone).joints} center top / ${TILE_WIDTH} auto repeat-y` })} />
    </Box>,
    document.body,
  )
}
