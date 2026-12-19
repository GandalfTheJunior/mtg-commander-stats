import { useEffect, useState } from 'react'
import { listArtworks, type Artwork, type CommanderSelectionRef } from './api'

// The server initially saves the selected printing's artwork. Look it up once per selection for the preview.
const defaults = new Map<string, Promise<Artwork | null>>()
function defaultArtwork(reference: CommanderSelectionRef): Promise<Artwork | null> {
  const key = JSON.stringify(reference)
  let pending = defaults.get(key)
  if (!pending) {
    pending = listArtworks(reference).then(options => options.find(option => option.scryfallCardId === reference.scryfallCardId &&
      (reference.gameplayFaceIndex === undefined || option.artworkFaceIndex === null || option.artworkFaceIndex === reference.gameplayFaceIndex))
      ?? options.find(option => option.scryfallCardId === reference.scryfallCardId) ?? null)
      .catch(() => { defaults.delete(key); return null })
    defaults.set(key, pending)
  }
  return pending
}

export function usePreviewArtwork(reference: CommanderSelectionRef, current: Artwork | null) {
  const [fallback, setFallback] = useState<{ key: string; art: Artwork | null } | null>(null)
  const key = JSON.stringify(reference)
  useEffect(() => {
    if (current) return
    let active = true
    void defaultArtwork(reference).then(art => { if (active) setFallback({ key, art }) })
    return () => { active = false }
  }, [current, reference, key])
  return current ?? (fallback?.key === key ? fallback.art : null)
}
