import { useState, type ReactNode, type Ref } from 'react'
import { useLocation } from 'react-router'
import { Box, Button, Chip, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography, useMediaQuery, useTheme } from '@mui/material'
import type { DeckStatistics, GroupStatistics, ManaStatistics, PlayerCount, PlayerStatistics } from './api'
import { groupUrl } from '../groups/groupNavigation'
import { countsText, useAllGroupStatistics } from './statisticsData'
import {
  ambiguousDecks, ambiguousPlayers, observedSections, ownerLabel, playerLabel, rankedColors, sealInitial, sectionGames, sortDecks, sortPlayers,
  type DeckColumn, type PlayerColumn, type ReportSort, type SortDirection,
} from './statisticsOrder'
import { chooserState, reportOrigin, reportTitles, statisticsUrl, useStatisticsMemory, type StatisticsPresentation, type StatisticsReport } from './statisticsState'
import type { Theme } from '@mui/material/styles'
import { BronzePlate } from './BronzePlate'
import { doubleEngraved, engraved, movingBacking } from './bronzeSx'
import { BackLink, CommanderTitle, EmptyState, IdentityDisclosure, LoadFeedback, PlayerCountControl, SeatRow, SkeletonCards } from './StatisticsParts'
import { DeckSeals, RateChannel, RateFigure, StatisticsSeal } from './RateChannel'
import { deckIdentity, type Liquid } from './statisticsColors'
import { createMotionStore, useRateMotion } from './statisticsMotion'
import { StatisticsMotionScope } from './StatisticsMotionScope'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'

const subtitles: Record<StatisticsReport, string> = {
  players: 'Alle Spieler mit aufgezeichneten Partien',
  decks: 'Alle Decks mit aufgezeichneten Partien',
  'starting-seats': 'Startplätze je Tischgröße getrennt',
  'mana-colors': 'Farbidentitäten gespielter Decks',
}
const chartNotes = {
  'starting-seats': 'Nur Tischgrößen mit aufgezeichneten Startplätzen',
  'mana-colors': 'Mehrfarbige Decks zählen je enthaltener Farbe. Spiele = Farbauftritte, nicht eindeutige Partien.',
}
const subset = (playerCount?: PlayerCount) => playerCount ? `für ${playerCount}-Spieler-Partien ` : ''

/** One focused, read-only report with the shared player-count filter. Filter and
 * sorts are in-memory group-session choices; a fresh page load starts at defaults.
 * All six filters are read on entry, so a filter change animates without loading. */
