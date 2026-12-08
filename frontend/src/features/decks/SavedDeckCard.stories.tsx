import type { Meta, StoryObj } from '@storybook/react-vite'
import Box from '@mui/material/Box'
import { fn } from 'storybook/test'
import type { Deck } from './api'
import SavedDeckCard from './SavedDeckCard'
import { savedCommander } from '../../test/commanderFixtures'

const uid = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12, '0')}`

// Saved artwork stays null: stories make no external requests, so the card shows its no-artwork fallback.
const deck = (overrides: Partial<Deck> = {}): Deck => ({
  id: uid(101), name: 'Praetors’ Council', commanders: [savedCommander('Atraxa, Praetors’ Voice', ['W', 'U', 'B', 'G'])],
  colorIdentity: ['W', 'U', 'B', 'G'], everUsed: true, archived: false, manaBoxUrl: 'https://manabox.app/decks/example', ...overrides,
})

type Props = { deck: Deck; readOnly: boolean; onOpen: () => void; onOpenArtwork: () => void }

// The card's props are a union of both variants; the story switches between them with one flag.
function DeckCards({ deck, readOnly, onOpen, onOpenArtwork }: Props) {
  return <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, maxWidth: 480 }}>
    {readOnly ? <SavedDeckCard deck={{ ...deck, manaBoxUrl: deck.manaBoxUrl ?? undefined }} readOnly />
      : <SavedDeckCard deck={deck} onOpen={onOpen} onOpenArtwork={onOpenArtwork} />}
  </Box>
}

/** Compact deck card (#201) on parchment without the rolled edge (#415), in its editable and read-only variants. */
const meta = {
  title: 'Components/SavedDeckCard',
  component: DeckCards,
  args: { deck: deck(), readOnly: false, onOpen: fn(), onOpenArtwork: fn() },
} satisfies Meta<typeof DeckCards>

export default meta
type Story = StoryObj<typeof meta>

export const Editable: Story = {}

export const Partners: Story = {
  args: { deck: deck({ name: 'Partner Pile', colorIdentity: ['U', 'R'],
    commanders: [savedCommander('Kraum, Ludevic’s Opus', ['U', 'R']), { ...savedCommander('Tymna the Weaver', ['W', 'B']), position: 2 }] }) },
}

export const PartnersWithCompanion: Story = {
  name: 'Partners with Companion',
  args: { deck: deck({ name: 'Partner Pile', colorIdentity: ['W', 'U', 'B', 'R'],
    commanders: [savedCommander('Kraum, Ludevic’s Opus', ['U', 'R']), { ...savedCommander('Tymna the Weaver', ['W', 'B']), position: 2 }],
    companion: { ...savedCommander('Obosh, the Preypiercer', ['B', 'R']), oracleId: uid(410) } }) },
}

export const ReadOnly: Story = { name: 'Read-only (member decks)', args: { readOnly: true } }

export const LongNamesWithoutManaBox: Story = {
  name: 'Long names, no ManaBox link',
  args: { deck: deck({ name: 'Ein außerordentlich langer Deckname, der umbrechen muss', manaBoxUrl: null,
    commanders: [savedCommander('Asmoranomardicadaistinaculdacar', ['B', 'R'])], colorIdentity: ['B', 'R'] }) },
}
