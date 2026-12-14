import { Box } from '@mui/material'
import { CommanderArtwork } from './CommanderArtwork'

type Artwork = { name: string; artCropUrl: string | null }

/** Structural deck shape, so any feature's deck or deck summary can be shown without a mapping. */
export type DeckArtworkSource = {
  commanders: (Artwork & { oracleId: string; position: number })[]
  companion?: Artwork | null
}

const sizes = {
  regular: { width: 52, height: 64, badge: 24 },
  // The compact statistics rows (#496).
  small: { width: 40, height: 50, badge: 18 },
}

/**
 * Read-only saved artwork in one fixed portrait tile (#382): one Commander fills it, partners
 * share it in two vertical halves (each showing the middle of its art), and a genuine Companion
 * sits as a round badge on the lower-right corner. The tile never widens, so the text column
 * keeps the same width for every deck.
 *
 * Decorative (`aria-hidden`): the surrounding text must name the commanders and companion.
 * It reads its surface colours from the theme, so it fits dark surfaces and nested themes
 * such as the parchment player cards alike. `size="small"` reduces the tile to 40×50px.
 */
export function DeckArtwork({ deck, size = 'regular' }: { deck?: DeckArtworkSource; size?: keyof typeof sizes }) {
  const { width, height, badge } = sizes[size]
  const tile = { position: 'relative', width, height, flexShrink: 0 } as const
  const frame = { position: 'absolute', inset: 0, display: 'flex', borderRadius: '6px', overflow: 'hidden', bgcolor: 'background.raised', border: '1px solid', borderColor: 'divider' } as const
  if (!deck) return <Box aria-hidden="true" sx={tile}><Box sx={frame} /></Box>
  return <Box aria-hidden="true" sx={tile}>
    <Box sx={frame}>
      {/* A 2px line in the surface colour separates partners; object-fit centres each half. */}
      {deck.commanders.slice(0, 2).map((commander, index) => <Box key={`${commander.oracleId}:${commander.position}`}
        sx={{ flex: 1, minWidth: 0, ...(index > 0 && { borderLeft: '2px solid', borderColor: 'background.paper' }) }}>
        <CommanderArtwork commander={commander} compact />
      </Box>)}
    </Box>
    {deck.companion && <Box sx={{ position: 'absolute', right: -6, bottom: -6, width: badge, height: badge, borderRadius: '50%', overflow: 'hidden',
      border: '2px solid', borderColor: 'background.paper', bgcolor: 'background.raised', boxShadow: '0 1px 2px rgb(0 0 0 / .3)',
      '& [role="img"]:not(img)': { p: 0, fontSize: 0 } }}>
      <CommanderArtwork commander={deck.companion} compact />
    </Box>}
  </Box>
}