export default function StatisticsReportPage({ groupId, report, onAccessError }: {
  groupId: string; report: StatisticsReport; onAccessError: (error: unknown) => void
}) {
  const location = useLocation()
  const memory = useStatisticsMemory(groupId)
  const [presentation, setPresentation] = useState<StatisticsPresentation>(memory.read)
  const [disclosed, setDisclosed] = useState<Set<string>>(() => new Set())
  const [motion] = useState(createMotionStore)
  // All filters are read on entry (the selected one first); switching shows the result at once.
  const { load, retry } = useAllGroupStatistics(groupId, presentation.playerCount, onAccessError)
  function change(patch: Partial<StatisticsPresentation>) {
    memory.update(patch)
    setPresentation(current => ({ ...current, ...patch }))
  }
  const toggle = (id: string) => setDisclosed(current => {
    const next = new Set(current)
    if (!next.delete(id)) next.add(id)
    return next
  })
  const origin = reportOrigin(location.state)
  const back = origin.kind === 'overview' ? <BackLink to={groupUrl(groupId)}>Zurück zur Übersicht</BackLink>
    : origin.kind === 'chooser' ? <BackLink to={statisticsUrl(groupId, 'chooser')} state={chooserState(origin.expanded)}>Zurück zu Statistiken</BackLink>
      : <BackLink to={statisticsUrl(groupId)}>Zurück zu Statistiken</BackLink>
  const { playerCount } = presentation
  return <Stack component="section" aria-labelledby="statistics-report-heading" sx={{ gap: 2, minWidth: 0 }}>
    <ParchmentSheet><Stack sx={{ gap: 1.5 }}>
      {back}
      <Box>
        <Typography component="h3" variant="h5" id="statistics-report-heading" sx={{ overflowWrap: 'break-word' }}>{reportTitles[report]}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>{subtitles[report]}</Typography>
      </Box>
      <PlayerCountControl value={playerCount} onChange={value => { motion.capture(); change({ playerCount: value }) }} />
      {(report === 'starting-seats' || report === 'mana-colors') &&
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{chartNotes[report]}</Typography>}
    </Stack></ParchmentSheet>
    <LoadFeedback load={load} onRetry={() => { motion.retire(); retry() }} />
    <StatisticsMotionScope store={motion}>
    {report === 'players' && <PlayerReport groupId={groupId} load={load.status === 'ready' ? load.data.players : null} loading={load.status === 'loading'}
      playerCount={playerCount} sort={presentation.players} onSort={players => { motion.settle(); change({ players }) }} disclosed={disclosed} onToggle={toggle} />}
    {report === 'decks' && <DeckReport groupId={groupId} load={load.status === 'ready' ? load.data.decks : null} loading={load.status === 'loading'}
      playerCount={playerCount} sort={presentation.decks} onSort={decks => { motion.settle(); change({ decks }) }} disclosed={disclosed} onToggle={toggle} />}
    {report === 'starting-seats' && <SeatReport data={load.status === 'ready' ? load.data : null} loading={load.status === 'loading'} playerCount={playerCount} />}
    {report === 'mana-colors' && <ManaReport data={load.status === 'ready' ? load.data : null} loading={load.status === 'loading'} playerCount={playerCount} />}
    </StatisticsMotionScope>
  </Stack>
}

type Column<Name extends string> = { column: Name; label: string; numeric: boolean }
const numeric = [{ column: 'games', label: 'Spiele', numeric: true }, { column: 'wins', label: 'Siege', numeric: true }, { column: 'winRate', label: 'Siegrate', numeric: true }] as const
const playerColumns: Column<PlayerColumn>[] = [{ column: 'name', label: 'Spieler', numeric: false }, ...numeric]
const deckColumns: Column<DeckColumn>[] = [{ column: 'name', label: 'Deckname', numeric: false }, { column: 'owner', label: 'Besitzer', numeric: false }, ...numeric]
const selectStyle = {
  width: '100%', minWidth: 0, minHeight: 48, px: 1, border: '1px solid', borderColor: 'text.secondary', borderRadius: 1, font: 'inherit',
  color: 'text.primary', bgcolor: 'background.paper', colorScheme: 'light', '&:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 },
}

/** Mobile sorting: explicit column selector and direction control. */
function SortControls<Name extends string>({ id, columns, sort, onSort }: { id: string; columns: Column<Name>[]; sort: ReportSort<Name>; onSort: (sort: ReportSort<Name>) => void }) {
  return <ParchmentSheet><Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5,
    '@media (max-width: 360px)': { gridTemplateColumns: 'minmax(0, 1fr)', gap: 1 } }}>
    <Box sx={{ display: 'grid', gap: 0.5, minWidth: 0 }}>
      <Typography component="label" htmlFor={`${id}-column`} variant="body2">Sortieren nach</Typography>
      <Box component="select" id={`${id}-column`} value={sort.column} onChange={event => onSort({ ...sort, column: event.target.value as Name })} sx={selectStyle}>
        {columns.map(column => <option key={column.column} value={column.column}>{column.label}</option>)}
      </Box>
    </Box>
    <Box sx={{ display: 'grid', gap: 0.5, minWidth: 0 }}>
      <Typography component="label" htmlFor={`${id}-direction`} variant="body2">Reihenfolge</Typography>
      <Box component="select" id={`${id}-direction`} value={sort.direction} onChange={event => onSort({ ...sort, direction: event.target.value as SortDirection })} sx={selectStyle}>
        <option value="descending">Absteigend</option>
        <option value="ascending">Aufsteigend</option>
      </Box>
    </Box>
  </Box></ParchmentSheet>
}

