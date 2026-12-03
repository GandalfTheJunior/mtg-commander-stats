import { useState, type ReactNode, type Ref } from 'react'
import { useLocation } from 'react-router'
import { Box, Button, Card, Chip, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography, useMediaQuery, useTheme } from '@mui/material'
import type { DeckStatistics, GroupStatistics, ManaStatistics, PlayerCount, PlayerStatistics, SeatStatistics } from './api'
import { groupUrl } from '../groups/groupNavigation'
import { countsText, useAllGroupStatistics } from './statisticsData'
import {
  ambiguousDecks, ambiguousPlayers, observedSections, ownerLabel, playerLabel, rankedColors, sectionGames, sortDecks, sortPlayers,
  type DeckColumn, type PlayerColumn, type ReportSort, type SortDirection,
} from './statisticsOrder'
import { chooserState, reportOrigin, reportTitles, statisticsUrl, useStatisticsMemory, type StatisticsPresentation, type StatisticsReport } from './statisticsState'
import { BackLink, CommanderTitle, EmptyState, IdentityDisclosure, LoadFeedback, PlayerCountControl, SkeletonCards } from './StatisticsParts'
import { DeckSeals, RateChannel, RateFigure, StatisticsSeal } from './RateChannel'
import { deckIdentity, type Liquid } from './statisticsColors'
import { createMotionStore, useRateMotion } from './statisticsMotion'
import { StatisticsMotionScope } from './StatisticsMotionScope'

const subtitles: Record<StatisticsReport, string> = {
  players: 'Alle Spieler mit aufgezeichneten Partien',
  decks: 'Alle Decks mit aufgezeichneten Partien',
  'starting-seats': 'Startplätze je Tischgröße getrennt',
  'mana-colors': 'Farbidentitäten gespielter Decks',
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
    {back}
    <Box>
      <Typography component="h3" variant="h5" id="statistics-report-heading" sx={{ overflowWrap: 'anywhere' }}>{reportTitles[report]}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>{subtitles[report]}</Typography>
    </Box>
    <PlayerCountControl value={playerCount} onChange={value => { motion.capture(); change({ playerCount: value }) }} />
    <LoadFeedback load={load} onRetry={retry} />
    <StatisticsMotionScope store={motion}>
    {report === 'players' && <PlayerReport groupId={groupId} load={load.status === 'ready' ? load.data.players : null} loading={load.status === 'loading'}
      playerCount={playerCount} sort={presentation.players} onSort={players => change({ players })} disclosed={disclosed} onToggle={toggle} />}
    {report === 'decks' && <DeckReport groupId={groupId} load={load.status === 'ready' ? load.data.decks : null} loading={load.status === 'loading'}
      playerCount={playerCount} sort={presentation.decks} onSort={decks => change({ decks })} disclosed={disclosed} onToggle={toggle} />}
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
  width: '100%', minWidth: 0, minHeight: 48, px: 1.5, border: '1px solid', borderColor: 'interaction.border', borderRadius: 1, font: 'inherit',
  color: 'text.primary', bgcolor: 'background.paper', colorScheme: 'dark', '&:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 },
}

/** Mobile sorting: explicit column selector and direction control. */
function SortControls<Name extends string>({ id, columns, sort, onSort }: { id: string; columns: Column<Name>[]; sort: ReportSort<Name>; onSort: (sort: ReportSort<Name>) => void }) {
  return <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 1.5,
    '@media (max-width: 360px)': { gridTemplateColumns: 'minmax(0, 1fr)', gap: 1 } }}>
    <Box sx={{ display: 'grid', gap: 0.5, minWidth: 0 }}>
      <Typography component="label" htmlFor={`${id}-column`} variant="body2" sx={{ color: 'text.secondary' }}>Sortieren nach</Typography>
      <Box component="select" id={`${id}-column`} value={sort.column} onChange={event => onSort({ ...sort, column: event.target.value as Name })} sx={selectStyle}>
        {columns.map(column => <option key={column.column} value={column.column}>{column.label}</option>)}
      </Box>
    </Box>
    <Box sx={{ display: 'grid', gap: 0.5, minWidth: 0 }}>
      <Typography component="label" htmlFor={`${id}-direction`} variant="body2" sx={{ color: 'text.secondary' }}>Reihenfolge</Typography>
      <Box component="select" id={`${id}-direction`} value={sort.direction} onChange={event => onSort({ ...sort, direction: event.target.value as SortDirection })} sx={selectStyle}>
        <option value="descending">Absteigend</option>
        <option value="ascending">Aufsteigend</option>
      </Box>
    </Box>
  </Box>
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

