import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { MarblePlaque } from '../shared/ui/MarblePlaque'
import { engraved } from '../shared/ui/marblePlaqueSx'
import walnut from '../features/games/wood/walnut-tile.webp'
import { InlayLine, InlayText, type InlayFont, type InlayWood } from './WoodInlay'

/**
 * Inlaid text on the game editor's wood table: a candidate, not approved for production.
 * The PO chose to test marquetry (light wood letters set into the walnut) for the text
 * that lies directly on the table. Headings are inlaid; small hints stay plain cream
 * text with a soft shadow, because a material texture makes 14px text grainy. The top
 * of the editor is rebuilt here with sample text; behaviour is not part of the candidate.
 */
type Args = { wood: InlayWood; font: InlayFont }

const meta = {
  title: 'Experiments/Wood inlay',
  tags: ['experiment'],
  parameters: { surface: false },
  args: { wood: 'maple', font: 'sans' },
  argTypes: {
    wood: { control: 'inline-radio', options: ['maple', 'holly'] },
    font: { control: 'inline-radio', options: ['sans', 'serif'] },
  },
} satisfies Meta<Args>

export default meta
type Story = StoryObj<Args>

/** The walnut table with its glaze, as on the game editor page. */
function Table({ children }: { children: ReactNode }) {
  return <Box sx={theme => ({
    minHeight: '100vh', p: 2, color: 'text.primary',
    background: `linear-gradient(${theme.palette.wood.glaze}, ${theme.palette.wood.glaze}), url("${walnut}") center top / max(100vw, 200vh) repeat-y ${theme.palette.wood.base}`,
  })}><Box sx={{ maxWidth: 720, mx: 'auto', display: 'grid', gap: 2 }}>{children}</Box></Box>
}

/** Plain cream hint text with a soft shadow for legibility on the grain. */
const hint = { color: 'text.primary', fontSize: '0.875rem', textShadow: '0 1px 2px #000c' }

const back = <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>

function Editor({ wood, font }: Args) {
  return <Table>
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: 1.5 }}>
        <Box sx={{ width: 48, height: 48, display: 'grid', placeItems: 'center', color: 'text.primary' }}>{back}</Box>
        <InlayText component="h2" size="1.6rem" wood={wood} font={font}>Spiel erfassen</InlayText>
      </Box>
      <InlayLine wood={wood} />
    </Box>
    <Box>
      <Typography sx={{ ...hint, textTransform: 'uppercase', letterSpacing: '0.08em', fontSize: '0.75rem' }}>Playgroup</Typography>
      <InlayText component="p" size="1.25rem" wood={wood} font={font}>Die Gefährten</InlayText>
    </Box>
    <MarblePlaque><Typography sx={theme => ({ ...engraved(theme), fontSize: '1.2rem' })}>Spieldatum</Typography></MarblePlaque>
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
      <InlayText component="h3" size="1.25rem" wood={wood} font={font}>Spieler</InlayText>
      <Typography sx={hint}>2–6 Teilnehmer</Typography>
      <Typography sx={{ ...hint, width: '100%' }}>Reihenfolge: Griff links ziehen oder antippen (Pfeiltasten hoch/runter)</Typography>
    </Box>
  </Table>
}

export const Maple: Story = { name: 'Maple, sans-serif', render: args => <Editor {...args} /> }

export const MapleSerif: Story = { name: 'Maple, serif', args: { font: 'serif' }, render: args => <Editor {...args} /> }

export const Holly: Story = { name: 'Holly, sans-serif', args: { wood: 'holly' }, render: args => <Editor {...args} /> }

/** The current production text on the table, for comparison. */
export const Current: Story = {
  name: 'Current text (comparison)',
  render: () => <Table>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
      <Box sx={{ width: 48, height: 48, display: 'grid', placeItems: 'center' }}>{back}</Box>
      <Typography component="h2" variant="h5">Spiel erfassen</Typography>
    </Box>
    <Box>
      <Typography variant="overline" component="p" sx={{ color: 'text.secondary', lineHeight: 1.5 }}>Playgroup</Typography>
      <Typography component="p" variant="h6">Die Gefährten</Typography>
    </Box>
    <MarblePlaque><Typography sx={theme => ({ ...engraved(theme), fontSize: '1.2rem' })}>Spieldatum</Typography></MarblePlaque>
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1, flexWrap: 'wrap' }}>
      <Typography component="h3" variant="h6">Spieler</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>2–6 Teilnehmer</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', width: '100%' }}>Reihenfolge: Griff links ziehen oder antippen (Pfeiltasten hoch/runter)</Typography>
    </Box>
  </Table>,
}
