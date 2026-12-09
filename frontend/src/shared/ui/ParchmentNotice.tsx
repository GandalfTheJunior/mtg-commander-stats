import IconButton from '@mui/material/IconButton'
import SvgIcon from '@mui/material/SvgIcon'
import Typography from '@mui/material/Typography'
import { ParchmentCard } from './ParchmentCard'

/**
 * #441: every transient notice (success and info) leaves on its own after this delay; error notices stay
 * until closed or the user navigates.
 */
export const NOTICE_DURATION = 5000

export type NoticeKind = 'success' | 'info' | 'error'

const icons: Record<NoticeKind, string> = {
  success: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.5 14.5-4.5-4.5 1.4-1.4 3.1 3.1 6.6-6.6 1.4 1.4z',
  info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2zm0-8h-2V7h2z',
  error: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2zm0-4h-2V7h2z',
}
const closeIcon = 'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z'

/**
 * A notice on a small flat parchment sheet (#441): kind icon, dark ink message and a close button. Errors are
 * alerts, everything else is a polite status. Shared by the app notice and the page-level snackbars.
 */
export function ParchmentNotice({ kind, message, onClose }: { kind: NoticeKind; message: string; onClose: () => void }) {
  const ink = kind === 'error' ? 'error.main' : 'text.primary'
  return <ParchmentCard role={kind === 'error' ? 'alert' : 'status'} data-notice-kind={kind} sx={{
    display: 'flex', alignItems: 'center', gap: 1, maxWidth: 480, py: 0.5, pl: 2, pr: 0.5,
    '@media (forced-colors: active)': { borderColor: 'CanvasText', '&::before': { display: 'none' } },
  }}>
    <SvgIcon aria-hidden="true" focusable="false" fontSize="small" sx={{ flexShrink: 0, color: ink }}><path d={icons[kind]} /></SvgIcon>
    <Typography sx={{ flex: 1, py: 1, color: ink }}>{message}</Typography>
    <IconButton aria-label="Meldung schließen" onClick={onClose} sx={{ flexShrink: 0, width: 48, height: 48, color: 'text.primary' }}>
      <SvgIcon aria-hidden="true" focusable="false" fontSize="small"><path d={closeIcon} /></SvgIcon>
    </IconButton>
  </ParchmentCard>
}
