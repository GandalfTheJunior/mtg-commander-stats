import { useState, type ReactNode, type Ref } from 'react'
import { useLocation } from 'react-router'
import { Box, Button, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography, useMediaQuery, useTheme } from '@mui/material'
import type { DeckStatistics, GroupStatistics, ManaStatistics, PlayerCount, PlayerStatistics, SeatStatistics } from './api'
import { groupUrl } from '../groups/groupNavigation'
import { durationLabel } from '../games/runningGamePresentation'
import { useAllGroupStatistics } from './statisticsData'
import {
  ambiguousDecks, ambiguousPlayers, observedSections, ownerLabel, playerLabel, rankedColors, sectionGames, sortDecks, sortPlayers,
  type DeckColumn, type PlayerColumn, type ReportSort,
} from './statisticsOrder'
import { chooserState, reportOrigin, reportTitles, statisticsUrl, useStatisticsMemory, type StatisticsPresentation, type StatisticsReport } from './statisticsState'
import type { Theme } from '@mui/material/styles'
import { BronzePlate } from './BronzePlate'
import { bronzePress, doubleEngraved, engraved, movingBacking } from './bronzeSx'
import { BackLink, EmptyState, IdentityDisclosure, LoadFeedback, PlayerCountControl, SkeletonCards } from './StatisticsParts'
import { CountsFigure, DeckSeals, RateChannel, RateFigure, StatisticsSeal, UnobservedChannel } from './RateChannel'
import { deckIdentity, type Liquid } from './statisticsColors'
import { createMotionStore, useRateMotion } from './statisticsMotion'
import { StatisticsMotionScope } from './StatisticsMotionScope'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'
import { CommanderSignet, CommanderText } from '../../shared/ui/CommanderSignet'

const subtitles: Record<StatisticsReport, string> = {
  players: 'Alle Spieler mit aufgezeichneten Partien',
  decks: 'Alle Decks mit aufgezeichneten Partien',
  'starting-seats': 'Startplätze je Tischgröße getrennt',
  'mana-colors': 'Farbidentitäten gespielter Decks',
  'game-duration': 'Vom Start bis zum Ende der Partie',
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
    {report === 'game-duration' && <DurationReport data={load.status === 'ready' ? load.data : null} loading={load.status === 'loading'} playerCount={playerCount} />}
    </StatisticsMotionScope>
  </Stack>
}

type Column<Name extends string> = { column: Name; label: string; numeric: boolean }
const games = { column: 'games', label: 'Spiele', numeric: true } as const
const wins = { column: 'wins', label: 'Siege', numeric: true } as const
const winRate = { column: 'winRate', label: 'Siegrate', numeric: true } as const
const playerName: Column<PlayerColumn> = { column: 'name', label: 'Spieler', numeric: false }
const deckName: Column<DeckColumn> = { column: 'name', label: 'Deckname', numeric: false }
const deckOwner: Column<DeckColumn> = { column: 'owner', label: 'Besitzer', numeric: false }
const playerColumns: Column<PlayerColumn>[] = [playerName, games, wins, winRate]
const deckColumns: Column<DeckColumn>[] = [deckName, deckOwner, games, wins, winRate]
const visuallyHidden = { position: 'absolute', width: '1px', height: '1px', margin: '-1px', p: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 } as const
const directionText = { ascending: 'aufsteigend', descending: 'absteigend' } as const

/** The next sort after activating a column: an active column reverses, another starts in its natural direction. */
function nextSort<Name extends string>(column: Column<Name>, sort: ReportSort<Name>): ReportSort<Name> {
  return sort.column === column.column
    ? { column: column.column, direction: sort.direction === 'ascending' ? 'descending' : 'ascending' }
    : { column: column.column, direction: column.numeric ? 'descending' : 'ascending' }
}

// The column picker on the plate: engraved ink in an engraved frame, with the plate buttons' feedback (#446).
const plateSelect = {
  flex: '1 1 0', width: '100%', minWidth: 0, minHeight: 44, px: 1, border: '1px solid', borderColor: 'text.secondary', borderRadius: 1, font: 'inherit',
  color: 'text.primary', bgcolor: 'transparent', colorScheme: 'light', cursor: 'pointer', ...bronzePress,
  '& option': { color: '#140A04', bgcolor: '#F3DFC7' },
  '&:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 },
} as const

