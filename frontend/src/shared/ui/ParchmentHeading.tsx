import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'

/** Equal side columns shrink the rules first, then the leaves, leaving only the diamonds beside a long name. */
export function FramedGroupName({ children }: { children: ReactNode }) {
  const branch = <Box component="span" aria-hidden="true" sx={{
    display: 'flex', alignItems: 'center', color: 'parchment.burgundy', pointerEvents: 'none',
    '&:last-child': { transform: 'scaleX(-1)' },
    '&::before': { content: '""', flex: 1, height: 2, background: 'linear-gradient(90deg, transparent, currentColor)' },
    '& svg': { minWidth: 0, maxWidth: '100%', flexShrink: 1 },
    '&::after': { content: '""', flex: '0 0 8px', height: 8, mx: '2px', transform: 'rotate(45deg)',
      bgcolor: 'parchment.edge', border: '1px solid currentColor', boxSizing: 'border-box' },
  }}>
    <svg viewBox="0 0 58 32" width="50" height="24" fill="currentColor">
      <path d="M0 16Q19 13 32 16T58 16Q39 23 25 18T0 16" />
      <path d="M54 15C40 14 43 2 28 3C37 10 34 15 54 15M35 14C28 4 24 11 15 7Q20 15 35 14" />
      <path d="M51 19C38 20 40 31 25 29Q31 20 51 19M31 20Q20 19 13 25Q25 26 31 20" />
      <path d="M39 7Q52 0 56 13Q47 8 39 7" fill="none" stroke="currentColor" />
    </svg>
  </Box>
  return <Box sx={{ gridColumn: '1 / -1', display: 'grid', alignItems: 'center', columnGap: 0.75,
    gridTemplateColumns: 'minmax(12px, 1fr) auto minmax(12px, 1fr)' }}>
    {branch}
    {children}
    {branch}
  </Box>
}

function HeadingOrnament() {
  const leaves = <path d="M0 10Q19 9 34 10Q22 4 20 1Q30 1 36 10Q25 19 16 17L28 11Q12 17 7 11Z" />
  return <Box component="span" aria-hidden="true" sx={theme => ({
    display: 'flex', alignItems: 'center', pointerEvents: 'none', color: 'parchment.burgundy',
    mt: 0.5,
    '&::before, &::after': { content: '""', flex: 1, height: 2,
      background: 'linear-gradient(90deg, transparent, currentColor)' },
    '&::after': { transform: 'rotate(180deg)' },
    '& polygon': { fill: theme.palette.parchment.edge, stroke: theme.palette.parchment.rim },
  })}>
    <svg viewBox="0 0 84 20" width="46" height="11" fill="currentColor">
      {leaves}
      <g transform="translate(84 0) scale(-1 1)">{leaves}</g>
      <polygon points="42,2 47,10 42,18 37,10" />
    </svg>
  </Box>
}

export function ParchmentHeading({ id, title, subtitle, action }: {
  id: string, title: string, subtitle?: string, action?: ReactNode
}) {
  // Equal side columns keep the title centered on the sheet regardless of the action width.
  return <Box sx={{ display: 'grid', alignItems: 'center', textAlign: 'center', gap: 1.5,
    gridTemplateColumns: { xs: '1fr', md: '1fr auto 1fr' },
    '& > a': { justifySelf: { xs: 'stretch', sm: 'center', md: 'end' } },
  }}>
    <Box sx={{ gridColumn: { md: 2 } }}>
      <Typography component="h3" variant="h5" id={id} sx={{ width: 'fit-content', mx: 'auto', color: 'parchment.burgundyHover', fontSize: { xs: '1.25rem', sm: '1.5rem' }, fontWeight: 600 }}>
        {title}<HeadingOrnament />
      </Typography>
      {subtitle && <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.75 }}>{subtitle}</Typography>}
    </Box>
    {action}
  </Box>
}
