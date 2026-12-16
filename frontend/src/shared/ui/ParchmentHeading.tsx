import { Box, Typography } from '@mui/material'
import type { ReactNode } from 'react'

/** The title ornament is independent of the animated selection stroke on the tabs. */
export function HeadingOrnament({ prominent = false }: { prominent?: boolean }) {
  const leaves = prominent ? <g>
    <path d="M0 16Q19 13 32 16T58 16Q39 23 25 18T0 16" />
    <path d="M54 15C40 14 43 2 28 3C37 10 34 15 54 15M35 14C28 4 24 11 15 7Q20 15 35 14" />
    <path d="M51 19C38 20 40 31 25 29Q31 20 51 19M31 20Q20 19 13 25Q25 26 31 20" />
    <path d="M39 7Q52 0 56 13Q47 8 39 7" fill="none" stroke="currentColor" />
    <path d="M6 4L8 9L13 11L8 12L6 17L5 12L0 11L5 9Z" />
  </g> : <path d="M0 10Q19 9 34 10Q22 4 20 1Q30 1 36 10Q25 19 16 17L28 11Q12 17 7 11Z" />
  return <Box component="span" aria-hidden="true" sx={theme => ({
    display: 'flex', alignItems: 'center', pointerEvents: 'none', color: 'parchment.burgundy',
    mt: 0.5, maxWidth: prominent ? 480 : '100%', mx: 'auto',
    '&::before, &::after': { content: '""', flex: 1, height: prominent ? 7 : 2,
      background: prominent
        ? `linear-gradient(90deg, transparent, currentColor) center / 100% 2px no-repeat,
           linear-gradient(90deg, transparent 20%, ${theme.palette.parchment.rim}) bottom / 100% 1px no-repeat`
        : 'linear-gradient(90deg, transparent, currentColor)' },
    '&::after': { transform: 'rotate(180deg)' },
    '& polygon': { fill: theme.palette.parchment.edge, stroke: theme.palette.parchment.rim },
  })}>
    <svg viewBox={prominent ? '0 0 148 32' : '0 0 84 20'} width={prominent ? 148 : 46} height={prominent ? 32 : 11} fill="currentColor">
      {leaves}
      <g transform={`translate(${prominent ? 148 : 84} 0) scale(-1 1)`}>{leaves}</g>
      {prominent ? <g transform="translate(74 16)">
        <path d="M0 -16L7 -7L16 0L7 7L0 16L-7 7L-16 0L-7 -7Z" />
        <polygon points="0,-12 11,0 0,12 -11,0" />
        <path d="M0 -9L2 -2L8 0L2 2L0 9L-2 2L-8 0L-2 -2Z" />
      </g> : <polygon points="42,2 47,10 42,18 37,10" />}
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
      <Typography component="h3" variant="h5" id={id} sx={{ width: 'fit-content', mx: 'auto', fontSize: { xs: '1.25rem', sm: '1.5rem' }, fontWeight: 600 }}>
        {title}<HeadingOrnament />
      </Typography>
      {subtitle && <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.75 }}>{subtitle}</Typography>}
    </Box>
    {action}
  </Box>
}