/**
 * Phone sorting in the head of the report plate (#496): a column picker and a direction button
 * whose accessible name states the current direction. The plate's first entry follows the head's engraved line.
 */
function PlateSortHead<Name extends string>({ id, columns, sort, onSort }: { id: string; columns: Column<Name>[]; sort: ReportSort<Name>; onSort: (sort: ReportSort<Name>) => void }) {
  // The picker never gets narrower than its longest label plus padding, border and the native arrow,
  // so the controls wrap below "Sortieren nach" before a selected label could be clipped.
  const picker = `calc(${Math.max(...columns.map(column => column.label.length)) + 1}ch + 2px + 2.5rem)`
  return <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1.5, rowGap: 0.5, px: 2, py: 1.25, ...engraved.bottom }}>
    <Typography component="label" htmlFor={`${id}-column`} variant="body2" sx={{ flexShrink: 0 }}>Sortieren nach</Typography>
    <Box sx={{ display: 'flex', gap: 1, flex: `1 0 calc(${picker} + 52px)`, minWidth: 0 }}>
      <Box component="select" id={`${id}-column`} value={sort.column} onChange={event => onSort({ ...sort, column: event.target.value as Name })} sx={{ ...plateSelect, minWidth: picker }}>
        {columns.map(column => <option key={column.column} value={column.column}>{column.label}</option>)}
      </Box>
      <Button color="secondary" aria-label={`Reihenfolge: ${directionText[sort.direction]}`}
        onClick={() => onSort({ ...sort, direction: sort.direction === 'ascending' ? 'descending' : 'ascending' })}
        sx={{ flexShrink: 0, minWidth: 44, minHeight: 44, px: 1, border: '1px solid', borderColor: 'text.secondary', fontSize: '1.125rem' }}>
        <Box component="span" aria-hidden="true">{sort.direction === 'ascending' ? '↑' : '↓'}</Box>
      </Button>
    </Box>
  </Box>
}

/**
 * A desktop sort button. With `announce`, the active button's accessible name also states the
 * direction, for headers that hold more than one sort ("Siege / Spiele", #496).
 */
function SortButton<Name extends string>({ column, sort, onSort, announce = false }: { column: Column<Name>; sort: ReportSort<Name>; onSort: (sort: ReportSort<Name>) => void; announce?: boolean }) {
  const active = sort.column === column.column
  return <Button color="secondary" onClick={() => onSort(nextSort(column, sort))} sx={{ p: 0.5, minWidth: 0, textAlign: 'left', justifyContent: 'flex-start' }}>
    {column.label}{active && <Box component="span" aria-hidden="true">{sort.direction === 'ascending' ? ' ↑' : ' ↓'}</Box>}
    {active && announce && <Box component="span" sx={visuallyHidden}>, {directionText[sort.direction]} sortiert</Box>}
  </Button>
}

/** Desktop sorting: semantic sortable header buttons with aria-sort. */
function SortHeader<Name extends string>({ column, sort, onSort, width }: { column: Column<Name>; sort: ReportSort<Name>; onSort: (sort: ReportSort<Name>) => void; width?: string }) {
  return <TableCell component="th" scope="col" aria-sort={sort.column === column.column ? sort.direction : undefined} sx={{ width }}>
    <SortButton column={column} sort={sort} onSort={onSort} />
  </TableCell>
}

/** The combined "Siege / Spiele" header (#496): two sort buttons, so both sorts remain. */
function CountsHeader<Name extends string>({ columns, sort, onSort, width }: { columns: [Column<Name>, Column<Name>]; sort: ReportSort<Name>; onSort: (sort: ReportSort<Name>) => void; width: string }) {
  const active = columns.some(column => column.column === sort.column)
  return <TableCell component="th" scope="col" aria-sort={active ? sort.direction : undefined} sx={{ width }}>
    <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <SortButton column={columns[0]} sort={sort} onSort={onSort} announce />
      <Box component="span" aria-hidden="true" sx={{ px: 0.25 }}>/</Box>
      <SortButton column={columns[1]} sort={sort} onSort={onSort} announce />
    </Stack>
  </TableCell>
}

