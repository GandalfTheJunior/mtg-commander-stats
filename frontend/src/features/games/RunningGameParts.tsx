import type { ReactNode } from 'react'
import { Alert, AlertTitle, Box, Button, DialogContent, DialogContentText, DialogTitle, Stack, Typography } from '@mui/material'
import { Link } from 'react-router'
import { DialogSeal, DialogSealActions, ParchmentDialog } from '../../shared/ui/ParchmentDialog'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'
import { groupUrl } from '../groups/groupNavigation'
import { gameUrl } from './gamePresentation'
import { unconfirmedHint } from './runningGamePresentation'
import type { RunningGame } from './runningGames'

/** Alerts in ink on their parchment sheet, as on the game and deck pages (#503, #522). */
const inkAlert = (frame: string) => ({
  bgcolor: 'transparent', color: 'text.primary', border: '1px solid', borderLeftWidth: 4, borderColor: frame,
  '& .MuiAlert-icon': { color: frame, opacity: 1 },
  '& .MuiAlert-message': { flex: 1, minWidth: 0 },
  '@media (forced-colors: active)': { borderColor: 'CanvasText' },
}) as const

/** Status as text: outlined while the game runs, filled once its result is missing. */
export function RunningGameStatus({ game }: { game: RunningGame }) {
  const waiting = game.state === 'AWAITING_RESULT'
  return <Box component="span" sx={{ display: 'inline-block', px: 1.25, py: 0.25, borderRadius: 4, border: '1px solid', borderColor: waiting ? 'primary.main' : 'text.primary',
    bgcolor: waiting ? 'primary.main' : 'transparent', color: waiting ? 'primary.contrastText' : 'text.primary', fontSize: '0.875rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
    {waiting ? 'Ergebnis fehlt' : 'Läuft'}
  </Box>
}

/** A titled message with its actions on one sheet; `alert` announces it at once. */
export function GameMessage({ id, title, children, actions, severity = 'info', alert = false, inline = false }: {
  /** Without its own sheet, for use on one. */
  inline?: boolean
  id?: string; title: string; children: ReactNode; actions?: ReactNode; severity?: 'info' | 'warning' | 'error'; alert?: boolean
}) {
  const frame = severity === 'error' ? 'error.main' : severity === 'warning' ? 'secondary.main' : 'text.primary'
  const content = <Stack sx={{ gap: 2 }}>
    <Alert id={id} tabIndex={-1} severity={severity} role={alert ? 'alert' : 'status'} sx={inkAlert(frame)}>
      <AlertTitle component="h3" sx={{ fontWeight: 700 }}>{title}</AlertTitle>
      {children}
    </Alert>
    {actions && <Stack sx={{ gap: 1.5, '& .MuiButton-root': { minHeight: 48 } }}>{actions}</Stack>}
  </Stack>
  return inline ? content : <ParchmentSheet>{content}</ParchmentSheet>
}

/** #581: the server did not confirm a request. Retrying repeats exactly that request. */
export function UnconfirmedRequest({ id, title, children, busy, inline, onRetry }: {
  inline?: boolean
  id: string; title: string; children: ReactNode; busy: boolean; onRetry: () => void
}) {
  return <GameMessage id={id} title={title} severity="warning" alert inline={inline}
    actions={<Button variant="contained" disabled={busy} onClick={onRetry}>{busy ? 'Wird geprüft…' : 'Erneut versuchen'}</Button>}>
    {unconfirmedHint} {children}
  </GameMessage>
}

/** The end of a running game, with the way to what is left of it. `entries`: unsaved results were given up here. */
export function ClosedRunningGame({ game, entries = false }: { game: RunningGame; entries?: boolean }) {
  const lost = entries && ' Deine Eingaben hier wurden nicht übernommen.'
  if (game.state === 'COMPLETED') {
    return <GameMessage id="running-game-closed" title="Bereits gespeichert" alert={entries}
      actions={game.gameId && <Button component={Link} to={gameUrl(game.groupId, game.gameId)} variant="contained">Zum gespeicherten Spiel</Button>}>
      {entries ? 'Diese Partie wurde schon auf einem anderen Gerät gespeichert.' : 'Diese Partie ist beendet und gespeichert.'}{lost}
      {!game.gameId && ' Das gespeicherte Spiel wurde inzwischen gelöscht.'}
    </GameMessage>
  }
  const cancelled = game.state === 'CANCELLED'
  return <GameMessage id="running-game-closed" title={cancelled ? 'Partie abgebrochen' : 'Partie abgelaufen'} severity="warning" alert={entries}
    actions={<Button component={Link} to={`${groupUrl(game.groupId, 'games')}/new`} variant="outlined" color="secondary">Als fertiges Spiel erfassen</Button>}>
    {cancelled ? 'Diese Partie wurde abgebrochen und nicht gespeichert.' : 'Innerhalb von 7 Tagen nach dem Start wurde kein Ergebnis eingetragen. Die Partie wurde nicht gespeichert.'}{lost}
  </GameMessage>
}

/** Shared by the page and the unsavable result form; `onExited` lets the page wait for the sheet to roll up. */
export function CancelGameDialog({ open, onConfirm, onClose, onExited }: {
  open: boolean; onConfirm: () => void; onClose: () => void; onExited?: () => void
}) {
  return <ParchmentDialog open={open} onClose={onClose} aria-labelledby="cancel-game-title" aria-describedby="cancel-game-text"
    paperSx={{ m: 2, width: 'calc(100% - 32px)', maxWidth: 444 }}
    onEntered={() => document.getElementById('cancel-game-back')?.focus()} onExited={onExited}>
    <DialogTitle id="cancel-game-title">Partie abbrechen?</DialogTitle>
    <DialogContent><DialogContentText id="cancel-game-text">
      Sie wird nicht gespeichert und zählt in keiner Statistik. Das lässt sich nicht rückgängig machen.
    </DialogContentText></DialogContent>
    <DialogSealActions seal={<DialogSeal symbol="trash" label="Partie abbrechen" onClick={() => { if (open) onConfirm() }} />}>
      <Button id="cancel-game-back" variant="outlined" color="secondary" autoFocus onClick={onClose}>Zurück</Button>
    </DialogSealActions>
  </ParchmentDialog>
}

export function StaleHint({ onRetry }: { onRetry: () => void }) {
  return <GameMessage title="Stand nicht aktualisiert" severity="warning"
    actions={<Button variant="outlined" color="secondary" onClick={onRetry}>Erneut laden</Button>}>
    Der aktuelle Stand konnte nicht geladen werden. Du siehst den zuletzt bestätigten.
  </GameMessage>
}

export function PlayedTime({ children, caption }: { children: ReactNode; caption: ReactNode }) {
  return <>
    <Typography sx={{ fontWeight: 700, fontSize: { xs: '1.75rem', sm: '2.25rem' }, lineHeight: 1.2 }}>{children}</Typography>
    <Typography sx={{ color: 'text.secondary' }}>{caption}</Typography>
  </>
}
