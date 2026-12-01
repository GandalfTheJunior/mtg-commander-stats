import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import Box from '@mui/material/Box'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { MarblePlaque } from './MarblePlaque'
import { engravedFor, marbles, plaqueDateField, plaqueSwitchFor, plaqueTogglesFor, type MarbleTone } from './marblePlaqueStyle'
import walnut from '../../features/games/wood/walnut-tile.webp'

/**
 * Marble plaque trial for the game editor's "Spieldatum" and "Spielausgang" tiles; not
 * approved for production. Shown on the walnut table with the editor's controls, in the
 * three candidate stones after the PO's references; the PO chose cream with gold veins.
 */
const table = `linear-gradient(#160b0814, #160b0814), url("${walnut}") center top / max(100vw, 200vh) repeat-y #46281c`

function EditorTiles({ tone }: { tone: MarbleTone }) {
  const m = marbles[tone], engraved = engravedFor(m)
  const [date, setDate] = useState('2026-12-01')
  const [result, setResult] = useState<'WIN' | 'DRAW'>('WIN')
  const [alternate, setAlternate] = useState(false)
  return <Box sx={{ display: 'grid', gap: 2 }}>
    <MarblePlaque tone={tone}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Typography component="label" htmlFor={`date-${tone}`} sx={{ ...engraved, fontSize: '1.2rem' }}>Spieldatum</Typography>
        <TextField id={`date-${tone}`} type="date" size="small" value={date} onChange={event => setDate(event.target.value)} sx={{ width: 180, ...plaqueDateField }} />
      </Box>
    </MarblePlaque>
    <MarblePlaque tone={tone}>
      <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, display: 'grid', gap: 1.5, minWidth: 0 }}>
        <Typography component="legend" sx={{ ...engraved, fontSize: '1.2rem', mb: 1.5, p: 0, float: 'left' }}>Spielausgang</Typography>
        <ToggleButtonGroup exclusive fullWidth value={result} aria-label="Spielausgang"
          sx={[plaqueTogglesFor(m), { clear: 'both', '& .MuiToggleButton-root': { minHeight: 48, px: 1, textTransform: 'none', fontWeight: 600 } }]}
          onChange={(_event, value: 'WIN' | 'DRAW' | null) => { if (value) setResult(value) }}>
          <ToggleButton value="WIN">Sieg</ToggleButton>
          <ToggleButton value="DRAW">Unentschieden</ToggleButton>
        </ToggleButtonGroup>
        {result === 'WIN' && <FormControlLabel labelPlacement="start" label="Alternative Siegbedingung"
          sx={{ m: 0, justifyContent: 'space-between', pt: 1, borderTop: `1px solid ${m.groove}`, boxShadow: `inset 0 1px 0 ${m.highlight}`,
            '& .MuiFormControlLabel-label': { ...engraved, fontSize: '1rem' } }}
          control={<Switch checked={alternate} onChange={event => setAlternate(event.target.checked)} sx={plaqueSwitchFor(m)} />} />}
      </Box>
    </MarblePlaque>
  </Box>
}

const meta = {
  title: 'Experiments/Marble plaque',
  component: EditorTiles,
  tags: ['experiment'],
  parameters: { surface: false },
  decorators: [Story => <Box lang="de" sx={{ minHeight: '100vh', background: table, p: 2, boxSizing: 'border-box' }}>
    <Box sx={{ maxWidth: 720, mx: 'auto' }}><Story /></Box>
  </Box>],
  args: { tone: 'cream' },
  argTypes: { tone: { control: 'inline-radio', options: ['white', 'cream', 'greige'] } },
} satisfies Meta<typeof EditorTiles>

export default meta
type Story = StoryObj<typeof meta>

/** Cream stone with gold veins (reference 2); the PO's choice, used in the app trial. */
export const Cream: Story = {}

/** The three candidate stones one above the other. */
export const Tones: Story = {
  render: () => <Box sx={{ display: 'grid', gap: 4 }}>
    {(['white', 'cream', 'greige'] as const).map(tone => <Box key={tone}>
      <Typography variant="overline" component="p" sx={{ color: '#F4EBDF', mb: 1 }}>{{ white: 'White with grey veins', cream: 'Cream with gold veins', greige: 'Greige' }[tone]}</Typography>
      <EditorTiles tone={tone} />
    </Box>)}
  </Box>,
}