// Rows are separated by engraved lines: the dark cell border, and a light edge on top of the next row's cells (#446).
const tableStyle = {
  width: '100%', tableLayout: 'fixed', '& th, & td': { px: 1, py: 1.25, verticalAlign: 'middle', borderColor: 'divider', overflowWrap: 'break-word' }, '& td': { fontVariantNumeric: 'tabular-nums' },
  '& thead th': { verticalAlign: 'bottom' },
  '& tbody tr > *': { boxShadow: (theme: Theme) => `inset 0 1px 0 ${theme.palette.bronze.engraveLight}` }, '& tbody tr:last-of-type > *': { borderBottom: 0 },
} as const
const plateList = { listStyle: 'none', p: 0, m: 0, gap: 0, minWidth: 0 } as const
/**
 * One entry of a report list on its shared plate (#495): below the previous entry's engraved
 * line, transparent at rest, and carrying an opaque copy of the plate while it moves.
 */
const plateEntry = (plate: string, first: boolean, padding: { px: number; py: number }) =>
  ({ ...padding, minWidth: 0, ...(!first && engraved.top), ...movingBacking(plate) })
// The compact entries of #496: two lines (players, Mana colours) or three beside the artwork (decks).
const entryPadding = { px: 2, py: 1 }
const playerPlate = 'players-list'
const deckPlate = 'decks-list'
// Counts get a fixed width, so the channels beside them end in one line.
const countsWidth = '3.75em'

/** The second line of a compact entry (#496): the channel with the "wins/games" figure to its right. */
function ChannelLine({ value, liquid, seed, fillRef, counts }: { value: number; liquid: Liquid; seed: string; fillRef: Ref<HTMLElement>; counts: { wins: number; games: number } }) {
  return <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', mt: 0.5, lineHeight: 1 }}>
    <Box sx={{ flex: 1, minWidth: 0 }}><RateChannel value={value} liquid={liquid} seed={seed} fill={fillRef} bubbles /></Box>
    <Box sx={{ minWidth: countsWidth, textAlign: 'right', lineHeight: 1.15 }}><CountsFigure wins={counts.wins} games={counts.games} /></Box>
  </Stack>
}

/** The first line of a compact entry: seal, name and rate. */
function EntryHead({ seal, name, rate }: { seal: ReactNode; name: ReactNode; rate: ReactNode }) {
  return <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', minWidth: 0 }}>
    {seal}
    <Box sx={{ flex: 1, minWidth: 0 }}>{name}</Box>
    {rate}
  </Stack>
}

const entryName = { fontWeight: 700, fontSize: '1.0625rem', lineHeight: 1.3, m: 0, minWidth: 0, overflowWrap: 'break-word' } as const
const sealSize = 26

/** Desktop rate: the channel and the exact rate on one line (#496). */
function RateCell({ value, liquid, seed, fillRef, counterRef }: { value: number; liquid: Liquid; seed: string; fillRef: Ref<HTMLElement>; counterRef: Ref<HTMLElement> }) {
  return <TableCell>
    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
      <Box sx={{ flex: 1, minWidth: 0 }}><RateChannel value={value} liquid={liquid} seed={seed} fill={fillRef} bubbles /></Box>
      <Box sx={{ minWidth: '4.5em', textAlign: 'right' }}><RateFigure value={value} counter={counterRef} /></Box>
    </Stack>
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

/** Players are ranked by their position in the displayed order (#496); the seal is decorative, the list position carries the rank. */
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
    {loading && <SkeletonCards count={3} />}
    {load && (rows.length === 0 ? <EmptyState>{playerCount ? `Keine Spielerstatistiken ${subset(playerCount)}vorhanden.` : 'Noch keine Spielerstatistiken. Erfasst ein Spiel in dieser Gruppe, um Ergebnisse zu sehen.'}</EmptyState>
      : desktop ? <BronzePlate seed="players-table" p={1}><Table aria-label="Spielerstatistiken" sx={tableStyle}>
        <TableHead><TableRow>
          <SortHeader column={playerName} sort={sort} onSort={onSort} width="42%" />
          <CountsHeader columns={[wins, games]} sort={sort} onSort={onSort} width="20%" />
          <SortHeader column={winRate} sort={sort} onSort={onSort} />
        </TableRow></TableHead>
        <TableBody>{rows.map((player, index) => <PlayerTableRow key={player.userId} player={player} rank={index + 1} disclosure={disclosure(player, index)} />)}</TableBody>
      </Table></BronzePlate>
      : <BronzePlate seed={playerPlate}>
        <PlateSortHead id={`statistics-players-${groupId}`} columns={playerColumns} sort={sort} onSort={onSort} />
        <Stack component="ul" aria-label="Spielerstatistiken" sx={plateList}>
          {rows.map((player, index) => <PlayerEntry key={player.userId} player={player} rank={index + 1} first={index === 0} disclosure={disclosure(player, index)} />)}
        </Stack>
      </BronzePlate>)}
  </>
}

