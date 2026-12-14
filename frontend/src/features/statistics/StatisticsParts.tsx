import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Alert, Box, Button, Skeleton, Stack, Typography } from '@mui/material'
import type { DeckStatistics, PlayerCount, SeatStatistics } from './api'
import { RateChannel, RateFigure, StatisticsSeal } from './RateChannel'
import { BronzePlate } from './BronzePlate'
import { engraved } from './bronzeSx'
import { useRateMotion } from './statisticsMotion'
import { countsText, type StatisticsLoad } from './statisticsData'

const focusRing = { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 }
const visuallyHidden = { position: 'absolute', width: '1px', height: '1px', margin: '-1px', p: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 } as const

export function BackLink({ to, state, children }: { to: string; state?: unknown; children: ReactNode }) {
  return <Button component={Link} to={to} state={state} color="secondary"
    sx={{ alignSelf: 'flex-start', px: 0.5, color: 'text.primary' }}>
    <Box component="span" aria-hidden="true" sx={{ mr: 1 }}>‹</Box>{children}
  </Button>
}

/** Announces loading/results to assistive technology and offers explicit retry. */
export function LoadFeedback({ load, onRetry }: { load: StatisticsLoad; onRetry: () => void }) {
  return <>
    <Typography role="status" sx={visuallyHidden}>
      {load.status === 'loading' ? 'Statistiken werden geladen…' : load.status === 'ready' ? 'Statistiken geladen.' : ''}
    </Typography>
    {load.status === 'error' && <Alert severity="error" action={<Button color="inherit" onClick={onRetry}>Erneut versuchen</Button>}
      sx={{ alignItems: 'center', '& .MuiAlert-action': { pt: 0 } }}>
      Die Statistiken konnten nicht geladen werden.
    </Alert>}
  </>
}

const reducedMotion = { '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }
export function SkeletonLines({ rows = 3 }: { rows?: number }) {
  return <Stack aria-hidden="true" sx={{ gap: 1.5 }}>
    {Array.from({ length: rows }, (_, index) => <Box key={index}>
      <Skeleton variant="text" width="60%" sx={reducedMotion} />
      <Skeleton variant="text" width="40%" sx={reducedMotion} />
      <Skeleton variant="rounded" height={8} sx={reducedMotion} />
    </Box>)}
  </Stack>
}
/**
 * Report-shaped bronze placeholders (#446, #495, #496): one plate per report, its placeholder entries
 * separated by engraved lines and shaped like the compact entries: a seal row (players, Mana
 * colours), an artwork row (decks) or a table-size section of upright channels (starting seats).
 */
export function SkeletonCards({ count, shape = 'row' }: { count: number; shape?: 'row' | 'deck' | 'seats' }) {
  return <BronzePlate seed="skeleton-list" aria-hidden="true">
    {Array.from({ length: count }, (_, index) => <Box key={index} sx={{ px: 2, py: shape === 'seats' ? 2 : 1.25, ...(index > 0 && engraved.top) }}>
      {shape === 'seats' ? <SkeletonSeats /> : <SkeletonRow artwork={shape === 'deck'} />}
    </Box>)}
  </BronzePlate>
}

function SkeletonRow({ artwork }: { artwork: boolean }) {
  return <Stack direction="row" sx={{ gap: 1.5, alignItems: artwork ? 'flex-start' : 'center' }}>
    {artwork ? <Skeleton variant="rounded" width={40} height={50} sx={reducedMotion} /> : <Skeleton variant="circular" width={30} height={30} sx={reducedMotion} />}
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Skeleton variant="text" width="55%" sx={reducedMotion} />
      {artwork && <Skeleton variant="text" width="40%" sx={reducedMotion} />}
      <Skeleton variant="rounded" height={8} sx={{ ...reducedMotion, mt: 0.75 }} />
    </Box>
  </Stack>
}

function SkeletonSeats() {
  return <>
    <Skeleton variant="text" width="45%" sx={reducedMotion} />
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', justifyItems: 'center', mt: 1.5 }}>
      {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} variant="rounded" width={14} height={88} sx={reducedMotion} />)}
    </Box>
  </>
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <BronzePlate seed="empty" p={2}><Typography>{children}</Typography></BronzePlate>
}

const playerCounts: (PlayerCount | undefined)[] = [undefined, 2, 3, 4, 5, 6]
/** The shared Alle/2/3/4/5/6 segmented radio group; native radios provide
 * keyboard arrows and screen-reader semantics. Narrow phones use 3 × 2. */
