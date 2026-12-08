import Box from '@mui/material/Box'
import GlobalStyles from '@mui/material/GlobalStyles'
import type { Stone } from '../../theme/theme'
import { stoneWallImage } from './stoneWall'

// The stones keep the experiment's scale: the tile is as wide as the window, but never
// narrower than 760px, so phones show a centered crop of massive blocks.
const TILE_WIDTH = 'max(100vw, 760px)'

let cached: { stone: Stone; image: string } | undefined
const wallImage = (stone: Stone) => {
  if (cached?.stone !== stone) cached = { stone, image: stoneWallImage(stone) }
  return cached.image
}

/**
 * Stone wall behind the dashboard, the playgroups list and a group's Overview and Statistics
 * tabs (#421), approved for those screens only.
 *
 * Like the wood table (#392), the wall is the document (`:root`) background: it scrolls with
 * the content, repeats downwards without a seam for any page height and fills Safari's bar and
 * overscroll areas. An even glaze darkens the whole wall. The empty marker element lets the
 * app shell drop its own background while such a page is shown; the styles are removed again
 * when the page unmounts.
 */
export function StoneBackdrop() {
  return <>
    <GlobalStyles styles={theme => {
      const { stone } = theme.palette
      const glaze = `linear-gradient(${stone.glaze}, ${stone.glaze})`
      return {
        ':root': {
          backgroundColor: stone.joint,
          background: `${glaze}, ${wallImage(stone)} center top / ${TILE_WIDTH} auto repeat-y ${stone.joint}`,
        },
      }
    }} />
    <Box aria-hidden="true" data-page-backdrop="" data-stone-backdrop="" sx={{ display: 'none' }} />
  </>
}
