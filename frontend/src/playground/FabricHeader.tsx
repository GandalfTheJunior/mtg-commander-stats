import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'

/**
 * Burgundy fabric app header with an embroidered cream wordmark: a design candidate,
 * not approved for production. It copies the app header's layout (wordmark left,
 * account button right) so the candidate can be compared with the current header.
 *
 * The cloth has one even colour; only its fine structure shows that it is fabric.
 * `twill` has fine diagonal ribs, `weave` a visible plain weave of crossing threads,
 * `felt` a fine, grainy wool surface. Drawn with CSS gradients and inline SVG noise;
 * no images. The wordmark imitates satin-stitch embroidery: fine diagonal threads
 * clipped to the letters, raised by a shadow. Colours are local to this experiment
 * until a palette entry is approved.
 */

export type FabricTexture = 'twill' | 'weave' | 'felt'

const fabric = {
  deep: '#1C0306',
  base: '#5A1422',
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
function noise(colour: string, frequency: string, octaves: number, seed: number, alpha: string, size = 240) {
  const [r, g, b] = rgb(colour)
  return `${svg(size, `<feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="${octaves}" seed="${seed}" stitchTiles="stitch"/>`
    + `<feColorMatrix values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  ${alpha}"/>`)} 0 0 / ${size}px ${size}px repeat`
}

/** Fibre grain shared by all cloths: tiny light and dark specks, no larger patches. */
const grain = (strength: number) => [
  noise('#ffffff', '0.9', 2, 3, `${0.5 * strength} 0 0 0 ${-0.24 * strength}`),
  noise(fabric.deep, '0.8', 2, 8, `0 0 0 ${-0.9 * strength} ${0.5 * strength}`),
]

const textures: Record<FabricTexture, string> = {
  twill: [
    ...grain(0.6),
    // Diagonal ribs: a lit crest and a shaded flank every 3px.
    'repeating-linear-gradient(-55deg, #ffffff0d 0 1px, transparent 1px 2px, #0000001f 2px 3px)',
  ].join(', '),
  weave: [
    ...grain(0.6),
    // Plain weave: warp and weft threads of 4px, each lit on one side, with dark gaps.
    'repeating-linear-gradient(0deg, #ffffff12 0 1.5px, transparent 1.5px 3px, #00000038 3px 4px)',
    'repeating-linear-gradient(90deg, #ffffff0c 0 1.5px, transparent 1.5px 3px, #0000002e 3px 4px)',
  ].join(', '),
  felt: [
    ...grain(1),
    // Matted wool: a second, slightly coarser grain.
    noise('#ffffff', '0.35', 3, 12, '0.35 0 0 0 -0.16'),
    noise(fabric.deep, '0.3', 3, 19, '0 0 0 -0.6 0.32'),
  ].join(', '),
}

/** Only a faint fall-off towards the lower edge; the colour stays even. */
const lighting = `linear-gradient(180deg, transparent 55%, ${fabric.deep}55)`

/** Satin-stitch threads clipped to the letters; plain cream text where clipping is unsupported. */
const embroidered = {
  color: fabric.thread,
  '@supports ((background-clip: text) or (-webkit-background-clip: text))': {
    color: 'transparent',
    // One thread per 2.6px: lit crest, body, shaded flank, then a thin gap between threads.
    background: `repeating-linear-gradient(125deg, ${fabric.threadLight} 0 0.7px, ${fabric.thread} 0.7px 1.5px, ${fabric.threadShade} 1.5px 2.1px, ${fabric.threadEdge} 2.1px 2.6px)`,
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    WebkitTextStroke: `0.6px ${fabric.threadEdge}`,
  },
  // Raised threads: a dark contact shadow below, a faint highlight above.
  filter: `drop-shadow(0 -0.5px 0 ${fabric.threadLight}66) drop-shadow(0 1.5px 0 ${fabric.deep}) drop-shadow(0 2px 3px #000a)`,
  fontWeight: 700,
  letterSpacing: '0.02em',
}

export function FabricHeader({ texture = 'twill', username = 'gandalf' }: {
  texture?: FabricTexture
  username?: string
}) {
  return <Box component="header" data-fabric-header={texture} sx={{
    position: 'relative', m: 0, p: 2, color: fabric.thread,
    background: `${textures[texture]}, ${lighting}`, backgroundColor: fabric.base,
    // The cloth lies over the page and casts a soft shadow onto it.
    boxShadow: `0 1px 0 ${fabric.deep}, 0 4px 10px #000a`, zIndex: 1,
  }}>
    <Stack direction="row" useFlexGap sx={{ maxWidth: 1024, mx: 'auto', gap: 2, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography component="h1" variant="wordmark" sx={{ ...embroidered, fontSize: { xs: '1.35rem', sm: '2rem' }, overflowWrap: 'anywhere' }}>MTG Commander Stats</Typography>
      <Button color="inherit" aria-haspopup="menu"
        sx={{ ml: 'auto', maxWidth: '60%', overflowWrap: 'anywhere', textAlign: 'right', minHeight: 48, color: fabric.thread,
          textShadow: `0 1px 2px ${fabric.deep}`, '&:hover': { bgcolor: '#ffffff14' },
          '&.Mui-focusVisible, &:focus-visible': { outline: `3px solid ${fabric.thread}`, outlineOffset: 2 } }}>
        {username}
      </Button>
    </Stack>
  </Box>
}
