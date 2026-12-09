import { useEffect, useState } from 'react'
import Box from '@mui/material/Box'
import Fade from '@mui/material/Fade'
import IconButton from '@mui/material/IconButton'
import SvgIcon from '@mui/material/SvgIcon'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { ParchmentCard } from '../shared/ui/ParchmentCard'
import type { Notice } from './App'

/** #441: success notices leave on their own after this delay; errors stay until closed or the user navigates. */
export const SUCCESS_NOTICE_DURATION = 5000

const icons = {
  success: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-1.5 14.5-4.5-4.5 1.4-1.4 3.1 3.1 6.6-6.6 1.4 1.4z',
  error: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2zm0-4h-2V7h2z',
}
const closeIcon = 'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z'

/**
 * The app-wide notice on a small flat parchment sheet (#441). It floats at the top of the content area
 * without shifting the page, follows the viewport when the page is scrolled, and fades in and out
 * (immediately under reduced motion).
 */
export function AppNotice({ notice, onDismiss }: { notice: Notice; onDismiss: (notice: NonNullable<Notice>) => void }) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true })
  // Keep the last notice rendered while it fades out.
  const [shown, setShown] = useState(notice)
  if (notice && notice !== shown) setShown(notice)

  useEffect(() => {
    if (notice?.kind !== 'success') return
    const timer = window.setTimeout(() => onDismiss(notice), SUCCESS_NOTICE_DURATION)
    // A replacing notice clears this timer and starts its own.
    return () => window.clearTimeout(timer)
  }, [notice, onDismiss])

  return (
    // Zero-height sticky track: the sheet overlays the content instead of pushing it down.
    <Box data-app-notice="" sx={theme => ({
      position: 'sticky', top: 0, height: 0, mt: -2, zIndex: theme.zIndex.appBar,
      display: 'flex', justifyContent: 'center', pointerEvents: 'none',
    })}>
      <Fade in={notice !== null} appear timeout={reducedMotion ? 0 : { enter: 200, exit: 300 }} unmountOnExit
        onExited={() => setShown(null)}>
        <Box sx={{ pt: 1, width: 'fit-content', maxWidth: '100%', pointerEvents: 'auto' }}>
          {shown && <ParchmentCard role={shown.kind === 'error' ? 'alert' : 'status'} data-notice-kind={shown.kind} sx={{
            display: 'flex', alignItems: 'center', gap: 1, maxWidth: 480, py: 0.5, pl: 2, pr: 0.5,
            '@media (forced-colors: active)': { borderColor: 'CanvasText', '&::before': { display: 'none' } },
          }}>
            <SvgIcon aria-hidden="true" focusable="false" fontSize="small"
              sx={{ flexShrink: 0, color: shown.kind === 'error' ? 'error.main' : 'text.primary' }}>
              <path d={icons[shown.kind]} />
            </SvgIcon>
            <Typography sx={{ flex: 1, py: 1, color: shown.kind === 'error' ? 'error.main' : 'text.primary' }}>
              {shown.message}
            </Typography>
            <IconButton aria-label="Meldung schließen" onClick={() => onDismiss(shown)}
              sx={{ flexShrink: 0, width: 48, height: 48, color: 'text.primary' }}>
              <SvgIcon aria-hidden="true" focusable="false" fontSize="small"><path d={closeIcon} /></SvgIcon>
            </IconButton>
          </ParchmentCard>}
        </Box>
      </Fade>
    </Box>
  )
}