/** Desktop sorting: semantic sortable header buttons with aria-sort. */
function SortHeader<Name extends string>({ column, sort, onSort, width }: { column: Column<Name>; sort: ReportSort<Name>; onSort: (sort: ReportSort<Name>) => void; width?: string }) {
  const active = sort.column === column.column
  return <TableCell component="th" scope="col" aria-sort={active ? sort.direction : undefined} sx={{ width }}>
    <Button color="secondary" onClick={() => onSort(active
      ? { column: column.column, direction: sort.direction === 'ascending' ? 'descending' : 'ascending' }
      : { column: column.column, direction: column.numeric ? 'descending' : 'ascending' })}
      sx={{ p: 0.5, minWidth: 0, textAlign: 'left', justifyContent: 'flex-start' }}>
      {column.label}{active && <Box component="span" aria-hidden="true">{sort.direction === 'ascending' ? ' ↑' : ' ↓'}</Box>}
    </Button>
  </TableCell>
}

// Rows are separated by engraved lines: the dark cell border, and a light edge on top of the next row's cells (#446).
const tableStyle = {
  width: '100%', tableLayout: 'fixed', '& th, & td': { px: 1, py: 1.5, verticalAlign: 'top', borderColor: 'divider', overflowWrap: 'break-word' }, '& td': { fontVariantNumeric: 'tabular-nums' },
  '& tbody tr > *': { boxShadow: (theme: Theme) => `inset 0 1px 0 ${theme.palette.bronze.engraveLight}` }, '& tbody tr:last-of-type > *': { borderBottom: 0 },
} as const
const plateList = { listStyle: 'none', p: 0, m: 0, gap: 0, minWidth: 0 } as const
/**
 * One entry of a report list on its shared plate (#495): below the previous entry's engraved
 * line, transparent at rest, and carrying an opaque copy of the plate while it moves.
 */
const plateEntry = (plate: string, first: boolean, padding: { px: number; py: number }) =>
  ({ ...padding, minWidth: 0, ...(!first && engraved.top), ...movingBacking(plate) })
const playerPlate = 'players-list'
const deckPlate = 'decks-list'

/** Exact rate above the liquid channel; both follow the row's motion. */
function RateCell({ value, liquid, seed, fillRef, counterRef }: { value: number; liquid: Liquid; seed: string; fillRef: Ref<HTMLElement>; counterRef: Ref<HTMLElement> }) {
  return <TableCell>
    <Box sx={{ mb: 0.75 }}><RateFigure value={value} counter={counterRef} /></Box>
    <RateChannel value={value} liquid={liquid} seed={seed} fill={fillRef} bubbles />
  </TableCell>
}

type RowReport<Row, Name extends string> = {
  groupId: string; load: Row[] | null; loading: boolean; playerCount?: PlayerCount
  sort: ReportSort<Name>; onSort: (sort: ReportSort<Name>) => void; disclosed: Set<string>; onToggle: (id: string) => void
}

function useDesktop() {
  const theme = useTheme()
  return useMediaQuery(theme.breakpoints.up('md'))
}

