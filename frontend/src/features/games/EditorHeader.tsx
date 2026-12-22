import type { ReactNode, Ref } from 'react'
import { IconButton, Stack, Typography } from '@mui/material'
import { Link } from 'react-router'

/** Back link and centred heading of the focused game forms. */
export function EditorHeader({ back, backLabel, heading, children }: { back: string; backLabel: string; heading: Ref<HTMLHeadingElement>; children: ReactNode }) {
  return <Stack direction="row" sx={{ alignItems: 'center', gap: 1, display: 'grid', gridTemplateColumns: '48px minmax(0, 1fr) 48px' }}>
    <IconButton component={Link} to={back} aria-label={backLabel}
      sx={{ width: 48, height: 48, flexShrink: 0, '&.Mui-focusVisible, &:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 } }}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
    </IconButton>
    <Typography component="h2" variant="h5" id="game-editor-heading" ref={heading} tabIndex={-1}
      sx={{ position: 'relative', minWidth: 0, overflowWrap: 'break-word', fontWeight: 700, justifySelf: 'center', maxWidth: '100%', fontSize: { xs: '1.25rem', sm: '1.5rem' }, textAlign: 'center' }}>
      {children}
    </Typography>
  </Stack>
}
