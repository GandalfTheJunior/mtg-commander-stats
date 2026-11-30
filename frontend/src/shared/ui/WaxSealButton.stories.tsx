import type { Meta, StoryObj } from '@storybook/react-vite'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { fn } from 'storybook/test'
import { WaxSealButton } from './WaxSealButton'

/**
 * Icon-only wax-seal button candidate for the game editor actions (#387).
 * Not approved for production; adoption in the game editor is #388.
 * The seal has no visible text: `label` is its accessible name.
 */
const meta = {
  title: 'Experiments/Wax seal button',
  component: WaxSealButton,
  tags: ['experiment'],
  args: { onClick: fn(), symbol: 'addPlayer', label: 'Spieler hinzufügen' },
} satisfies Meta<typeof WaxSealButton>

export default meta
type Story = StoryObj<typeof meta>

export const AddPlayer: Story = {}

export const AddPlayerDisabled: Story = { args: { disabled: true } }

export const Save: Story = { args: { symbol: 'save', label: 'Spiel speichern' } }

export const SaveDisabled: Story = { args: { symbol: 'save', label: 'Spiel speichern', disabled: true } }

/** While saving, the caller switches the accessible name. Under reduced motion the arc becomes a static dotted ring. */
export const SaveBusy: Story = { args: { symbol: 'save', label: 'Spiel wird gespeichert…', busy: true } }

/** Both seals side by side on the dark page, at the two candidate sizes, laid out like the approved #388 action bar. */
export const SideBySide: Story = {
  render: args => <Box sx={{ display: 'grid', gap: 4, maxWidth: 343 }}>
    {[64, 88].map(size => <Box key={size}>
      <Typography variant="overline" component="p" sx={{ color: 'text.secondary' }}>About {size}px</Typography>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 2, pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
        <WaxSealButton {...args} symbol="addPlayer" label="Spieler hinzufügen" size={size} />
        <WaxSealButton {...args} symbol="save" label="Spiel speichern" size={size} />
      </Box>
    </Box>)}
  </Box>,
}
