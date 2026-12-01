import Box from '@mui/material/Box'
import walnut from './wood/walnut.webp'

/**
 * Still walnut table behind the game editor page (#392), approved for that page only.
 *
 * A fixed layer one step below the page content: it does not scroll, so the parchment
 * cards move over a resting table. `background-attachment: fixed` is avoided because
 * iOS Safari ignores it. The layer is decorative, takes no pointer or touch input and
 * is sized to the large viewport, so no gap appears when mobile toolbars collapse.
 * The app shell makes its own background transparent while this layer is present.
 */
export function WoodBackdrop() {
  return <Box aria-hidden="true" data-wood-backdrop="" sx={theme => ({
    position: 'fixed', top: 0, left: 0, width: '100%', height: '100vh', zIndex: -1, pointerEvents: 'none',
    '@supports (height: 100lvh)': { height: '100lvh' },
    // The wood base colour shows until the texture has loaded.
    background: `linear-gradient(${theme.palette.wood.glaze}, ${theme.palette.wood.glaze}), url("${walnut}") center / cover no-repeat ${theme.palette.wood.base}`,
  })} />
}