function PlayerTableRow({ player, rank, disclosure }: { player: PlayerStatistics; rank: number; disclosure: ReactNode }) {
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLTableRowElement>(`player-${player.userId}`, player.winRatePercent)
  return <TableRow ref={rowRef}>
    <TableCell component="th" scope="row" sx={{ fontWeight: 600 }}>
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', minWidth: 0 }}><StatisticsSeal label={String(rank)} size={32} /><Box sx={{ minWidth: 0 }}>{playerLabel(player)}</Box></Stack>
      {disclosure}
    </TableCell>
    <TableCell><CountsFigure wins={player.wins} games={player.games} size="1rem" tone="primary" /></TableCell>
    <RateCell value={player.winRatePercent} liquid="neutral" seed={player.userId} fillRef={fillRef} counterRef={counterRef} />
  </TableRow>
}

function PlayerEntry({ player, rank, first, disclosure }: { player: PlayerStatistics; rank: number; first: boolean; disclosure: ReactNode }) {
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLLIElement>(`player-${player.userId}`, player.winRatePercent)
  return <Box component="li" ref={rowRef} sx={plateEntry(playerPlate, first, entryPadding)}>
    <EntryHead seal={<StatisticsSeal label={String(rank)} size={sealSize} />}
      name={<Typography component="h4" sx={entryName}>{playerLabel(player)}</Typography>}
      rate={<RateFigure value={player.winRatePercent} counter={counterRef} size="1.0625rem" />} />
    <ChannelLine value={player.winRatePercent} liquid="neutral" seed={player.userId} fillRef={fillRef} counts={player} />
    {disclosure}
  </Box>
}

/** "Archiviert" as a small engraved text mark (#496). */
function ArchivedMark() {
  return <Box component="span" sx={{ display: 'inline-block', px: 0.5, fontSize: '0.75rem', lineHeight: 1.5, whiteSpace: 'nowrap', color: 'text.secondary',
    border: '1px solid', borderColor: 'divider', borderRadius: 0.5, boxShadow: (theme: Theme) => `inset 0 1px 0 ${theme.palette.bronze.engraveLight}, 0 1px 0 ${theme.palette.bronze.engraveLight}`,
    '@media (forced-colors: active)': { borderColor: 'CanvasText' } }}>Archiviert</Box>
}

/**
 * The deck's second line (#496): saved deck name (and, on phones, the owner), then its colour
 * identity as small seals and the archived mark. The labels "Deck" and "Besitzer" are spoken only.
 */
