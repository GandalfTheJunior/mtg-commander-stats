import type { Meta, StoryObj } from '@storybook/react-vite'
import Box from '@mui/material/Box'
import { MemoryRouter } from 'react-router'
import { fn } from 'storybook/test'
import { SEAL_COMPACT, SEAL_PROMINENT, WaxSealButton, WaxSealLink } from './WaxSealButton'

/**
 * Wax-seal button (#387): icon-only in the game editor at 88px (#388), captioned in the
 * invitation dialog (#456) and on the selected entry actions (#471). `label` is always
 * the accessible name; a caption is visual only.
 */
const meta = {
  title: 'Components/WaxSealButton',
  component: WaxSealButton,
  args: { onClick: fn(), symbol: 'addPlayer', label: 'Spieler hinzufügen', size: 88 },
} satisfies Meta<typeof WaxSealButton>

export default meta
type Story = StoryObj<typeof meta>

export const AddPlayer: Story = {}

export const AddPlayerDisabled: Story = { args: { disabled: true } }

export const Save: Story = { args: { symbol: 'save', label: 'Spiel speichern' } }

export const SaveDisabled: Story = { args: { symbol: 'save', label: 'Spiel speichern', disabled: true } }

/** While saving, the caller switches the accessible name. Under reduced motion the arc becomes a static dotted ring. */
export const SaveBusy: Story = { args: { symbol: 'save', label: 'Spiel wird gespeichert…', busy: true } }

/** Both seals as in the game editor's action bar (#388): add player left, save right, below a divider. */
export const ActionBar: Story = {
  render: args => <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, px: 1, pt: 2, maxWidth: 343, borderTop: '1px solid', borderColor: 'divider' }}>
    <WaxSealButton {...args} symbol="addPlayer" label="Spieler hinzufügen" />
    <WaxSealButton {...args} symbol="save" label="Spiel speichern" />
  </Box>,
}

/** #471: the icon-only "+" seal of the playgroup and deck headings, at the compact size. */
export const Create: Story = { args: { symbol: 'create', label: 'Playgroup erstellen', size: SEAL_COMPACT } }

/** #471: the captioned entry seals at the prominent size, with the same relief per action on every route. */
export const EntryActions: Story = {
  render: args => <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2, justifyItems: 'center', maxWidth: 320 }}>
    <WaxSealButton {...args} symbol="addPlayer" label="Spieler einladen" caption="Spieler einladen" size={SEAL_PROMINENT} />
    <WaxSealButton {...args} symbol="quickProfile" label="Schnellprofil erstellen" caption="Schnellprofil erstellen" size={SEAL_PROMINENT} />
    <WaxSealButton {...args} symbol="create" label="Erstes Deck erstellen" caption="Erstes Deck erstellen" size={SEAL_PROMINENT} />
    <WaxSealButton {...args} symbol="repeatGame" label="Noch ein Spiel – gleiche Spieler" caption="Noch ein Spiel – gleiche Spieler" size={SEAL_PROMINENT} />
  </Box>,
}

/** #581: starting a running game from the editor's action bar; a candidate until the PO approves its look. */
export const StartGame: Story = { args: { symbol: 'play', label: 'Spiel starten', caption: 'Spiel starten' } }

/** #471: the invitation trigger stays focusable while its invitation is created. */
export const InviteBusy: Story = {
  args: { symbol: 'addPlayer', label: 'Spieler einladen', caption: 'Spieler einladen', size: SEAL_PROMINENT, busy: true, focusableWhileBusy: true },
}

/** #471: "Spiel erfassen" stays a real link; the card variant is compact and named after its playgroup. */
export const RecordGameLink: Story = {
  render: () => <MemoryRouter><Box sx={{ display: 'flex', gap: 4, alignItems: 'start' }}>
    <WaxSealLink to="/playgroups/demo/games/new" symbol="recordGame" label="Spiel erfassen" caption="Spiel erfassen" size={SEAL_PROMINENT} />
    <WaxSealLink to="/playgroups/demo/games/new" symbol="recordGame" label="Spiel erfassen: Friday Commander" caption="Spiel erfassen" size={SEAL_COMPACT} />
  </Box></MemoryRouter>,
}

/** #490: the main actions of the public sign-in, registration, invitation and claim pages. */
export const PublicPageActions: Story = {
  render: args => <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2, justifyItems: 'center', maxWidth: 320 }}>
    <WaxSealButton {...args} symbol="key" label="Anmelden" caption="Anmelden" size={SEAL_PROMINENT} />
    <WaxSealButton {...args} symbol="addPlayer" label="Konto erstellen" caption="Konto erstellen" size={SEAL_PROMINENT} />
    <WaxSealButton {...args} symbol="addPlayer" label="Playgroup beitreten" caption="Playgroup beitreten" size={SEAL_PROMINENT} />
    <WaxSealButton {...args} symbol="check" label="Profil übernehmen" caption="Profil übernehmen" size={SEAL_PROMINENT} />
  </Box>,
}
