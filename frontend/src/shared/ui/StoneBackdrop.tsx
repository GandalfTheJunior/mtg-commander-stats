import Box from '@mui/material/Box'
import GlobalStyles from '@mui/material/GlobalStyles'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { Stone } from '../../theme/theme'
import { createFirelightModel, createShimmer, STONE_FIRE_RANGE, stoneWallLight } from './firelightModel'
import { stoneWallImage } from './stoneWall'

// The stones keep the experiment's scale: the tile is as wide as the window, but never
// narrower than 760px, so phones show a centered crop of massive blocks.
const TILE_WIDTH = 'max(100vw, 760px)'
// The fire is sampled at the Lounge's 30 frames per second and handed to the browser in
// segments of 20 seconds; each segment continues the signal, so the light never repeats.
const FRAME_MS = 1000 / 30
const SEGMENT_FRAMES = 600
/** Id of the never-ending firelight animations, so waits for page transitions can skip them. */
export const FIRELIGHT_ANIMATION = 'stone-firelight'

let cached: { stone: Stone; dim: string; bright: string } | undefined
const wallImages = (stone: Stone) => {
  if (cached?.stone !== stone) {
    cached = { stone, dim: stoneWallImage(stone, STONE_FIRE_RANGE.low), bright: stoneWallImage(stone, STONE_FIRE_RANGE.high) }
  }
  return cached
}
const wall = (stone: Stone, image: string) =>
  `linear-gradient(${stone.glaze}, ${stone.glaze}), ${image} center top / ${TILE_WIDTH} auto repeat-y ${stone.joint}`

const RESTING = stoneWallLight({ slow: 0, flutter: 0, flare: 0 })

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

/**
 * The firelight on the wall (#451). Everything is drawn once: the document shows the wall with
 * dim edge light, a second copy with bright edge light lies exactly on it and scrolls with it,
 * and two warm glows stay fixed to the window, where the fireplace is. They lie behind all page
 * content (`z-index: -1` in the root stacking context), so cards, sheets, plates and the felt
 * header stay unlit.
 *
 * Only the opacity of these three layers changes. The firelight signal is computed ahead as
 * opacity keyframes and played as Web Animations, which the browser runs on its compositor:
 * neither the page nor the wall is restyled, laid out or repainted while the fire flickers,
 * and scrolling never waits for script. Under reduced motion the light rests at the
 * experiment's resting level. Forced colours hide the light.
 */
function StoneFirelight() {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true })
  const edges = useRef<HTMLDivElement>(null)
  const glow = useRef<HTMLDivElement>(null)
  const ember = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const layers = [edges.current!, glow.current!, ember.current!]
    if (reduced || typeof layers[0].animate !== 'function') return
    const model = createFirelightModel(), shimmer = createShimmer()
    let time = 0, stopped = false
    let running: Animation[] = []
    const play = () => {
      const frames: Keyframe[][] = [[], [], []]
      for (let i = 0; i <= SEGMENT_FRAMES; i++, time += FRAME_MS) {
        const light = stoneWallLight(model.sample(time), shimmer.sample(time))
        frames[0].push({ opacity: light.edge }); frames[1].push({ opacity: light.a }); frames[2].push({ opacity: light.b })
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
  return createPortal(
    <Box aria-hidden="true" data-stone-firelight="" sx={{ display: 'contents', '@media (forced-colors: active)': { display: 'none' } }}>
      <Box ref={edges} data-firelight-edges="" sx={theme => ({ ...layer, position: 'absolute', opacity: RESTING.edge,
        background: wall(theme.palette.stone, wallImages(theme.palette.stone).bright) })} />
      <Box ref={glow} data-firelight-glow="" sx={theme => ({ ...layer, opacity: RESTING.a,
        background: `radial-gradient(ellipse at 100% 85%, ${theme.palette.stone.fireGlow}, transparent 78%)` })} />
      <Box ref={ember} data-firelight-glow="" sx={theme => ({ ...layer, opacity: RESTING.b,
        background: `radial-gradient(ellipse at 85% 100%, ${theme.palette.stone.emberGlow}, transparent 85%)` })} />
    </Box>,
    document.body,
  )
}