function DeckLine({ deck, owner }: { deck: DeckStatistics; owner: boolean }) {
  return <Typography variant="body2" component="div" sx={{ color: 'text.secondary', overflowWrap: 'break-word', mt: 0.25 }}>
    <Box component="span" sx={visuallyHidden}>Deck: </Box>{deck.name}
    {owner && <><Box component="span" aria-hidden="true"> · </Box><Box component="span" sx={visuallyHidden}>, Besitzer: </Box>{ownerLabel(deck)}</>}
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, ml: 0.75, verticalAlign: 'middle' }}>
      <DeckSeals identity={deckIdentity(deck)} size={18} />{deck.archived && <ArchivedMark />}
    </Box>
  </Typography>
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
    {loading && <SkeletonCards count={3} shape="deck" />}
    {load && (rows.length === 0 ? <EmptyState>{playerCount ? `Keine Deckstatistiken ${subset(playerCount)}vorhanden.` : 'Noch keine Deckstatistiken. Erfasst ein Spiel in dieser Gruppe, um Ergebnisse zu sehen.'}</EmptyState>
      : desktop ? <BronzePlate seed="decks-table" p={1}><Table aria-label="Deckstatistiken" sx={tableStyle}>
        <TableHead><TableRow>
          <SortHeader column={deckName} sort={sort} onSort={onSort} width="42%" />
          <SortHeader column={deckOwner} sort={sort} onSort={onSort} width="16%" />
          <CountsHeader columns={[wins, games]} sort={sort} onSort={onSort} width="16%" />
          <SortHeader column={winRate} sort={sort} onSort={onSort} />
        </TableRow></TableHead>
        <TableBody>{rows.map((deck, index) => <DeckTableRow key={deck.deckId} deck={deck} disclosure={disclosure(deck, index)} />)}</TableBody>
      </Table></BronzePlate>
      : <BronzePlate seed={deckPlate}>
        <PlateSortHead id={`statistics-decks-${groupId}`} columns={deckColumns} sort={sort} onSort={onSort} />
        <Stack component="ul" aria-label="Deckstatistiken" sx={plateList}>
          {rows.map((deck, index) => <DeckEntry key={deck.deckId} deck={deck} first={index === 0} disclosure={disclosure(deck, index)} />)}
        </Stack>
      </BronzePlate>)}
  </>
}

function DeckTableRow({ deck, disclosure }: { deck: DeckStatistics; disclosure: ReactNode }) {
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLTableRowElement>(`deck-${deck.deckId}`, deck.winRatePercent)
  return <TableRow ref={rowRef}>
    <TableCell component="th" scope="row">
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', minWidth: 0 }}>
        <CommanderSignet deck={deck} size="S" />
        <Box sx={{ minWidth: 0 }}><CommanderText deck={deck} component="span" dense /><DeckLine deck={deck} owner={false} /></Box>
      </Stack>
      {disclosure}
    </TableCell>
    <TableCell>{ownerLabel(deck)}</TableCell>
    <TableCell><CountsFigure wins={deck.wins} games={deck.games} size="1rem" tone="primary" /></TableCell>
    <RateCell value={deck.winRatePercent} liquid={deckIdentity(deck)} seed={deck.deckId} fillRef={fillRef} counterRef={counterRef} />
  </TableRow>
}

function DeckEntry({ deck, first, disclosure }: { deck: DeckStatistics; first: boolean; disclosure: ReactNode }) {
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLLIElement>(`deck-${deck.deckId}`, deck.winRatePercent)
  return <Box component="li" ref={rowRef} sx={plateEntry(deckPlate, first, entryPadding)}>
    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'flex-start', minWidth: 0 }}>
      <CommanderSignet deck={deck} size="S" />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Box sx={{ minWidth: 0 }}><CommanderText deck={deck} component="h4" dense /></Box>
          <RateFigure value={deck.winRatePercent} counter={counterRef} size="1.0625rem" />
        </Stack>
        <DeckLine deck={deck} owner />
        <ChannelLine value={deck.winRatePercent} liquid={deckIdentity(deck)} seed={deck.deckId} fillRef={fillRef} counts={deck} />
      </Box>
    </Stack>
    {disclosure}
  </Box>
}

type ChartReport = { data: GroupStatistics | null; loading: boolean; playerCount?: PlayerCount }

/**
 * Separate sections per observed table size, seats in natural order; never pooled. All sections
 * share one plate (#495): a double engraving between sections (vertical between the two desktop
 * columns, horizontal between stacked sections). Within a section the seats stand side by side
 * as upright channels (#496).
 */
