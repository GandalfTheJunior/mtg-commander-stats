import { useRef, useState, type ComponentProps } from 'react'
import { Box, Button, CardActionArea, Collapse, IconButton, Menu, MenuItem, Stack, TextField, Typography, useMediaQuery } from '@mui/material'
import type { DeckSelection } from './api'
import { CommanderSignet, CommanderText } from '../../shared/ui/CommanderSignet'
import { outcomeValue, type OutcomeDraft, type OutcomeMode, type OutcomeValue } from './gameOutcome'
import { ParchmentCard } from '../../shared/ui/ParchmentCard'
import { DRAG_ACTIVATION_PX } from './seatDragGeometry'

export type GripHandlers = Pick<ComponentProps<'button'>, 'onKeyDown' | 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel' | 'onLostPointerCapture'>

export type PlayerSeatCardProps = {
  /** Stable row key: element ids and the drag target attribute derive from it. */
  seatKey: number
  /** 1-based list position, used in accessible names. */
  position: number
  /** Number of cards in the list, for the last-position move limit. */
  count: number
  /** Display name; omit for an empty slot. */
  name?: string
  deck?: DeckSelection
  /** Member and deck are valid: the card may collapse, reorder and record a result. */
  done: boolean
  expanded: boolean
  former?: boolean
  archived?: boolean
  /** 1-based start seat among complete players. */
  startSeat: number
  error?: string
  busy: boolean
  /** Omit to hide start seat and result: a game that only starts now has neither to enter (#581). */
  result?: { mode: OutcomeMode; draft: OutcomeDraft; count: number; hasWinner: boolean }
  /** #581: a seat of a running game. Its player and position are fixed; only the deck may change. */
  fixed?: {
    /** Commanders at the start of a deck deleted since then, while no other deck is chosen. */
    deletedDeck?: string[]
  }
  grip?: GripHandlers
  onSelect: () => void
  onToggle: () => void
  onChangeMember: () => void
  onChangeDeck: () => void
  onMoveUp: () => void
  onMoveDown: () => void
  onRemove: () => void
  onResult: (value: OutcomeValue) => void
  onDraw: (value: boolean | undefined) => void
  /** Unrolls the sheet once on entry to the new-game editor (#469). */
  unroll?: boolean
  /** Called when the sheet has finished unrolling. */
  onUnrolled?: () => void
}

const focusOutline = { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 }
// The item that receives focus when the menu opens has tabindex 0, so the global outline rule misses it.
const menuItem = { minHeight: 48, '&.Mui-focusVisible': { ...focusOutline, outlineOffset: -3 } }
const EXPAND_MS = 200

/** One player seat of the game editor, painted as a parchment sheet (#382). */
export function PlayerSeatCard(props: PlayerSeatCardProps) {
  const { seatKey, position, name, busy, unroll = false, onUnrolled } = props
  return <ParchmentCard component="section" barrel unroll={unroll} data-seat-key={seatKey} aria-label={`Spieler ${position}`}
    // Only the sheet's own clip ends the unroll; the roll and animations inside the card (ripples) do not.
    onAnimationEnd={event => { if (unroll && event.target === event.currentTarget && !event.pseudoElement) onUnrolled?.() }} sx={theme => ({
    overflowWrap: 'break-word',
    // Outrank the editor's descendant rules, which resolve against the dark theme.
    '&& :focus-visible, && .Mui-focusVisible': { outlineColor: theme.palette.interaction.focus },
    '&& .MuiNativeSelect-select:disabled': { bgcolor: 'action.disabledBackground' },
  })}>
    {name === undefined ? <CardActionArea id={`game-${seatKey}-select`} disabled={busy} onClick={props.onSelect}
      aria-label={`Spieler ${position} auswählen`} sx={{ p: 1.5, pl: 2.5, display: 'flex', gap: 1.5, justifyContent: 'flex-start', minHeight: 88,
        borderRadius: 'inherit', '&.Mui-focusVisible': { ...focusOutline, outlineOffset: -3 } }}>
      <CommanderSignet />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700 }}>Spieler auswählen</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>Gruppenmitglied und Deck wählen</Typography>
      </Box>
      <Box component="span" aria-hidden="true" sx={{ color: 'text.secondary', fontSize: 24, px: 1 }}>+</Box>
    </CardActionArea> : <SeatContent {...props} name={name} />}
  </ParchmentCard>
}

