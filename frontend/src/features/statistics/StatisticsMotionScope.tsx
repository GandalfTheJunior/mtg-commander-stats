import { useEffect, useState, type ReactNode } from 'react'
import { Box } from '@mui/material'
import { MotionContext, type MotionStore } from './statisticsMotion'

/** Provides the store and pauses decorative bubbles while the tab is hidden. */
export function StatisticsMotionScope({ store, children }: { store: MotionStore; children: ReactNode }) {
  const [hidden, setHidden] = useState(() => document.hidden)
  useEffect(() => {
    const change = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  return <MotionContext.Provider value={store}>
    <Box data-motion-paused={hidden} sx={{ display: 'contents' }}>{children}</Box>
  </MotionContext.Provider>
}

