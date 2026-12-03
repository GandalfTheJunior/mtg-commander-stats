import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'

/**
 * Burgundy velvet app header with an embroidered cream wordmark: a design candidate,
 * not approved for production. It copies the app header's layout (wordmark left,
 * account button right) so the candidate can be compared with the current header.
 *
 * The velvet is drawn with CSS gradients and inline SVG noise; no images. `crushed`
 * imitates crushed velvet (irregular light and dark patches), `smooth` an evenly
 * brushed velvet with a fine vertical pile. The wordmark imitates satin-stitch
 * embroidery: fine diagonal threads clipped to the letters, raised by a shadow.
 * Colours are local to this experiment until a palette entry is approved.
 */

export type VelvetTexture = 'crushed' | 'smooth'

const velvet = {
  deep: '#1C0306',
  base: '#4A0B17',
  light: '#6E1A2A',
  sheen: '#A83A50',
  thread: '#F4EBDF',
  threadLight: '#FFF9F0',
  threadShade: '#D9C8AF',
  threadEdge: '#BFAA8C',
}

const rgb = (hex: string) => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3))

const svg = (size: number, filter: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><filter id="f" x="0" y="0" width="100%" height="100%">${filter}</filter><rect width="100%" height="100%" filter="url(#f)"/></svg>`,
  )}")`

/** Noise in one colour; `alpha` maps the noise to opacity as `a·noise + b`. */
function noise(colour: string, frequency: string, octaves: number, seed: number, alpha: string, size = 320) {
  const [r, g, b] = rgb(colour)
  return `${svg(size, `<feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="${octaves}" seed="${seed}" stitchTiles="stitch"/>`
    + `<feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  ${alpha}"/>`)} 0 0 / ${size}px ${size}px repeat`
}

const textures: Record<VelvetTexture, string> = {
  crushed: [
    // Fine pile: tiny light and dark specks everywhere.
    noise(velvet.sheen, '0.9', 2, 3, '0.7 0 0 0 -0.32'),
    noise(velvet.deep, '0.75', 2, 8, '0 0 0 -1 0.62'),
    // Crushed patches: light where the pile catches the light, dark where it is pressed down.
    noise(velvet.sheen, '0.014 0.03', 5, 14, '2.2 0 0 0 -1.15', 480),
    noise(velvet.deep, '0.018 0.035', 5, 21, '0 0 0 -2.8 1.55', 480),
  ].join(', '),
  smooth: [
    // Vertical pile: high frequency across, very low along the threads.
    noise(velvet.sheen, '0.6 0.02', 2, 5, '0.6 0 0 0 -0.26'),
    noise(velvet.deep, '0.5 0.015', 2, 9, '0 0 0 -0.8 0.45'),
    noise(velvet.sheen, '0.005 0.012', 3, 17, '1.2 0 0 0 -0.5', 480),
  ].join(', '),
}

/** Light falls from the upper left; the lower edge rolls away into shadow like a hem. */
const lighting = [
  `radial-gradient(90% 160% at 12% -20%, ${velvet.sheen}33, transparent 60%)`,
  `linear-gradient(180deg, transparent 65%, ${velvet.deep}cc)`,
  `linear-gradient(100deg, ${velvet.base}, ${velvet.light} 35%, ${velvet.base} 70%, ${velvet.deep})`,
].join(', ')

/** Satin-stitch threads clipped to the letters; plain cream text where clipping is unsupported. */
const embroidered = {
  color: velvet.thread,
  '@supports ((background-clip: text) or (-webkit-background-clip: text))': {
    color: 'transparent',
    // One thread per 2.6px: lit crest, body, shaded flank, then a thin gap between threads.
    background: `repeating-linear-gradient(125deg, ${velvet.threadLight} 0 0.7px, ${velvet.thread} 0.7px 1.5px, ${velvet.threadShade} 1.5px 2.1px, ${velvet.threadEdge} 2.1px 2.6px)`,
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    WebkitTextStroke: `0.6px ${velvet.threadEdge}`,
  },
  // Raised threads: a dark contact shadow below, a faint highlight above.
  filter: `drop-shadow(0 -0.5px 0 ${velvet.threadLight}66) drop-shadow(0 1.5px 0 ${velvet.deep}) drop-shadow(0 2px 3px #000a)`,
  fontWeight: 700,
  letterSpacing: '0.02em',
}

export function VelvetHeader({ texture = 'crushed', hem = true, username = 'gandalf' }: {
  texture?: VelvetTexture
  /** Cream running stitch along the lower edge. */
  hem?: boolean
  username?: string
}) {
  return <Box component="header" data-velvet-header={texture} sx={{
    position: 'relative', m: 0, p: 2, pb: hem ? 2.5 : 2, color: velvet.thread,
    background: `${textures[texture]}, ${lighting}`, backgroundColor: velvet.base,
    // The cloth lies over the page and casts a soft shadow onto it.
    boxShadow: `0 1px 0 ${velvet.deep}, 0 4px 10px #000a`, zIndex: 1,
    '&::after': hem ? {
      content: '""', position: 'absolute', left: 0, right: 0, bottom: 7, height: '2px', pointerEvents: 'none',
      background: `repeating-linear-gradient(90deg, ${velvet.threadShade} 0 7px, transparent 7px 11px)`,
      filter: `drop-shadow(0 1px 0 ${velvet.deep})`, opacity: 0.8,
    } : undefined,
  }}>
    <Stack direction="row" useFlexGap sx={{ maxWidth: 1024, mx: 'auto', gap: 2, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography component="h1" variant="wordmark" sx={{ ...embroidered, fontSize: { xs: '1.35rem', sm: '2rem' }, overflowWrap: 'anywhere' }}>MTG Commander Stats</Typography>
      <Button color="inherit" aria-haspopup="menu"
        sx={{ ml: 'auto', maxWidth: '60%', overflowWrap: 'anywhere', textAlign: 'right', minHeight: 48, color: velvet.thread,
          textShadow: `0 1px 2px ${velvet.deep}`, '&:hover': { bgcolor: '#ffffff14' },
          '&.Mui-focusVisible, &:focus-visible': { outline: `3px solid ${velvet.thread}`, outlineOffset: 2 } }}>
        {username}
      </Button>
    </Stack>
  </Box>
}