function SeatReport({ data, loading, playerCount }: ChartReport) {
  const sections = data ? observedSections(data.startPositions) : []
  return <>
    {loading && <SkeletonCards count={2} shape="seats" />}
    {data && (sections.length === 0 ? <EmptyState>{playerCount ? `Keine Startplatzdaten ${subset(playerCount)}vorhanden.` : 'Noch keine Startplätze aufgezeichnet.'}</EmptyState>
      : <BronzePlate seed="starting-seats"><Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
        {sections.map((section, slot) => <Box key={section.playerCount} component="section" aria-labelledby={`seat-section-${section.playerCount}`}
          sx={(theme: Theme) => ({ px: { xs: 0, sm: 2 }, py: 2, minWidth: 0,
            [theme.breakpoints.down('md')]: doubleEngraved({ top: slot > 0 }),
            [theme.breakpoints.up('md')]: doubleEngraved({ top: slot >= 2, left: slot % 2 === 1 }) })}>
          <Typography component="h4" variant="h6" id={`seat-section-${section.playerCount}`} sx={{ pb: 1, mb: 1.5, mx: { xs: 2, sm: 0 }, ...engraved.bottom }}>
            {section.playerCount} Spieler · {sectionGames(section)} Partien
          </Typography>
          <Box component="ul" aria-label={`Startplätze bei ${section.playerCount} Spielern`}
            sx={{ ...plateList, display: 'grid', gridTemplateColumns: `repeat(${section.seats.length}, minmax(0, 1fr))`, containerType: 'inline-size' }}>
            {section.seats.map(seat => <SeatColumn key={seat.startPosition} slot={slot} tableSize={section.playerCount} seat={seat} size={seatTextSize(section.seats)} />)}
          </Box>
        </Box>)}
      </Box></BronzePlate>)}
  </>
}

/**
 * The seat texts' size: 13px, or smaller where the seats' columns are too narrow for the section's
 * widest line, so six seats fit side by side at 320px. A line is a rate such as "16,67 %" (seven
 * characters, about 4.2 times the font size) or one part of the counts, which break after the slash
 * ("1000/" and "6000").
 */
function seatTextSize(seats: SeatStatistics[]) {
  const characters = Math.max(7, ...seats.flatMap(seat => [`${seat.wins}/`.length, `${seat.games}`.length]))
  return `min(0.8125rem, ${(161 / (seats.length * characters)).toFixed(2)}cqi)`
}

/**
 * One seat as an upright channel with its seat, rate and counts below (#496). The fill, bubbles and
 * counter rise and fall with the seat's motion, which follows the visual place (section slot and
 * seat), not the table size. A seat without observations shows a hatched, empty channel and "–",
 * never a measured 0 %, and is announced as "Keine Beobachtung".
 */
function SeatColumn({ slot, tableSize, seat, size }: { slot: number; tableSize: PlayerCount; seat: SeatStatistics; size: string }) {
  const seatText = { fontSize: size, lineHeight: 1.4, whiteSpace: 'nowrap' } as const
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLLIElement>(`seat-${slot}-${seat.startPosition}`, seat.winRatePercent, 'height')
  const rate = seat.winRatePercent
  return <Box component="li" ref={rowRef} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0, textAlign: 'center' }}>
    <Box sx={{ height: 88, mb: 1 }}>
      {rate === null ? <UnobservedChannel /> : <RateChannel upright value={rate} liquid="neutral" seed={`${tableSize}-${seat.startPosition}`} fill={fillRef} bubbles />}
    </Box>
    <Typography sx={{ ...seatText, fontWeight: 700 }}>Platz {seat.startPosition}</Typography>
    {rate === null
      ? <Typography component="span" sx={{ ...seatText, fontWeight: 700 }}><span aria-hidden="true">–</span><Box component="span" sx={visuallyHidden}>Keine Beobachtung</Box></Typography>
      : <RateFigure value={rate} counter={counterRef} size={size} />}
    <CountsFigure wins={seat.wins} games={seat.games} size={size} breakable />
  </Box>
}

const colorNames: Record<ManaStatistics['color'], string> = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün', C: 'Farblos' }

/** Compact single list of observed colors, ranked by actual win ratio. */
function ManaReport({ data, loading, playerCount }: ChartReport) {
  const colors = data ? rankedColors(data.manaColors).filter(row => row.games > 0) : []
  return <>
    {loading && <SkeletonCards count={6} />}
    {data && (colors.length === 0 ? <EmptyState>{playerCount ? `Keine Manafarben ${subset(playerCount)}vorhanden.` : 'Noch keine Manafarben aufgezeichnet.'}</EmptyState>
      : <BronzePlate seed={manaPlate}><Stack component="ul" aria-label="Siegrate nach Manafarbe" sx={plateList}>
        {colors.map((row, index) => <ManaRow key={row.color} row={row} first={index === 0} />)}
      </Stack></BronzePlate>)}
  </>
}