function SeatContent({ seatKey, position, count, name, deck, done, expanded, former = false, archived = false, startSeat, error, busy, result, fixed, grip,
  onToggle, onChangeMember, onChangeDeck, onMoveUp, onMoveDown, onRemove, onResult, onDraw }: PlayerSeatCardProps & { name: string }) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  // A tap on the grip (no drag) opens the move menu: the single-pointer alternative to dragging
  // without spending space on the card. Keyboard activation opens it too; arrow keys still move.
  const [moveMenu, setMoveMenu] = useState<HTMLElement | null>(null)
  const pressed = useRef<{ x: number; y: number } | null>(null)
  const dragged = useRef(false)
  const move = (action: () => void) => { setMoveMenu(null); action() }
  const grippable = done && !fixed
  const deletedDeck = fixed?.deletedDeck
  return <>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1.5, pl: grippable ? 1.5 : 2.5 }}>
      {grippable && <Box component="button" type="button" disabled={busy} aria-label={`${name} verschieben`} aria-describedby="game-reorder-hint"
        sx={{ flexShrink: 0, width: 44, minHeight: 64, border: 0, borderRadius: 1, bgcolor: 'transparent', color: 'text.secondary',
          cursor: busy ? 'default' : 'grab', touchAction: 'none', fontSize: 20, '&:hover': { bgcolor: 'interaction.hover' }, '&:focus-visible': focusOutline }}
        aria-haspopup="menu" aria-expanded={moveMenu ? true : undefined} aria-controls={moveMenu ? `game-${seatKey}-move` : undefined}
        {...grip}
        onPointerDown={event => {
          pressed.current = { x: event.clientX, y: event.clientY }
          dragged.current = false
          grip?.onPointerDown?.(event)
        }}
        onPointerMove={event => {
          const start = pressed.current
          // The same activation distance starts the editor's drag (#384), so a tap never drags and a drag never opens the menu.
          if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) >= DRAG_ACTIVATION_PX) dragged.current = true
          grip?.onPointerMove?.(event)
        }}
        onClick={event => {
          pressed.current = null
          if (dragged.current) { dragged.current = false; return }
          setMoveMenu(event.currentTarget)
        }}>
        <span aria-hidden="true">⠿</span>
      </Box>}
      {grippable && <Menu id={`game-${seatKey}-move`} anchorEl={moveMenu} open={Boolean(moveMenu)} onClose={() => setMoveMenu(null)}
        anchorOrigin={{ vertical: 'center', horizontal: 'right' }} transformOrigin={{ vertical: 'center', horizontal: 'left' }}
        slotProps={{ list: { 'aria-label': `${name} verschieben` } }}>
        <MenuItem disabled={busy || position === 1} aria-label={`Spieler ${position} nach oben`} onClick={() => move(onMoveUp)} sx={menuItem}>Nach oben</MenuItem>
        <MenuItem disabled={busy || position === count} aria-label={`Spieler ${position} nach unten`} onClick={() => move(onMoveDown)} sx={menuItem}>Nach unten</MenuItem>
      </Menu>}
      <CommanderSignet deck={deck} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="h4" sx={{ fontWeight: 700, fontSize: '1.0625rem' }}>{name}</Typography>
        {deck ? <CommanderText deck={deck} /> : <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {deletedDeck ? `Beim Start: ${deletedDeck.join(' / ')}` : 'Noch kein Deck ausgewählt'}</Typography>}
        {deletedDeck && <Typography sx={{ mt: 0.5, fontWeight: 700 }}>Deck gelöscht, bitte ein anderes wählen</Typography>}
        {former && <Typography variant="body2" sx={{ color: 'text.secondary' }}>Ehemaliges Mitglied · nur erfasste Zuordnung</Typography>}
        {deck && archived && <Typography variant="body2" sx={{ color: 'text.secondary' }}>Archiviertes Deck · nur erfasste Zuordnung</Typography>}
      </Box>
      {done && !(fixed && former) && <IconButton id={`game-${seatKey}-toggle`} disabled={busy} aria-expanded={expanded} aria-controls={`game-${seatKey}-details`}
        aria-label={`Spieler ${position} ${expanded ? 'einklappen' : 'bearbeiten'}`} sx={{ width: 48, height: 48, flexShrink: 0, color: 'text.primary',
          '&:hover': { bgcolor: 'interaction.hover' }, '&.Mui-focusVisible': focusOutline }}
        onClick={onToggle}>
        <Chevron up={expanded} />
      </IconButton>}
    </Box>
    {/* Collapsed details leave the accessibility tree and tab order at once; the height animation is visual only. */}
    <Collapse in={expanded} timeout={reduced ? 0 : EXPAND_MS} unmountOnExit>
      <Stack id={`game-${seatKey}-details`} inert={!expanded} aria-hidden={expanded ? undefined : true} sx={{ px: 1.5, pl: 2.5, pb: 1.5, gap: 1 }}>
        {error && <Typography color="error" role="alert" variant="body2">{error}</Typography>}
        {/* Compact labels so the three actions share one row from 375px; narrower phones wrap the deck button. */}
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.75 }}>
          <Stack direction="row" useFlexGap sx={{ flex: 1, minWidth: 0, gap: 0.75, flexWrap: 'wrap', '& .MuiButton-root': { px: 1, fontSize: '0.9375rem' } }}>
            {!fixed && <Button id={`game-${seatKey}-member`} color="secondary" variant="outlined" disabled={busy} onClick={onChangeMember}>Mitglied ändern</Button>}
            {!former && <Button id={`game-${seatKey}-deck`} color="secondary" variant={deck ? 'outlined' : 'contained'} disabled={busy}
              onClick={onChangeDeck}>{deck ? 'Deck ändern' : deletedDeck ? 'Deck wählen' : 'Deck auswählen'}</Button>}
          </Stack>
          {/* Icon-only to save width; the accessible name keeps the full wording. */}
          {!fixed && <IconButton disabled={busy} aria-label={`Spieler ${position} entfernen`} onClick={onRemove}
            sx={{ width: 48, height: 48, flexShrink: 0, color: 'text.secondary', '&:hover': { bgcolor: 'interaction.hover' }, '&.Mui-focusVisible': focusOutline }}>
            <Trash />
          </IconButton>}
        </Box>
      </Stack>
    </Collapse>
    {(done || fixed) && result && <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mx: 1.5, ml: 2.5, py: 1.25, borderTop: '1px solid', borderColor: 'divider' }}>
      <Typography sx={{ color: 'text.secondary', whiteSpace: 'nowrap', flexShrink: 0 }}>Startplatz {startSeat}</Typography>
      <ResultControl key={result.mode} {...result} name={name} busy={busy} onDraw={onDraw} onResult={onResult} />
    </Box>}
  </>
}