function PlayerReport({ groupId, load, loading, playerCount, sort, onSort, disclosed, onToggle }: RowReport<PlayerStatistics, PlayerColumn>) {
  const desktop = useDesktop()
  const rows = load ? sortPlayers(load, sort) : []
  const ambiguous = ambiguousPlayers(rows)
  const disclosure = (player: PlayerStatistics, index: number) => {
    if (!ambiguous.has(player.userId)) return null
    const id = `statistics-id-${groupId}-player-${player.userId}`
    return <IdentityDisclosure id={id} open={disclosed.has(id)} onToggle={() => onToggle(id)} label={`${playerLabel(player)}, Eintrag ${index + 1}`}
      lines={[['Spielerkennung', player.userId]]} />
  }
  return <>
    {!desktop && <SortControls id={`statistics-players-${groupId}`} columns={playerColumns} sort={sort} onSort={onSort} />}
    {loading && <SkeletonCards count={3} />}
    {load && (rows.length === 0 ? <EmptyState>{playerCount ? `Keine Spielerstatistiken ${subset(playerCount)}vorhanden.` : 'Noch keine Spielerstatistiken. Erfasst ein Spiel in dieser Gruppe, um Ergebnisse zu sehen.'}</EmptyState>
      : desktop ? <BronzePlate seed="players-table" p={1}><Table aria-label="Spielerstatistiken" sx={tableStyle}>
        <TableHead><TableRow>{playerColumns.map(column => <SortHeader key={column.column} column={column} sort={sort} onSort={onSort} width={column.column === 'name' ? '40%' : column.column === 'winRate' ? '24%' : undefined} />)}</TableRow></TableHead>
        <TableBody>{rows.map((player, index) => <PlayerTableRow key={player.userId} player={player} disclosure={disclosure(player, index)} />)}</TableBody>
      </Table></BronzePlate>
      : <BronzePlate seed={playerPlate}><Stack component="ul" aria-label="Spielerstatistiken" sx={plateList}>
        {rows.map((player, index) => <PlayerCard key={player.userId} player={player} first={index === 0} disclosure={disclosure(player, index)} />)}
      </Stack></BronzePlate>)}
  </>
}

function PlayerTableRow({ player, disclosure }: { player: PlayerStatistics; disclosure: ReactNode }) {
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLTableRowElement>(`player-${player.userId}`, player.winRatePercent)
  const label = playerLabel(player)
  return <TableRow ref={rowRef}>
    <TableCell component="th" scope="row" sx={{ fontWeight: 600 }}>
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', minWidth: 0 }}><StatisticsSeal label={sealInitial(label)} size={32} /><Box sx={{ minWidth: 0 }}>{label}</Box></Stack>
      {disclosure}
    </TableCell>
    <TableCell>{player.games}</TableCell><TableCell>{player.wins}</TableCell>
    <RateCell value={player.winRatePercent} liquid="neutral" seed={player.userId} fillRef={fillRef} counterRef={counterRef} />
  </TableRow>
}

function PlayerCard({ player, first, disclosure }: { player: PlayerStatistics; first: boolean; disclosure: ReactNode }) {
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLLIElement>(`player-${player.userId}`, player.winRatePercent)
  const label = playerLabel(player)
  return <Box component="li" ref={rowRef} sx={plateEntry(playerPlate, first, { px: 2, py: 2 })}>
    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
      <StatisticsSeal label={sealInitial(label)} />
      <Stack direction="row" sx={{ flex: 1, minWidth: 0, gap: 1, justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Typography component="h4" variant="h6" sx={{ fontSize: '1.125rem', minWidth: 0, overflowWrap: 'break-word' }}>{label}</Typography>
        <RateFigure value={player.winRatePercent} counter={counterRef} size="1.125rem" />
      </Stack>
    </Stack>
    <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5, mb: 1 }}>{countsText(player.games, player.wins)}</Typography>
    <RateChannel value={player.winRatePercent} liquid="neutral" seed={player.userId} fill={fillRef} bubbles />
    {disclosure}
  </Box>
}

function ArchivedChip() {
  return <Chip size="small" label="Archiviert" variant="outlined" sx={{ flexShrink: 0, color: 'text.secondary', borderColor: 'text.secondary' }} />
}

