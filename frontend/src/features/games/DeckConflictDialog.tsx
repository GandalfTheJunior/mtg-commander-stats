import { Box, Button, DialogContent, DialogTitle, Typography } from '@mui/material'
import { DialogSeal, DialogSealActions, ParchmentDialog } from '../../shared/ui/ParchmentDialog'
import { useRetained } from '../../shared/ui/useRetained'
import type { DeckConflict } from './runningGames'

const sameNames = (a: string[], b: string[]) => a.toSorted().join('\n') === b.toSorted().join('\n')

/**
 * Every deck of a running game that needs a decision before its result can be saved (#581). Changed decks can be
 * confirmed together; a deleted or unusable one needs another deck first.
 */
export function DeckConflictDialog({ conflicts, name, mayChoose, onConfirm, onChoose, onClose }: {
  conflicts: DeckConflict[] | null
  name: (userId: string) => string
  /** Only a current member's deck can be replaced. */
  mayChoose: (userId: string) => boolean
  onConfirm: () => void
  onChoose: (userId: string) => void
  onClose: () => void
}) {
  // The sheet keeps its content while it rolls up.
  const shown = useRetained(conflicts) ?? []
  const open = conflicts !== null
  const confirmable = shown.every(conflict => conflict.reason === 'DECK_CHANGED')
  return <ParchmentDialog open={open} onClose={onClose} aria-labelledby="deck-conflict-title" scroll="paper"
    paperSx={{ m: 2, width: 'calc(100% - 32px)', maxWidth: 444, maxHeight: 'calc(100% - 32px)' }}
    onEntered={() => document.getElementById('deck-conflict-back')?.focus()}>
    <DialogTitle id="deck-conflict-title">{shown.some(conflict => conflict.reason === 'DECK_CHANGED') ? 'Deck seit dem Start geändert' : 'Anderes Deck nötig'}</DialogTitle>
    <DialogContent sx={{ display: 'grid', gap: 2 }}>
      <Box component="ul" aria-label="Betroffene Decks" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.5 }}>
        {shown.map(conflict => <Box component="li" key={conflict.userId} sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 1, minWidth: 0, overflowWrap: 'break-word' }}>
          <Typography component="h3" sx={{ fontWeight: 700 }}>{name(conflict.userId)}</Typography>
          <Commanders label="Beim Start" names={conflict.startedCommanders} />
          {conflict.currentCommanders ? <Commanders label="Jetzt" names={conflict.currentCommanders}
            note={sameNames(conflict.startedCommanders, conflict.currentCommanders) ? 'mit anderer Farbwahl' : undefined} />
            : <Typography sx={{ mt: 1, fontWeight: 700 }}>{conflict.reason === 'DECK_DELETED' ? 'Deck gelöscht' : 'Dieses Deck kann nicht gewählt werden.'}</Typography>}
          {mayChoose(conflict.userId) && <Button color="secondary" sx={{ mt: 0.5, ml: -1, px: 1, textDecoration: 'underline' }} onClick={() => { if (open) onChoose(conflict.userId) }}
            aria-label={`Anderes Deck wählen: ${name(conflict.userId)}`}>Anderes Deck wählen</Button>}
        </Box>)}
      </Box>
      {confirmable && <Typography>{shown.length > 1 ? 'Trotzdem mit diesen Decks speichern?' : 'Trotzdem mit diesem Deck speichern?'}</Typography>}
    </DialogContent>
    <DialogSealActions seal={confirmable && <DialogSeal symbol="save" label="Trotzdem speichern" onClick={() => { if (open) onConfirm() }} />}>
      <Button id="deck-conflict-back" variant="outlined" color="secondary" onClick={onClose}>Zurück</Button>
    </DialogSealActions>
  </ParchmentDialog>
}

function Commanders({ label, names, note }: { label: string; names: string[]; note?: string }) {
  return <Box sx={{ mt: 1 }}>
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>{label}</Typography>
    <Typography>{names.join(' / ')}{note && ` (${note})`}</Typography>
  </Box>
}