const manaPlate = 'mana-colors'

/**
 * One colour row on the shared Mana plate (#446), below the previous row's engraved line, in the
 * players' two-line pattern (#496) with the colour seal. Transparent at rest; while it moves to a
 * new rank it carries an opaque copy of the plate.
 */
function ManaRow({ row, first }: { row: ManaStatistics; first: boolean }) {
  // Only observed colors are listed, so the rate is present.
  const rate = row.winRatePercent!
  const { rowRef, fillRef, counterRef } = useRateMotion<HTMLLIElement>(`mana-${row.color}`, rate)
  return <Box component="li" ref={rowRef} data-color={row.color} sx={plateEntry(manaPlate, first, entryPadding)}>
    <EntryHead seal={<StatisticsSeal label={row.color} tone={row.color} size={sealSize} />}
      name={<Typography sx={entryName}>{colorNames[row.color]}</Typography>}
      rate={<RateFigure value={rate} counter={counterRef} size="1.0625rem" />} />
    <ChannelLine value={rate} liquid={[row.color]} seed={row.color} fillRef={fillRef} counts={row} />
  </Box>
}

/** "3 von 4 Spielen": the noun follows the number of all games. */
const measuredShare = (measured: number, games: number) => `${measured} von ${games} ${games === 1 ? 'Spiel' : 'Spielen'}`

/**
 * The usual length of the group's games (#582): the median as the main figure, then the average and
 * how many games were measured. Without games or without a measurement the plate says so instead.
 */
function DurationReport({ data, loading, playerCount }: ChartReport) {
  if (!data) return loading ? <SkeletonCards count={1} shape="duration" /> : null
  const { games, measuredGames, medianMillis, averageMillis } = data.duration
  if (games === 0) return <EmptyState>{playerCount ? `Keine Spiele mit ${playerCount} Spielern vorhanden.` : 'Noch keine Spiele aufgezeichnet.'}</EmptyState>
  if (medianMillis === null || averageMillis === null) return <BronzePlate seed="game-duration" p={2}>
    <Typography component="h4" variant="h6" sx={{ fontSize: '1.125rem', lineHeight: 1.35, mb: 0.5 }}>Noch keine Spieldauer gemessen</Typography>
    <Typography>{measuredShare(measuredGames, games)} gemessen. Startet eine Partie mit „Jetzt starten“, dann läuft die Zeit mit.</Typography>
  </BronzePlate>
  return <BronzePlate seed="game-duration">
    <Box component="dl" sx={{ m: 0, p: 2, boxSizing: 'border-box', width: '100%', maxWidth: 480, mx: 'auto' }}>
      <Box sx={{ textAlign: 'center', pb: 2 }}>
        <Typography component="dt" sx={{ fontWeight: 600 }}>Median</Typography>
        <Typography component="dd" sx={{ m: 0, fontSize: '2rem', fontWeight: 700, lineHeight: 1.25, fontVariantNumeric: 'tabular-nums' }}>{durationLabel(medianMillis)}</Typography>
        {/* A single game has no shorter and longer half. */}
        {measuredGames > 1 && <Typography component="dd" variant="body2" sx={{ m: 0, mt: 0.5, color: 'text.secondary' }}>
          Etwa die Hälfte der Spiele war kürzer, die andere Hälfte länger.
        </Typography>}
      </Box>
      <DurationRow label="Durchschnitt">{durationLabel(averageMillis)}</DurationRow>
      <DurationRow label="Gemessen">{measuredShare(measuredGames, games)}</DurationRow>
    </Box>
  </BronzePlate>
}

function DurationRow({ label, children }: { label: string; children: ReactNode }) {
  return <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: 1.5, py: 1.25, ...engraved.top }}>
    <Typography component="dt">{label}</Typography>
    <Typography component="dd" sx={{ m: 0, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{children}</Typography>
  </Box>
}
