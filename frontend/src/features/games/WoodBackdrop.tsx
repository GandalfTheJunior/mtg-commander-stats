import Box from '@mui/material/Box'
import GlobalStyles from '@mui/material/GlobalStyles'
import walnut from './wood/walnut.webp'

// The layer overhangs the viewport so it still covers the area behind Safari's
// translucent toolbars and while those toolbars collapse or expand.
const OVERHANG = '20vh'

/**
 * Still walnut table behind the game editor page (#392), approved for that page only.
 *
 * A fixed layer one step below the page content: it does not scroll, so the parchment
 * cards move over a resting table. `background-attachment: fixed` is avoided because
 * iOS Safari ignores it. The layer is decorative and takes no pointer or touch input.
 * The app shell makes its own background transparent while this layer is present, and
 * the document background takes the wood base colour, which Safari uses for the status
 * bar, toolbar and overscroll areas instead of the legacy light page colour.
 */
export function WoodBackdrop() {
  return <>
    <GlobalStyles styles={theme => ({ ':root': { backgroundColor: theme.palette.wood.base } })} />
    <Box aria-hidden="true" data-wood-backdrop="" sx={theme => ({
      position: 'fixed', top: `-${OVERHANG}`, left: 0, width: '100%', height: `calc(100vh + 2 * ${OVERHANG})`,
      zIndex: -1, pointerEvents: 'none',
      '@supports (height: 100lvh)': { height: `calc(100lvh + 2 * ${OVERHANG})` },
      // The wood base colour shows until the texture has loaded.
      background: `linear-gradient(${theme.palette.wood.glaze}, ${theme.palette.wood.glaze}), url("${walnut}") center / cover no-repeat ${theme.palette.wood.base}`,
    })} />
  </>
}