function DeckReport({ groupId, load, loading, playerCount, sort, onSort, disclosed, onToggle }: RowReport<DeckStatistics, DeckColumn>) {
  const desktop = useDesktop()
  const rows = load ? sortDecks(load, sort) : []
  const ambiguous = ambiguousDecks(rows)
  const disclosure = (deck: DeckStatistics, index: number) => {
    if (!ambiguous.has(deck.deckId)) return null
    const id = `statistics-id-${groupId}-deck-${deck.deckId}`
    return <IdentityDisclosure id={id} open={disclosed.has(id)} onToggle={() => onToggle(id)} label={`Deck ${deck.name}, Eintrag ${index + 1}`}
      lines={[['Deckkennung', deck.deckId], ['Besitzerkennung', deck.ownerUserId]]} />
  }
  return <>
    {!desktop && <SortControls id={`statistics-decks-${groupId}`} columns={deckColumns} sort={sort} onSort={onSort} />}
    {loading && <SkeletonCards count={3} rows={1} />}
    {load && (rows.length === 0 ? <EmptyState>{playerCount ? `Keine Deckstatistiken ${subset(playerCount)}vorhanden.` : 'Noch keine Deckstatistiken. Erfasst ein Spiel in dieser Gruppe, um Ergebnisse zu sehen.'}</EmptyState>
      : desktop ? <BronzePlate seed="decks-table" p={1}><Table aria-label="Deckstatistiken" sx={tableStyle}>
        <TableHead><TableRow>{deckColumns.map(column => <SortHeader key={column.column} column={column} sort={sort} onSort={onSort}
          width={column.column === 'name' ? '34%' : column.column === 'owner' ? '18%' : column.column === 'winRate' ? '20%' : undefined} />)}</TableRow></TableHead>
        <TableBody>{rows.map((deck, index) => <DeckTableRow key={deck.deckId} deck={deck} disclosure={disclosure(deck, index)} />)}</TableBody>
      </Table></BronzePlate>
      : <BronzePlate seed={deckPlate}><Stack component="ul" aria-label="Deckstatistiken" sx={plateList}>
        {rows.map((deck, index) => <DeckCard key={deck.deckId} deck={deck} first={index === 0} disclosure={disclosure(deck, index)} />)}
      </Stack></BronzePlate>)}
  </>
}

function DeckTableRow({ deck, disclosure }: { deck: DeckStatistics; disclosure: ReactNode }) {
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLTableRowElement>(`deck-${deck.deckId}`, deck.winRatePercent)
  const identity = deckIdentity(deck)
  return <TableRow ref={rowRef}>
    <TableCell component="th" scope="row">
      <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'flex-start' }}><CommanderTitle deck={deck} />{deck.archived && <ArchivedChip />}</Stack>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>Deck: {deck.name}</Typography>
      <Box sx={{ mt: 0.75 }}><DeckSeals identity={identity} size={22} /></Box>
      {disclosure}
    </TableCell>
    <TableCell>{ownerLabel(deck)}</TableCell><TableCell>{deck.games}</TableCell><TableCell>{deck.wins}</TableCell>
    <RateCell value={deck.winRatePercent} liquid={identity} seed={deck.deckId} fillRef={fillRef} counterRef={counterRef} />
  </TableRow>
}

function DeckCard({ deck, first, disclosure }: { deck: DeckStatistics; first: boolean; disclosure: ReactNode }) {
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLLIElement>(`deck-${deck.deckId}`, deck.winRatePercent)
  const identity = deckIdentity(deck)
  return <Box component="li" ref={rowRef} sx={plateEntry(deckPlate, first, { px: 2, py: 2 })}>
    <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
      <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1.5 }}>Commander</Typography>
      {deck.archived && <ArchivedChip />}
    </Stack>
    <CommanderTitle deck={deck} component="h4" />
    {/* Own line: up to five seals never squeeze the label or the title on narrow cards. */}
    <Box sx={{ mt: 0.75 }}><DeckSeals identity={identity} /></Box>
    <Typography sx={{ color: 'text.secondary', mt: 1, overflowWrap: 'break-word' }}>Deck: {deck.name}</Typography>
    <Typography variant="body2" sx={{ color: 'text.secondary', overflowWrap: 'break-word' }}>Besitzer: {ownerLabel(deck)}</Typography>
    <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'baseline', mt: 1.5, mb: 0.75 }}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{countsText(deck.games, deck.wins)}</Typography>
      <RateFigure value={deck.winRatePercent} counter={counterRef} size="1.125rem" />
    </Stack>
    <RateChannel value={deck.winRatePercent} liquid={identity} seed={deck.deckId} fill={fillRef} bubbles />
    {disclosure}
  </Box>
}

