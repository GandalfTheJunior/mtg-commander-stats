import type { Meta, StoryObj } from '@storybook/react-vite'
import { Box, Stack, Typography } from '@mui/material'
import { ThemeProvider } from '@mui/material/styles'
import { DeckArtwork, type DeckArtworkSource } from './DeckArtwork'
import { parchmentTheme } from '../../theme/theme'

// Saved artwork stays null: stories make no external requests, so each slot shows its no-artwork fallback.
const card = (name: string, position = 1) => ({ name, artCropUrl: null, oracleId: `oracle-${name}`, position })
const decks: { label: string; deck?: DeckArtworkSource }[] = [
  { label: 'Empty slot' },
  { label: 'One commander', deck: { commanders: [card('Atraxa, Praetors’ Voice')] } },
  { label: 'Partners', deck: { commanders: [card('Tymna the Weaver'), card('Thrasios, Triton Hero', 2)] } },
  { label: 'Partners + companion', deck: { commanders: [card('Kraum, Ludevic’s Opus'), card('Tevesh Szat, Doom of Fools', 2)], companion: card('Lutri, the Spellchaser') } },
]

const meta = {
  title: 'Components/DeckArtwork',
  component: DeckArtwork,
} satisfies Meta<typeof DeckArtwork>

export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {}
export const OneCommander: Story = { name: 'One commander', args: { deck: decks[1].deck } }
export const Partners: Story = { args: { deck: decks[2].deck } }
export const PartnersCompanion: Story = { name: 'Partners + companion', args: { deck: decks[3].deck } }

function Row() {
  return <Stack direction="row" useFlexGap sx={{ gap: 3, flexWrap: 'wrap' }}>
    {decks.map(({ label, deck }) => <Stack key={label} sx={{ gap: 1, alignItems: 'flex-start' }}>
      <DeckArtwork deck={deck} />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{label}</Typography>
    </Stack>)}
  </Stack>
}

/** The same tile on the dark app surface and inside the nested parchment theme. */
export const Surfaces: Story = {
  render: () => <Stack sx={{ gap: 3 }}>
    <Row />
    <ThemeProvider theme={parchmentTheme}>
      <Box sx={{ p: 2, borderRadius: 1, bgcolor: 'background.paper', color: 'text.primary' }}><Row /></Box>
    </ThemeProvider>
  </Stack>,
}
