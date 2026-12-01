import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import Box from '@mui/material/Box'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { GoldPlaque, type PlaqueShape } from './GoldPlaque'
import { engravedFor, golds, type GoldTone } from './goldPlaqueStyle'
import walnut from './mana-walnut.webp'

/**
 * Gold plaque experiment for the game editor's "Spieldatum" and "Spielausgang" tiles;
 * not approved for production. Shown on the walnut table of #392 with the same
 * controls as the editor. Headings are engraved; controls sit in dark recessed wells
 * so they stay clearly tappable, and the selected outcome is raised and underlined.
 */
const table = `linear-gradient(#160b0814, #160b0814), url("${walnut}") center / cover no-repeat #46281c`

// A dark well cut into the plate, holding a control with cream text.
const well = {
  bgcolor: '#2A1D0Ce6',
  boxShadow: 'inset 0 2px 3px #000a, 0 1px 0 #f3dda480',
  color: '#F4EBDF',
}

const focus = { outline: '3px solid #2A1D0C', outlineOffset: 2 }

const dateField = {
  width: 180,
  '& .MuiOutlinedInput-root': { ...well, borderRadius: '6px', '& fieldset': { border: 0 }, '&.Mui-focused': focus },
  '& input': { minHeight: 32, color: '#F4EBDF', colorScheme: 'dark' },
}

const togglesFor = (gold: (typeof golds)[GoldTone]) => ({
  ...well, borderRadius: '8px', p: '3px', gap: '3px',
  '& .MuiToggleButton-root': {
    minHeight: 46, px: 1, border: 0, borderRadius: '6px !important', textTransform: 'none', fontWeight: 600,
    color: '#F4EBDF', '&:hover': { bgcolor: '#ffffff14' }, '&.Mui-focusVisible': focus,
  },
  // Selected: a raised, polished gold key with engraved text and an underline (not colour alone).
  '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': {
    color: gold.engraving, textDecoration: 'underline', textUnderlineOffset: '0.25em',
    background: `linear-gradient(110deg, ${gold.highlight}, ${gold.light} 55%, ${gold.mid})`,
    boxShadow: `0 1px 2px #000a, inset 0 1px 0 #fff8`,
    textShadow: `0 1px 0 ${gold.highlight}`,
  },
})

const switchFor = (gold: (typeof golds)[GoldTone]) => ({
  '& .MuiSwitch-track': { ...well, opacity: '1 !important' },
  '& .MuiSwitch-thumb': { bgcolor: gold.highlight, boxShadow: '0 1px 2px #000a' },
  '& .Mui-checked + .MuiSwitch-track': { bgcolor: `${gold.deep} !important` },
  '& .Mui-focusVisible .MuiSwitch-thumb': focus,
})

function EditorTiles({ shape, tone = 'brass' }: { shape: PlaqueShape; tone?: GoldTone }) {
  const gold = golds[tone], engraved = engravedFor(gold), toggles = togglesFor(gold), switchSx = switchFor(gold)
  const [date, setDate] = useState('2026-12-01')
  const [result, setResult] = useState<'WIN' | 'DRAW'>('WIN')
  const [alternate, setAlternate] = useState(false)
  return <Box sx={{ display: 'grid', gap: 2.5 }}>
    <GoldPlaque shape={shape} tone={tone}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Typography component="label" htmlFor={`date-${shape}-${tone}`} sx={{ ...engraved, fontSize: '1.2rem' }}>Spieldatum</Typography>
        <TextField id={`date-${shape}-${tone}`} type="date" size="small" value={date} onChange={event => setDate(event.target.value)} sx={dateField} />
      </Box>
    </GoldPlaque>
    <GoldPlaque shape={shape} tone={tone}>
      <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, display: 'grid', gap: 1.5, minWidth: 0 }}>
        <Typography component="legend" sx={{ ...engraved, fontSize: '1.2rem', mb: 1.5, p: 0, float: 'left' }}>Spielausgang</Typography>
        <ToggleButtonGroup exclusive fullWidth value={result} aria-label="Spielausgang" sx={{ ...toggles, clear: 'both' }}
          onChange={(_event, value: 'WIN' | 'DRAW' | null) => { if (value) setResult(value) }}>
          <ToggleButton value="WIN">Sieg</ToggleButton>
          <ToggleButton value="DRAW">Unentschieden</ToggleButton>
        </ToggleButtonGroup>
        {result === 'WIN' && <FormControlLabel labelPlacement="start" label="Alternative Siegbedingung"
          sx={{ m: 0, justifyContent: 'space-between', pt: 1, borderTop: `1px solid ${gold.deep}80`, boxShadow: `inset 0 1px 0 ${gold.highlight}66`,
            '& .MuiFormControlLabel-label': { ...engraved, fontSize: '1rem' } }}
          control={<Switch checked={alternate} onChange={event => setAlternate(event.target.checked)} sx={switchSx} />} />}
      </Box>
    </GoldPlaque>
  </Box>
}

const meta = {
  title: 'Experiments/Gold plaque',
  component: EditorTiles,
  tags: ['experiment'],
  parameters: { surface: false },
  decorators: [Story => <Box lang="de" sx={{ minHeight: '100vh', background: table, p: 2, boxSizing: 'border-box' }}>
    <Box sx={{ maxWidth: 720, mx: 'auto' }}><Story /></Box>
  </Box>],
  args: { shape: 'ornate', tone: 'brass' },
  argTypes: {
    shape: { control: 'inline-radio', options: ['riveted', 'ornate'] },
    tone: { control: 'inline-radio', options: ['brass', 'yellow', 'bronze'] },
  },
} satisfies Meta<typeof EditorTiles>

export default meta
type Story = StoryObj<typeof meta>

/** Concave corners with a stepped double frame (references 2–4); the shape the PO chose. */
export const Ornate: Story = {}

/** Straight plate with a raised rim, one groove and four rivets (reference 1); not chosen. */
export const Riveted: Story = { args: { shape: 'riveted' } }

/** The chosen ornate shape in the three candidate gold tones, for choosing the colour. */
export const Tones: Story = {
  render: () => <Box sx={{ display: 'grid', gap: 4 }}>
    {(['brass', 'yellow', 'bronze'] as const).map(tone => <Box key={tone}>
      <Typography variant="overline" component="p" sx={{ color: '#F4EBDF', mb: 1 }}>{{ brass: 'Brass (first draft)', yellow: 'Yellow gold', bronze: 'Bronze' }[tone]}</Typography>
      <EditorTiles shape="ornate" tone={tone} />
    </Box>)}
  </Box>,
}

/** Both shapes one above the other, for a direct comparison on the phone. */
export const Comparison: Story = {
  render: () => <Box sx={{ display: 'grid', gap: 4 }}>
    {(['riveted', 'ornate'] as const).map(shape => <Box key={shape}>
      <Typography variant="overline" component="p" sx={{ color: '#F4EBDF', mb: 1 }}>{shape === 'riveted' ? 'Riveted' : 'Ornate'}</Typography>
      <EditorTiles shape={shape} />
    </Box>)}
  </Box>,
}