const tableStyle = { width: '100%', tableLayout: 'fixed', '& th, & td': { px: 1, py: 1.5, verticalAlign: 'top', borderColor: 'divider', overflowWrap: 'anywhere' }, '& td': { fontVariantNumeric: 'tabular-nums' } } as const
const cardList = { listStyle: 'none', p: 0, m: 0, gap: 2, minWidth: 0 } as const

/** Exact rate above the liquid channel; both follow the row's motion. */
function RateCell({ value, liquid, seed, fillRef, counterRef }: { value: number; liquid: Liquid; seed: string; fillRef: Ref<HTMLElement>; counterRef: Ref<HTMLElement> }) {
  return <TableCell>
    <Box sx={{ mb: 0.75 }}><RateFigure value={value} counter={counterRef} /></Box>
    <RateChannel value={value} liquid={liquid} seed={seed} fill={fillRef} />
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

const initial = (label: string) => (Array.from(label.trim())[0] ?? '?').toLocaleUpperCase('de-DE')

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
      : desktop ? <Table aria-label="Spielerstatistiken" sx={tableStyle}>
        <TableHead><TableRow>{playerColumns.map(column => <SortHeader key={column.column} column={column} sort={sort} onSort={onSort} width={column.column === 'name' ? '40%' : column.column === 'winRate' ? '24%' : undefined} />)}</TableRow></TableHead>
        <TableBody>{rows.map((player, index) => <PlayerTableRow key={player.userId} player={player} disclosure={disclosure(player, index)} />)}</TableBody>
      </Table>
      : <Stack component="ul" aria-label="Spielerstatistiken" sx={cardList}>
        {rows.map((player, index) => <PlayerCard key={player.userId} player={player} disclosure={disclosure(player, index)} />)}
      </Stack>)}
  </>
}

function PlayerTableRow({ player, disclosure }: { player: PlayerStatistics; disclosure: ReactNode }) {
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLTableRowElement>(`player-${player.userId}`, player.winRatePercent)
  const label = playerLabel(player)
  return <TableRow ref={rowRef}>
    <TableCell component="th" scope="row" sx={{ fontWeight: 600 }}>
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', minWidth: 0 }}><StatisticsSeal label={initial(label)} size={32} /><Box sx={{ minWidth: 0 }}>{label}</Box></Stack>
      {disclosure}
    </TableCell>
    <TableCell>{player.games}</TableCell><TableCell>{player.wins}</TableCell>
    <RateCell value={player.winRatePercent} liquid="neutral" seed={player.userId} fillRef={fillRef} counterRef={counterRef} />
  </TableRow>
}

function PlayerCard({ player, disclosure }: { player: PlayerStatistics; disclosure: ReactNode }) {
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLLIElement>(`player-${player.userId}`, player.winRatePercent)
  const label = playerLabel(player)
  return <Card component="li" ref={rowRef} sx={{ p: 2, minWidth: 0 }}>
    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
      <StatisticsSeal label={initial(label)} />
      <Stack direction="row" sx={{ flex: 1, minWidth: 0, gap: 1, justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Typography component="h4" variant="h6" sx={{ fontSize: '1.125rem', minWidth: 0, overflowWrap: 'anywhere' }}>{label}</Typography>
        <RateFigure value={player.winRatePercent} counter={counterRef} size="1.125rem" />
      </Stack>
    </Stack>
    <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5, mb: 1 }}>{countsText(player.games, player.wins)}</Typography>
    <RateChannel value={player.winRatePercent} liquid="neutral" seed={player.userId} fill={fillRef} />
    {disclosure}
  </Card>
}

function ArchivedChip() {
  return <Chip size="small" label="Archiviert" variant="outlined" sx={{ flexShrink: 0, color: 'text.secondary' }} />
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
      : desktop ? <Table aria-label="Deckstatistiken" sx={tableStyle}>
        <TableHead><TableRow>{deckColumns.map(column => <SortHeader key={column.column} column={column} sort={sort} onSort={onSort}
          width={column.column === 'name' ? '34%' : column.column === 'owner' ? '18%' : column.column === 'winRate' ? '20%' : undefined} />)}</TableRow></TableHead>
        <TableBody>{rows.map((deck, index) => <DeckTableRow key={deck.deckId} deck={deck} disclosure={disclosure(deck, index)} />)}</TableBody>
      </Table>
      : <Stack component="ul" aria-label="Deckstatistiken" sx={cardList}>
        {rows.map((deck, index) => <DeckCard key={deck.deckId} deck={deck} disclosure={disclosure(deck, index)} />)}
      </Stack>)}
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