export function PlayerCountControl({ value, onChange }: { value?: PlayerCount; onChange: (value: PlayerCount | undefined) => void }) {
  const name = useId()
  // WebKit can drop :focus-visible when native arrows move between radios. As in the
  // approved Playground pattern, keyboard input in the group keeps the ring on the
  // focused option until pointer input or focus leaves the group.
  const [keyboardFocus, setKeyboardFocus] = useState(false)
  return <Box component="fieldset" data-keyboard-focus={keyboardFocus} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}
    onKeyDown={event => { if (event.key.startsWith('Arrow') || event.key === ' ' || event.key === 'Tab') setKeyboardFocus(true) }}
    onPointerDown={() => setKeyboardFocus(false)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocus(false) }}>
    <Typography component="legend" variant="body2" sx={{ color: 'text.secondary', mb: 0.5, p: 0 }}>Spielerzahl</Typography>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 0.5, p: 0.5, border: '1px solid', borderColor: 'text.secondary', borderRadius: 2, bgcolor: 'background.paper',
      '@media (max-width: 360px)': { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' } }}>
      {playerCounts.map(count => {
        const checked = value === count
        return <Box component="label" key={count ?? 'all'} sx={{ position: 'relative', display: 'grid', placeItems: 'center', minHeight: 44, minWidth: 0, borderRadius: 1.5, cursor: 'pointer',
          fontVariantNumeric: 'tabular-nums', fontWeight: checked ? 700 : 400, color: checked ? 'secondary.contrastText' : 'text.primary',
          bgcolor: checked ? 'secondary.main' : 'transparent', '&:hover': checked ? undefined : { bgcolor: 'interaction.hover' }, '&:has(input:focus-visible)': focusRing,
          '[data-keyboard-focus=true] &:has(input:focus)': focusRing }}>
          <Box component="input" type="radio" name={name} value={count ?? ''} checked={checked} onChange={() => onChange(count)}
            sx={{ position: 'absolute', inset: 0, m: 0, opacity: 0, cursor: 'pointer' }} />
          {count ?? 'Alle'}
        </Box>
      })}
    </Box>
  </Box>
}

/** Quiet, on-request identifier disclosure for otherwise ambiguous visible rows. */
export function IdentityDisclosure({ id, open, onToggle, label, lines }: {
  id: string; open: boolean; onToggle: () => void; label: string; lines: [string, string][]
}) {
  return <Box sx={{ mt: 1, pt: 0.5, ...engraved.top }}>
    <Button color="secondary" aria-expanded={open} aria-controls={id} aria-label={`Kennung ${open ? 'verbergen' : 'anzeigen'}: ${label}`} onClick={onToggle}
      sx={{ px: 0.5, width: '100%', justifyContent: 'space-between', fontWeight: 400, color: 'text.secondary' }}>
      Kennung {open ? 'verbergen' : 'anzeigen'}<Box component="span" aria-hidden="true">{open ? '▴' : '▾'}</Box>
    </Button>
    <Box id={id} hidden={!open} sx={{ overflowWrap: 'break-word', px: 0.5 }}>
      {open && lines.map(([name, value]) => <Typography key={name} variant="body2">{name}: {value}</Typography>)}
    </Box>
  </Box>
}

/** Commander name(s) as the dominant deck title; every Commander wraps on its own line. `dense` tightens the lines (the compact report rows, #496). */
export function CommanderTitle({ deck, component = 'span', dense = false }: { deck: DeckStatistics; component?: 'span' | 'h4'; dense?: boolean }) {
  return <Typography component={component} sx={{ fontWeight: 700, fontSize: '1.0625rem', m: 0, minWidth: 0, overflowWrap: 'break-word', ...(dense && { lineHeight: 1.3 }) }}>
    {deck.commanders.map(commander => <Box component="span" key={commander.position} sx={{ display: 'block' }}>{commander.name}</Box>)}
  </Typography>
}

/** A seat row (reports and the landing teaser, #411); a null rate means no observations:
 * no channel, never shown as 0 %. Outside a report's motion scope it is static.
 * As in the other reports, the channel spans the full row below the text. The motion
 * follows the visual place (section slot and seat), not the table size: when another
 * table size takes a section's place, its seats animate from the values shown there.
 * Bubbles are for the report only; the teaser channel stays static. */
export function SeatRow({ slot, tableSize, seat, bubbles = false }: { slot: number; tableSize: PlayerCount; seat: SeatStatistics; bubbles?: boolean }) {
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLLIElement>(`seat-${slot}-${seat.startPosition}`, seat.winRatePercent)
  return <Box component="li" ref={rowRef} sx={{ minWidth: 0 }}>
    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', minWidth: 0 }}>
      <StatisticsSeal label={String(seat.startPosition)} size={32} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Typography sx={{ fontWeight: 600 }}>Startplatz {seat.startPosition}</Typography>
          {seat.winRatePercent === null
            ? <Typography variant="body2" sx={{ color: 'text.secondary', flexShrink: 0 }}>Keine Beobachtung</Typography>
            : <RateFigure value={seat.winRatePercent} counter={counterRef} />}
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{countsText(seat.games, seat.wins)}</Typography>
      </Box>
    </Stack>
    {seat.winRatePercent !== null && <Box sx={{ mt: 0.75 }}>
      <RateChannel value={seat.winRatePercent} liquid="neutral" seed={`${tableSize}-${seat.startPosition}`} fill={fillRef} bubbles={bubbles} />
    </Box>}
  </Box>
}
