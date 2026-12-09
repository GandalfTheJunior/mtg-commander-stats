import { useEffect, useState, type Ref } from 'react'
import Box from '@mui/material/Box'
import Fade from '@mui/material/Fade'
import useMediaQuery from '@mui/material/useMediaQuery'
import { NOTICE_DURATION, ParchmentNotice } from '../shared/ui/ParchmentNotice'
import type { Notice } from './App'

/**
 * The app-wide notice on a small flat parchment sheet (#441). It floats at the top of the content area
 * without shifting the page, follows the viewport when the page is scrolled, and fades in and out
 * (immediately under reduced motion).
 */
export function AppNotice({ notice, onDismiss, slotRef }: {
  notice: Notice; onDismiss: (notice: NonNullable<Notice>) => void
  /** Receives the element that page notices (`PageNotice`) are rendered into, below the app notice. */
  slotRef?: Ref<HTMLDivElement>
}) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true })
  // Keep the last notice rendered while it fades out.
  const [shown, setShown] = useState(notice)
  if (notice && notice !== shown) setShown(notice)

  useEffect(() => {
    if (notice?.kind !== 'success') return
    const timer = window.setTimeout(() => onDismiss(notice), NOTICE_DURATION)
    // A replacing notice clears this timer and starts its own.
    return () => window.clearTimeout(timer)
  }, [notice, onDismiss])

  return (
    // Zero-height sticky track: the sheet overlays the content instead of pushing it down.
    <Box data-app-notice="" sx={theme => ({
      position: 'sticky', top: 0, height: 0, mt: -2, zIndex: theme.zIndex.appBar,
      display: 'flex', flexDirection: 'column', alignItems: 'center', pointerEvents: 'none',
    })}>
      <Fade in={notice !== null} appear timeout={reducedMotion ? 0 : { enter: 200, exit: 300 }} unmountOnExit
        onExited={() => setShown(null)}>
        <Box sx={{ pt: 1, width: 'fit-content', maxWidth: '100%', pointerEvents: 'auto' }}>
          {shown && <ParchmentNotice kind={shown.kind} message={shown.message} onClose={() => onDismiss(shown)} />}
        </Box>
      </Fade>
      <Box ref={slotRef} data-notice-slot="" sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', maxWidth: '100%' }} />
    </Box>
  )
}