function DeckCard({ deck, disclosure }: { deck: DeckStatistics; disclosure: ReactNode }) {
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLLIElement>(`deck-${deck.deckId}`, deck.winRatePercent)
  const identity = deckIdentity(deck)
  return <Card component="li" ref={rowRef} sx={{ p: 2, minWidth: 0 }}>
    <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'center' }}>
      <Stack direction="row" sx={{ gap: 1, alignItems: 'center', minWidth: 0 }}>
        <DeckSeals identity={identity} />
        <Typography variant="overline" sx={{ color: 'text.secondary', lineHeight: 1.5 }}>Commander</Typography>
      </Stack>
      {deck.archived && <ArchivedChip />}
    </Stack>
    <CommanderTitle deck={deck} component="h4" />
    <Typography sx={{ color: 'text.secondary', mt: 1, overflowWrap: 'anywhere' }}>Deck: {deck.name}</Typography>
    <Typography variant="body2" sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>Besitzer: {ownerLabel(deck)}</Typography>
    <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'baseline', mt: 1.5, mb: 0.75 }}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{countsText(deck.games, deck.wins)}</Typography>
      <RateFigure value={deck.winRatePercent} counter={counterRef} size="1.125rem" />
    </Stack>
    <RateChannel value={deck.winRatePercent} liquid={identity} seed={deck.deckId} fill={fillRef} />
    {disclosure}
  </Card>
}

function Note({ children }: { children: ReactNode }) {
  return <Typography variant="body2" sx={{ color: 'text.secondary' }}>{children}</Typography>
}

type ChartReport = { data: GroupStatistics | null; loading: boolean; playerCount?: PlayerCount }

/** Separate sections per observed table size, seats in natural order; never pooled. */
function SeatReport({ data, loading, playerCount }: ChartReport) {
  const sections = data ? observedSections(data.startPositions) : []
  return <>
    <Note>Nur Tischgrößen mit aufgezeichneten Startplätzen</Note>
    {loading && <SkeletonCards count={1} rows={4} />}
    {data && (sections.length === 0 ? <EmptyState>{playerCount ? `Keine Startplatzdaten ${subset(playerCount)}vorhanden.` : 'Noch keine Startplätze aufgezeichnet.'}</EmptyState>
      : <Box sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
        {sections.map((section, slot) => <Card key={section.playerCount} component="section" aria-labelledby={`seat-section-${section.playerCount}`} sx={{ p: 2, minWidth: 0 }}>
          <Typography component="h4" variant="h6" id={`seat-section-${section.playerCount}`} sx={{ pb: 1, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            {section.playerCount} Spieler · {sectionGames(section)} Partien
          </Typography>
          <Stack component="ul" aria-label={`Startplätze bei ${section.playerCount} Spielern`} sx={{ ...cardList, gap: 2 }}>
            {section.seats.map(seat => <SeatRow key={seat.startPosition} slot={slot} tableSize={section.playerCount} seat={seat} />)}
          </Stack>
        </Card>)}
      </Box>)}
  </>
}

/** A seat row; a null rate means no observations: no channel, never shown as 0 %.
 * As in the other reports, the channel spans the full row below the text. The motion
 * follows the visual place (section slot and seat), not the table size: when another
 * table size takes a section's place, its seats animate from the values shown there. */
function SeatRow({ slot, tableSize, seat }: { slot: number; tableSize: PlayerCount; seat: SeatStatistics }) {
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
      <RateChannel value={seat.winRatePercent} liquid="neutral" seed={`${tableSize}-${seat.startPosition}`} fill={fillRef} />
    </Box>}
  </Box>
}

const colorNames: Record<ManaStatistics['color'], string> = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün', C: 'Farblos' }

/** Compact single list of observed colors, ranked by actual win ratio. */
function ManaReport({ data, loading, playerCount }: ChartReport) {
  const colors = data ? rankedColors(data.manaColors).filter(row => row.games > 0) : []
  return <>
    <Note>Mehrfarbige Decks zählen je enthaltener Farbe. Spiele = Farbauftritte, nicht eindeutige Partien.</Note>
    {loading && <SkeletonCards count={6} rows={1} compact />}
    {data && (colors.length === 0 ? <EmptyState>{playerCount ? `Keine Manafarben ${subset(playerCount)}vorhanden.` : 'Noch keine Manafarben aufgezeichnet.'}</EmptyState>
      : <Stack component="ul" aria-label="Siegrate nach Manafarbe" sx={{ ...cardList, gap: 1 }}>
        {colors.map(row => <ManaRow key={row.color} row={row} />)}
      </Stack>)}
  </>
}

function ManaRow({ row }: { row: ManaStatistics }) {
  // Only observed colors are listed, so the rate is present.
  const rate = row.winRatePercent!
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLLIElement>(`mana-${row.color}`, rate)
  return <Card component="li" ref={rowRef} data-color={row.color} sx={{ px: 1.5, py: 1.25, minWidth: 0 }}>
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
    <Box sx={{ mt: 0.75 }}><RateChannel value={rate} liquid={[row.color]} seed={row.color} fill={fillRef} /></Box>
  </Card>
}
