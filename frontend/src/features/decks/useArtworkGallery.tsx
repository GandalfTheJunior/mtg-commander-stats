import { useState } from 'react'
import type { Deck } from './api'
import ArtworkGallery from './ArtworkGallery'

// Keep the dialog alive when reconciliation removes its original card or slot; focus returns to the deck card's pencil.
export function useArtworkGallery({ onUnauthorized, onUpdated, onReconciled, fallbackId }: {
  onUnauthorized: () => void; onUpdated: (deck: Deck) => void; onReconciled: (decks: Deck[]) => void; fallbackId: string
}) {
  const [selection, setSelection] = useState<{ deck: Deck; trigger: HTMLButtonElement } | null>(null)
  const close = () => {
    const trigger = selection?.trigger
    setSelection(null)
    requestAnimationFrame(() => {
      if (trigger?.isConnected) trigger.focus()
      else document.getElementById(fallbackId)?.focus()
    })
  }
  return {
    openArtwork: (deck: Deck, trigger: HTMLButtonElement) => setSelection({ deck, trigger }),
    gallery: selection && <ArtworkGallery deck={selection.deck} onClose={close}
      onUpdated={onUpdated} onReconciled={onReconciled} onUnauthorized={onUnauthorized} />,
  }
}
