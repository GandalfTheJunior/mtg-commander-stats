import type { Meta, StoryObj } from '@storybook/react-vite'
import Box from '@mui/material/Box'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { fn } from 'storybook/test'
import { MarblePlaque } from './MarblePlaque'
import { engraved, plaqueDateField, plaqueSwitch, plaqueSwitchRow, plaqueToggles } from './marblePlaqueSx'
import walnut from '../../features/games/wood/walnut-tile.webp'

/**
 * Cream marble plaques with gold veins (#395) for the game editor's date and outcome sections,
 * on the walnut table (#392). The stories rebuild the editor's two sections with the same
 * controls and styles; the editor itself owns the state, validation and accessibility wiring.
 */
type Props = {
  date: string
  dateError?: string
  result: 'WIN' | 'DRAW' | 'ALTERNATE'
  disabled?: boolean
  onChange?: () => void
}

function EditorPlaques({ date, dateError, result, disabled = false, onChange }: Props) {
  const described = [dateError ? 'story-date-helper-text' : '', !date ? 'story-date-unknown' : ''].filter(Boolean).join(' ') || undefined
  return <Box sx={{ display: 'grid', gap: 2 }}>
    <MarblePlaque>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Typography component="label" htmlFor="story-date" sx={theme => ({ ...engraved(theme), fontSize: '1.2rem' })}>Spieldatum</Typography>
        <Box sx={{ textAlign: 'right' }}>
          <TextField id="story-date" type="date" size="small" value={date} disabled={disabled} error={Boolean(dateError)} helperText={dateError}
            slotProps={{ htmlInput: { 'aria-describedby': described } }} onChange={onChange} sx={[{ width: 180 }, plaqueDateField]} />
          {!date && <Typography id="story-date-unknown" variant="body2" sx={{ color: 'marble.engraving', fontWeight: 600, mt: 0.5 }}>Spieldatum unbekannt</Typography>}
        </Box>
      </Box>
    </MarblePlaque>
    <MarblePlaque>
      <Box component="fieldset" sx={{ p: 0, m: 0, border: 'none', display: 'grid', gap: 1.5, minWidth: 0 }}>
        <Typography component="legend" sx={theme => ({ ...engraved(theme), fontSize: '1.2rem', float: 'left', mb: 1.5, p: 0 })}>Spielausgang</Typography>
        <ToggleButtonGroup exclusive fullWidth value={result === 'DRAW' ? 'DRAW' : 'WIN'} disabled={disabled} aria-label="Spielausgang" onChange={onChange}
          sx={[plaqueToggles, { clear: 'both', '& .MuiToggleButton-root': { minHeight: 48, px: 1, textTransform: 'none', fontWeight: 600 } }]}>
          <ToggleButton value="WIN">Sieg</ToggleButton>
          <ToggleButton value="DRAW">Unentschieden</ToggleButton>
        </ToggleButtonGroup>
        {result !== 'DRAW' && <FormControlLabel labelPlacement="start" label="Alternative Siegbedingung" disabled={disabled}
          sx={[{ m: 0, justifyContent: 'space-between', pt: 1 }, plaqueSwitchRow]}
          control={<Switch checked={result === 'ALTERNATE'} onChange={onChange} sx={plaqueSwitch} />} />}
      </Box>
    </MarblePlaque>
  </Box>
}

const table = `linear-gradient(#160b0814, #160b0814), url("${walnut}") center top / max(100vw, 200vh) repeat-y #46281c`

const meta = {
  title: 'Components/MarblePlaque',
  component: EditorPlaques,
  parameters: { surface: false },
  decorators: [Story => <Box lang="de" sx={{ minHeight: '100vh', background: table, p: 2, boxSizing: 'border-box' }}>
    <Box sx={{ maxWidth: 720, mx: 'auto' }}><Story /></Box>
  </Box>],
  args: { date: '2026-12-01', result: 'WIN', onChange: fn() },
  argTypes: { result: { control: 'inline-radio', options: ['WIN', 'DRAW', 'ALTERNATE'] } },
} satisfies Meta<typeof EditorPlaques>

export default meta
type Story = StoryObj<typeof meta>

export const Win: Story = {}

export const Draw: Story = { args: { result: 'DRAW' } }

export const AlternateWin: Story = { args: { result: 'ALTERNATE' } }

export const NoDate: Story = { args: { date: '' } }

export const DateError: Story = { args: { dateError: 'Das Spieldatum darf nicht in der Zukunft liegen.' } }

/** While the game is being saved, every control is disabled but stays legible. */
export const Disabled: Story = { args: { disabled: true, result: 'ALTERNATE' } }