function Chevron({ up }: { up: boolean }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"
    style={{ transform: up ? 'rotate(180deg)' : undefined }}><path d="m6 9 6 6 6-6" /></svg>
}

function Trash() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg>
}

function Trophy() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M7 3h10l-1 8a4 4 0 0 1-8 0L7 3ZM7 5H3v3a4 4 0 0 0 5 4m9-7h4v3a4 4 0 0 1-5 4M12 15v6m-4 0h8" /></svg>
}

function ResultControl({ mode, draft, name, count, busy, hasWinner, onResult, onDraw }: {
  mode: OutcomeMode; draft: OutcomeDraft; name: string; count: number; busy: boolean; hasWinner: boolean
  onResult: (value: OutcomeValue) => void; onDraw: (value: boolean | undefined) => void
}) {
  const field = { minWidth: 0, flex: '0 1 220px', '& select': { minHeight: 24, py: 1.25, pl: { xs: 1.25, sm: 1.75 }, fontSize: { xs: '0.9375rem', sm: '1rem' } } }
  if (mode === 'DRAW') {
    return <TextField select size="small" value={draft.draw === undefined ? '' : draft.draw ? 'IN' : 'OUT'} disabled={busy} sx={field}
      slotProps={{ select: { native: true }, htmlInput: { 'aria-label': `Ergebnis für ${name}` } }}
      onChange={event => onDraw(event.target.value === '' ? undefined : event.target.value === 'IN')}>
      <option value="">Status wählen</option>
      <option value="IN">Noch im Spiel</option>
      <option value="OUT">Ausgeschieden</option>
    </TextField>
  }
  const value = outcomeValue(draft, mode)
  if (value === 1) {
    return <Box role="img" aria-label={`${name}: Sieger des Spiels, Platz 1`} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, minHeight: 44,
      border: '2px solid', borderColor: 'secondary.main', borderRadius: 1, color: 'secondary.main', fontWeight: 700, whiteSpace: 'nowrap' }}>
      <Trophy /><span aria-hidden="true">Sieger · Platz 1</span>
    </Box>
  }
  if (!hasWinner && value === undefined) {
    return <Button variant="outlined" color="secondary" disabled={busy} aria-label={`${name}: Sieger des Spiels`} onClick={() => onResult(1)}
      startIcon={<Trophy />}>Sieger des Spiels</Button>
  }
  const first = mode === 'WIN' ? 2 : 3
  const places = Array.from({ length: Math.max(0, count - first + 1) }, (_, i) => i + first)
  if (typeof value === 'number' && !places.includes(value)) places.push(value)
  return <TextField select size="small" value={value === undefined ? '' : String(value)} disabled={busy} sx={field}
    slotProps={{ select: { native: true }, htmlInput: { 'aria-label': `Ergebnis für ${name}` } }}
    onChange={event => {
      const raw = event.target.value
      onResult(raw === '' ? undefined : raw === 'WINNER' ? 1 : raw === 'SURVIVOR' ? 'SURVIVOR' : Number(raw))
    }}>
    <option value="">Keine Platzierung</option>
    <option value="WINNER">Sieger des Spiels</option>
    {mode === 'ALTERNATE' && <option value="SURVIVOR">Noch im Spiel · Platz 2</option>}
    {places.map(place => <option key={place} value={String(place)}>Platz {place}</option>)}
  </TextField>
}