type ChartReport = { data: GroupStatistics | null; loading: boolean; playerCount?: PlayerCount }

/**
 * Separate sections per observed table size, seats in natural order; never pooled. All sections
 * share one plate (#495): a double engraving between sections (vertical between the two desktop
 * columns, horizontal between stacked sections), a single engraved line between seats.
 */
function SeatReport({ data, loading, playerCount }: ChartReport) {
  const sections = data ? observedSections(data.startPositions) : []
  return <>
    {loading && <SkeletonCards count={1} rows={4} />}
    {data && (sections.length === 0 ? <EmptyState>{playerCount ? `Keine Startplatzdaten ${subset(playerCount)}vorhanden.` : 'Noch keine Startplätze aufgezeichnet.'}</EmptyState>
      : <BronzePlate seed="starting-seats"><Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
        {sections.map((section, slot) => <Box key={section.playerCount} component="section" aria-labelledby={`seat-section-${section.playerCount}`}
          sx={(theme: Theme) => ({ p: 2, minWidth: 0,
            [theme.breakpoints.down('md')]: doubleEngraved({ top: slot > 0 }),
            [theme.breakpoints.up('md')]: doubleEngraved({ top: slot >= 2, left: slot % 2 === 1 }) })}>
          <Typography component="h4" variant="h6" id={`seat-section-${section.playerCount}`} sx={{ pb: 1, mb: 1.5, ...engraved.bottom }}>
            {section.playerCount} Spieler · {sectionGames(section)} Partien
          </Typography>
          <Stack component="ul" aria-label={`Startplätze bei ${section.playerCount} Spielern`} sx={{ ...plateList, '& > li + li': { mt: 1.5, pt: 1.5, ...engraved.top } }}>
            {section.seats.map(seat => <SeatRow key={seat.startPosition} slot={slot} tableSize={section.playerCount} seat={seat} bubbles />)}
          </Stack>
        </Box>)}
      </Box></BronzePlate>)}
  </>
}

const colorNames: Record<ManaStatistics['color'], string> = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün', C: 'Farblos' }

/** Compact single list of observed colors, ranked by actual win ratio. */
function ManaReport({ data, loading, playerCount }: ChartReport) {
  const colors = data ? rankedColors(data.manaColors).filter(row => row.games > 0) : []
  return <>
    {loading && <SkeletonCards count={6} rows={1} compact />}
    {data && (colors.length === 0 ? <EmptyState>{playerCount ? `Keine Manafarben ${subset(playerCount)}vorhanden.` : 'Noch keine Manafarben aufgezeichnet.'}</EmptyState>
      : <BronzePlate seed={manaPlate}><Stack component="ul" aria-label="Siegrate nach Manafarbe" sx={plateList}>
        {colors.map((row, index) => <ManaRow key={row.color} row={row} first={index === 0} />)}
      </Stack></BronzePlate>)}
  </>
}

const manaPlate = 'mana-colors'

/**
 * One colour row on the shared Mana plate (#446), below the previous row's engraved line.
 * Transparent at rest; while it moves to a new rank it carries an opaque copy of the plate.
 */
function ManaRow({ row, first }: { row: ManaStatistics; first: boolean }) {
  // Only observed colors are listed, so the rate is present.
  const rate = row.winRatePercent!
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLLIElement>(`mana-${row.color}`, rate)
  return <Box component="li" ref={rowRef} data-color={row.color} sx={plateEntry(manaPlate, first, { px: 1.5, py: 1.25 })}>
    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', minWidth: 0 }}>
      <StatisticsSeal label={row.color} tone={row.color} size={40} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Typography sx={{ fontWeight: 600 }}>{colorNames[row.color]}</Typography>
          <RateFigure value={rate} counter={counterRef} />
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{countsText(row.games, row.wins)}</Typography>
      </Box>
    </Stack>
    <Box sx={{ mt: 0.75 }}><RateChannel value={rate} liquid={[row.color]} seed={row.color} fill={fillRef} bubbles /></Box>
  </Box>
}
