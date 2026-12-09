import { useMemo, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'
import { qrGeometry } from '../features/groups/invitationLink'

/**
 * Development-only shortcut: shows the current page URL as a QR code so the
 * dev preview (for example a Codespace's forwarded port) opens on a phone
 * without typing the address. Callers render it only when `import.meta.env.DEV`.
 */
export function DevPhoneQr({ url = window.location.href }: { url?: string }) {
  const [open, setOpen] = useState(false)
  const { size, path } = useMemo(() => qrGeometry(url), [url])
  return <>
    <Button variant="text" size="small" onClick={() => setOpen(true)} sx={{ alignSelf: 'center' }}>
      Show phone QR code
    </Button>
    <Dialog open={open} onClose={() => setOpen(false)} aria-labelledby="dev-phone-qr-title" fullWidth maxWidth="xs">
      <DialogTitle id="dev-phone-qr-title">Open on phone</DialogTitle>
      <DialogContent sx={{ display: 'grid', justifyItems: 'center', gap: 1.5 }}>
        <Box sx={{ width: 'min(100%, 264px)', bgcolor: '#FFFFFF', borderRadius: 1, p: 1, boxSizing: 'border-box' }}>
          <svg role="img" aria-label="QR code with the current page URL" viewBox={`0 0 ${size} ${size}`}
            shapeRendering="crispEdges" style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: '1' }}>
            <rect width={size} height={size} fill="#FFFFFF" />
            <path d={path} fill="#000000" />
          </svg>
        </Box>
        <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center', overflowWrap: 'break-word' }}>{url}</Typography>
        <Button variant="outlined" color="secondary" onClick={() => setOpen(false)}>Close</Button>
      </DialogContent>
    </Dialog>
  </>
}
