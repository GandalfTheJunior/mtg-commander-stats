import Box from '@mui/material/Box'
import GlobalStyles from '@mui/material/GlobalStyles'
import currentTile from '../../features/games/wood/walnut-tile.webp'
import wornWalnut from './worn-walnut.webp'

export type WoodTableVariant = 'current' | 'worn' | 'worn-lit'

// `current` keeps the production scale: the mirrored tile is at least as wide as the
// window and each half at least one large viewport tall. The worn texture is
// periodic, so it repeats downwards without a mirrored copy and needs no height
// rule; it is drawn at least 1200 CSS pixels wide (about 1.7 texture pixels per CSS
// pixel on a phone), which keeps the grain sharper and closer to a real table's scale.
const CURRENT = 'max(100vw, 200vh)'
const CURRENT_LVH = 'max(100vw, 200lvh)'
const WORN = 'max(100vw, 1200px)'

/**
 * Table-top study for the game editor backdrop; not approved for production.
 *
 * `current` reproduces the production walnut tile, `worn` swaps in the lightly
 * worn walnut with knots, and `worn-lit` adds a soft lamp light: a warm pool near
 * the top of the window and a darker falloff towards its edges. The light is a
 * fixed layer between the wood and the content, so it stays put while the table
 * scrolls underneath, like a lamp hanging over it.
 */
export function WoodTableStudy({ variant }: { variant: WoodTableVariant }) {
  const current = variant === 'current'
  const texture = current ? currentTile : wornWalnut
  return <>
    <GlobalStyles styles={theme => {
      const glaze = `linear-gradient(${theme.palette.wood.glaze}, ${theme.palette.wood.glaze})`
      const wood = (size: string) => `${glaze}, url("${texture}") center top / ${size} repeat-y ${theme.palette.wood.base}`
      return {
        ':root': {
          backgroundColor: theme.palette.wood.base,
          background: wood(current ? CURRENT : WORN),
          ...(current && { '@supports (height: 100lvh)': { background: wood(CURRENT_LVH) } }),
        },
      }
    }} />
    {variant === 'worn-lit' && <Box aria-hidden="true" data-wood-light="" sx={{
      position: 'fixed', inset: 0, zIndex: -1, pointerEvents: 'none',
      background: [
        'radial-gradient(ellipse 75% 55% at 50% 22%, #FFC98A0A, #FFC98A00 70%)',
        'radial-gradient(ellipse 95% 85% at 50% 35%, #0A050300 45%, #0A050373 100%)',
      ].join(', '),
    }} />}
  </>
}
