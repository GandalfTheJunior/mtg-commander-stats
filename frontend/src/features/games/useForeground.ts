import { useEffect, useRef } from 'react'

/**
 * Runs `onReturn` when the page comes back to the foreground (#581): a phone taken out of the pocket, a changed tab or
 * window, or a page restored from the back/forward cache. One return raises several events but runs it once.
 */
export function useForeground(onReturn: () => void) {
  const callback = useRef(onReturn)
  useEffect(() => { callback.current = onReturn })
  useEffect(() => {
    let last = 0
    const returned = () => {
      if (document.visibilityState === 'hidden' || Date.now() - last < 1000) return
      last = Date.now()
      callback.current()
    }
    const shown = (event: PageTransitionEvent) => { if (event.persisted) returned() }
    document.addEventListener('visibilitychange', returned)
    window.addEventListener('focus', returned)
    window.addEventListener('pageshow', shown)
    return () => {
      document.removeEventListener('visibilitychange', returned)
      window.removeEventListener('focus', returned)
      window.removeEventListener('pageshow', shown)
    }
  }, [])
}
