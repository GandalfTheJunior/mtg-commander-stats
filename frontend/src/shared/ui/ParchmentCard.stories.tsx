import type { Meta, StoryObj } from '@storybook/react-vite'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CardActionArea from '@mui/material/CardActionArea'
import Typography from '@mui/material/Typography'
import { fn } from 'storybook/test'
import { ParchmentCard } from './ParchmentCard'
import { BARREL_INSET, parchmentPress } from './parchmentSx'

/**
 * Parchment sheet (#382, #415). The playgroup cards on the dashboard and the playgroups page carry the
 * rolled edge; the compact game and deck cards do not. Hover, press and focus use dark-ink feedback.
 */
type Props = { name: string; suffix?: string; barrel: boolean; onOpen: () => void }

function PlaygroupSheet({ name, suffix, barrel, onOpen }: Props) {
  return <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 2, maxWidth: 640 }}>
    <ParchmentCard component="li" barrel={barrel}>
      <CardActionArea disableRipple onClick={onOpen} sx={{ ...parchmentPress, display: 'block', textAlign: 'left', p: 2,
        pl: barrel ? BARREL_INSET : 2, minHeight: 72, overflowWrap: 'anywhere',
        '&.Mui-focusVisible, &:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -4 } }}>
        <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Typography component="span" variant="h6" sx={{ flex: 1, minWidth: 0 }}>
            {name}{suffix && <> <Typography component="span" variant="body2" sx={{ color: 'text.secondary' }}>ID: {suffix}</Typography></>}
          </Typography>
          <Box component="span" aria-hidden="true" sx={{ flexShrink: 0, fontSize: 32, lineHeight: 1, color: 'text.secondary' }}>›</Box>
        </Box>
      </CardActionArea>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', pr: '15px', pl: barrel ? BARREL_INSET : 2, pb: 2 }}>
        <Button variant="contained">Spiel erfassen</Button>
      </Box>
    </ParchmentCard>
  </Box>
}

const meta = {
  title: 'Components/ParchmentCard',
  component: PlaygroupSheet,
  args: { name: 'Friday Commander', barrel: true, onOpen: fn() },
} satisfies Meta<typeof PlaygroupSheet>

export default meta
type Story = StoryObj<typeof meta>

export const PlaygroupCard: Story = { name: 'Playgroup card (rolled edge)' }

export const DuplicateName: Story = { name: 'Playgroup card with ID suffix', args: { suffix: '3f2a' } }

export const LongName: Story = {
  name: 'Long name',
  args: { name: 'Die außerordentlich lange Donnerstagsrunde der Commander-Freunde aus dem Hinterzimmer' },
}

export const WithoutBarrel: Story = { name: 'Compact sheet (no rolled edge)', args: { barrel: false } }
