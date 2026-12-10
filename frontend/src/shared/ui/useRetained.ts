import { useState } from 'react'

/**
 * Keeps the last non-null value (#457), so a dialog whose subject is cleared on closing still shows it while the
 * sheet rolls up.
 */
export function useRetained<T>(value: T | null): T | null {
  const [retained, setRetained] = useState(value)
  if (value !== null && value !== retained) setRetained(value)
  return value ?? retained
}
