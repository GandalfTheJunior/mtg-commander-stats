import { Box, Stack, Typography } from '@mui/material'
import type { ReactNode } from 'react'

/** The title ornament is independent of the animated selection stroke on the tabs. */
export function HeadingOrnament({ prominent = false }: { prominent?: boolean }) {
  const leaves = <path d="M0 10Q19 9 34 10Q22 4 20 1Q30 1 36 10Q25 19 16 17L28 11Q12 17 7 11Z" />
  return <Box component="span" aria-hidden="true" sx={theme => ({
    display: 'flex', alignItems: 'center', pointerEvents: 'none', color: 'parchment.burgundy',
    mt: prominent ? 1 : 0.5, maxWidth: prominent ? 360 : '100%', mx: 'auto',
    '&::before, &::after': { content: '""', flex: 1, height: 2, background: 'linear-gradient(90deg, transparent, currentColor)' },
    '&::after': { transform: 'rotate(180deg)' },
    '& polygon': { fill: theme.palette.parchment.edge, stroke: theme.palette.parchment.rim },
  })}>
    <svg viewBox="0 0 84 20" width={prominent ? 82 : 46} height={prominent ? 18 : 11} fill="currentColor">
      {leaves}
      <g transform="translate(84 0) scale(-1 1)">{leaves}</g>
      <polygon points="42,2 47,10 42,18 37,10" />
    </svg>
  </Box>
}

export function ParchmentHeading({ id, title, subtitle, action }: {
  id: string, title: string, subtitle?: string, action?: ReactNode
}) {
  return <Stack sx={{ flexDirection: { xs: 'column', sm: 'row' }, alignItems: { sm: 'center' }, justifyContent: 'space-between', gap: 1.5 }}>
    <Box>
      <Typography component="h3" variant="h5" id={id} sx={{ width: 'fit-content', fontSize: { xs: '1.25rem', sm: '1.5rem' }, fontWeight: 600 }}>
        {title}<HeadingOrnament />
      </Typography>
      {subtitle && <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.75 }}>{subtitle}</Typography>}
    </Box>
    {action}
  </Stack>
}
