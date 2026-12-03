import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { WoodBackdrop } from '../features/games/WoodBackdrop'
import { FabricHeader } from './FabricHeader'

/**
 * Fabric app header candidate: evenly coloured burgundy cloth with an embroidered
 * cream wordmark. Not approved for production. The PO asked for it on every page,
 * for the header only (not the navigation), for embroidery on the wordmark only,
 * without a stitched hem and with little colour variation in the cloth. Compare the
 * textures with the current header and on the game editor's wood table.
 */
const meta = {
  title: 'Experiments/Fabric header',
  component: FabricHeader,
  tags: ['experiment'],
  parameters: { surface: false },
  args: { texture: 'twill', username: 'gandalf' },
  argTypes: { texture: { control: 'inline-radio', options: ['twill', 'weave', 'felt'] } },
} satisfies Meta<typeof FabricHeader>

export default meta
type Story = StoryObj<typeof meta>

/** A short page below the header, painted like the application surface. */
function Page({ children }: { children?: ReactNode }) {
  return <Box sx={{ px: 2, pt: 3, maxWidth: 1056, mx: 'auto', color: 'text.primary' }}>
    {children ?? <Stack sx={{ gap: 1 }}>
      <Typography component="h2" variant="h5">Meine Playgroups</Typography>
      <Typography sx={{ color: 'text.secondary' }}>Beispielseite unter der Kopfleiste.</Typography>
    </Stack>}
  </Box>
}

const onPage = (story: () => ReactNode) => <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>{story()}<Page /></Box>

export const Twill: Story = { name: 'Twill', render: args => onPage(() => <FabricHeader {...args} />) }

export const Weave: Story = { name: 'Plain weave', args: { texture: 'weave' }, render: args => onPage(() => <FabricHeader {...args} />) }

export const Felt: Story = { name: 'Wool felt', args: { texture: 'felt' }, render: args => onPage(() => <FabricHeader {...args} />) }

export const LongUsername: Story = { name: 'Long username', args: { username: 'Ein sehr langer Benutzername für schmale Bildschirme' }, render: args => onPage(() => <FabricHeader {...args} />) }

/** The header above the game editor's wood table (#392). */
export const OnWoodTable: Story = {
  name: 'On the wood table',
  render: args => <Box sx={{ minHeight: '100vh' }}>
    <WoodBackdrop />
    <FabricHeader {...args} />
    <Page><Typography component="h2" variant="h5">Spiel erfassen</Typography></Page>
  </Box>,
}

/** The current production header, for comparison. */
export const Current: Story = {
  name: 'Current header (comparison)',
  render: args => onPage(() => <Box component="header" sx={{ m: 0, p: 2, bgcolor: 'background.paper' }}>
    <Stack direction="row" useFlexGap sx={{ maxWidth: 1024, mx: 'auto', gap: 2, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography component="h1" variant="wordmark" sx={{ fontSize: { xs: '1.5rem', sm: '2rem' }, overflowWrap: 'anywhere' }}>MTG Commander Stats</Typography>
      <Button color="inherit" sx={{ ml: 'auto', maxWidth: '60%', overflowWrap: 'anywhere', textAlign: 'right', minHeight: 48 }}>{args.username}</Button>
    </Stack>
  </Box>),
}
