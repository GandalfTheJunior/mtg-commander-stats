import Box from '@mui/material/Box'
import GlobalStyles from '@mui/material/GlobalStyles'
import walnutTile from './wood/walnut-tile.webp'

// Variant: the table scrolls with the page. The tile is the walnut texture stacked on
// its vertically mirrored copy, so it repeats downwards without a visible seam. Each half
// is at least one viewport tall (as in the still variant) and at least as wide as the window.
const TILE = 'max(100vw, 200vh)'
const TILE_LVH = 'max(100vw, 200lvh)'

/**
 * Walnut table behind the game editor page (#392), approved for that page only.
 *
 * The texture is the document (`:root`) background, so it scrolls with the content,
 * covers the whole page height and the overscroll areas, and Safari tints its status bar
 * and toolbar areas with the wood base colour instead of the legacy light page colour.
 * The empty marker element lets the app shell drop its own background while this page
 * is shown; the styles are removed again when the page unmounts.
 */
export function WoodBackdrop() {
  return <>
    <GlobalStyles styles={theme => {
      const glaze = `linear-gradient(${theme.palette.wood.glaze}, ${theme.palette.wood.glaze})`
      const wood = (size: string) => `${glaze}, url("${walnutTile}") center top / ${size} repeat-y ${theme.palette.wood.base}`
      return {
        ':root': {
          backgroundColor: theme.palette.wood.base,
          background: wood(TILE),
          '@supports (height: 100lvh)': { background: wood(TILE_LVH) },
        },
      }
    }} />
    <Box aria-hidden="true" data-page-backdrop="" data-wood-backdrop="" sx={{ display: 'none' }} />
  </>
}
