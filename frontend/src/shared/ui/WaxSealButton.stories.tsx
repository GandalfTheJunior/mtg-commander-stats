import type { Meta, StoryObj } from '@storybook/react-vite'
import Box from '@mui/material/Box'
import { fn } from 'storybook/test'
import { WaxSealButton } from './WaxSealButton'

/**
 * Icon-only wax-seal button (#387), approved only for the game editor's add-player
 * and save actions at 88px (#388). The seal has no visible text: `label` is its
 * accessible name.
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
