import { FramedGroupName } from '../../shared/ui/ParchmentHeading'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { PageNotice } from '../../shared/ui/ParchmentNotice'
import { Alert, Box, Button, DialogActions, DialogContent, DialogTitle, IconButton, Stack, Tab, Tabs, Typography } from '@mui/material'
import { ParchmentCard } from '../../shared/ui/ParchmentCard'
import { SEAL_PROMINENT, WaxSealButton, WaxSealLink } from '../../shared/ui/WaxSealButton'
import { ApiError } from '../../shared/http/client'
import { acceptOwnership, acknowledgeOwnershipNotice, declineOwnership, getGroup, getOwnershipTransfer, leaveGroup, listOwnershipNotices, type GroupDetails, type OwnershipTransfer } from './api'
import type { CurrentUser } from '../auth/api'
import MembersDirectory, { CloseIcon, ConfirmDialog } from './MembersDirectory'
import { DialogSeal, ParchmentDialog } from '../../shared/ui/ParchmentDialog'
import { sealActionsSx } from '../../shared/ui/parchmentDialogSx'
import { useRetained } from '../../shared/ui/useRetained'
import { directoryMemory } from './membersModel'
import GameManager from '../games/GameManager'
import GroupOverview from './GroupOverview'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'
import StatisticsLanding from '../statistics/StatisticsLanding'
import StatisticsChooser from '../statistics/StatisticsChooser'
import StatisticsReportPage from '../statistics/StatisticsReportPage'
import { statisticsUrl, type StatisticsView } from '../statistics/statisticsState'
import type { Notice } from '../../app/App'
import { groupUnavailable, groupUrl, type GroupTab } from './groupNavigation'
import { forgetHandoff, handoffLive, handoffToken, offerHandoff, readHandoff } from '../games/gameHandoff'
import { StoneBackdrop } from '../../shared/ui/StoneBackdrop'
import { AppThemeProvider } from '../../theme/AppThemeProvider'
import { inPageNavigation, isInPageNavigation } from '../../app/inPageNavigation'
import { InkTabIndicator } from './InkTabIndicator'

const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const tabs: { value: GroupTab; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'games', label: 'Games' },
  { value: 'statistics', label: 'Statistics' },
  { value: 'members', label: 'Members' },
]

type Toast = { key: number; message: string; shown?: () => void }
const noticeMessage = (notice: OwnershipTransfer) => notice.state === 'ACCEPTED'
  ? `${notice.targetUsername} hat die Eigentümerschaft übernommen. Du bist jetzt Mitglied.`
  : `${notice.targetUsername} hat dein Angebot zur Eigentümerübertragung abgelehnt. Du bleibst Owner.`
const canLeave = (details: GroupDetails | null) => details?.role === 'MEMBER' || details?.role === 'ADMIN'

export default function GroupPage({ tab, statisticsView = 'landing', currentUser, onUnauthorized, onNotice }: {
  tab: GroupTab
  /** Statistics landing, chooser or focused report (#197); only used with the Statistics tab. */
  statisticsView?: StatisticsView
  currentUser: CurrentUser
  onUnauthorized: () => void
  onNotice: (notice: Notice) => void
}) {
  const { groupId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  // Capture the post-save panel for this mount only and retire its token at once,
  // so leaving and traversing back to this history entry cannot restore it.
  const [savedToken] = useState(() => tab === 'games' ? handoffToken(location.state, 'gameSaved') : undefined)
  const [savedMembers, setSavedMembers] = useState(() => readHandoff(savedToken, 'saved', currentUser.id, groupId))
  const [savedLive] = useState(() => handoffLive(savedToken))
  useEffect(() => { forgetHandoff(savedToken) }, [savedToken])
  // #200: brief confirmation after an explicit invitation join, shown once on the Overview.
  const [joinedToken] = useState(() => tab === 'overview' ? handoffToken(location.state, 'groupJoined') : undefined)
  const [joined, setJoined] = useState(() => readHandoff(joinedToken, 'joined', currentUser.id, groupId) !== undefined)
  useEffect(() => { forgetHandoff(joinedToken) }, [joinedToken])
  const [details, setDetails] = useState<GroupDetails | null>(null)
  const [checkingAccess, setCheckingAccess] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [revision, setRevision] = useState(0)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [busy, setBusy] = useState(false)
  const [transfer, setTransfer] = useState<OwnershipTransfer | null>(null)
  const [transferDialog, setTransferDialog] = useState<'info' | 'accept' | null>(null)
  const [transferBusy, setTransferBusy] = useState(false)
  const [transferError, setTransferError] = useState<string | null>(null)
  // True while the latest transfer-status read failed: the last confirmed status is kept but cannot be trusted for new offers.
  const [transferStale, setTransferStale] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastKey = useRef(0)
  const [restoring] = useState(() => tab === 'members' && directoryMemory(location.state, currentUser.id, groupId) !== null)
  const request = useRef<AbortController | null>(null)
  const life = useRef<AbortController | null>(null)
  /** Shared ordering for every read or confirmed write that sets transfer state; older results are discarded. */
  const transferGeneration = useRef(0)
  /** Set while the leave write is pending or confirmed: no late read may re-show or retire the group. */
  const departing = useRef(false)
  const refreshRef = useRef<() => Promise<GroupDetails | null>>(() => Promise.resolve(null))
  /** True while a notices drain runs, so route changes never start a second, overlapping drain. */
  const draining = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const page = useRef<HTMLElement>(null)
  // While the next tab loads, its panel is shorter than the one it replaces and the browser would pull the page up.
  // A tab switch reserves just enough height to keep the viewport where it is; it holds on tab-switch entries only.
  const [reserve, setReserve] = useState<number>()
  const switchTab = (path: string) => {
    const section = page.current
    if (section) {
      const box = section.getBoundingClientRect()
      const below = document.documentElement.scrollHeight - (box.bottom + window.scrollY)
      setReserve(Math.max(0, Math.ceil(window.innerHeight - box.top - below)))
    }
    void navigate(path, { state: inPageNavigation })
  }
  const generation = useRef(0)
  const alive = useRef(false)
  const callbacks = useRef({ onUnauthorized, onNotice, navigate })
  useEffect(() => { callbacks.current = { onUnauthorized, onNotice, navigate } })
  useEffect(() => {
    alive.current = true
    const controller = new AbortController()
    life.current = controller
    return () => { alive.current = false; request.current?.abort(); controller.abort() }
  }, [])
  // Back to a restored Members directory keeps its scroll position instead of scrolling to the heading.
  useEffect(() => { if (status === 'ready') heading.current?.focus({ preventScroll: restoring }) }, [status, restoring])
  const showToast = useCallback((message: string, shown?: () => void) => {
    // Durable ownership notices (with `shown`) each stay queued; newer action feedback replaces older action feedback.
    setToasts(current => [...(shown ? current : current.filter(toast => toast.shown)), { key: ++toastKey.current, message, ...(shown ? { shown } : {}) }])
  }, [])
  const currentToast = toasts[0]
  useEffect(() => { currentToast?.shown?.() }, [currentToast])

  const accessLost = useCallback(() => {
    setDetails(null)
    callbacks.current.onNotice({ kind: 'error', message: groupUnavailable })
    void callbacks.current.navigate('/playgroups', { replace: true, state: null })
  }, [])
  const handleError = useCallback((error: unknown) => {
    setDetails(null)
    if (error instanceof ApiError && error.status === 401) callbacks.current.onUnauthorized()
    else if (error instanceof ApiError && [403, 404].includes(error.status)) accessLost()
    else setStatus('error')
  }, [accessLost])
  useEffect(() => {
    if (!validId.test(groupId)) {
      void Promise.resolve().then(accessLost)
      return
    }
    const version = ++generation.current
    const controller = new AbortController()
    request.current = controller
    getGroup(groupId, controller.signal).then(group => {
      if (!alive.current || version !== generation.current || controller.signal.aborted) return
      setDetails(group)
      setStatus('ready')
      // Pending transfer status is only visible to the OWNER requester and its ADMIN target.
      if (group.role !== 'MEMBER') {
        const order = ++transferGeneration.current
        const current = () => alive.current && version === generation.current && order === transferGeneration.current && !controller.signal.aborted
        void getOwnershipTransfer(groupId, controller.signal).then(pending => {
          if (current()) { setTransfer(pending); setTransferStale(false) }
        }).catch(error => {
          if (!current()) return
          if (error instanceof ApiError && error.status === 401) handleError(error)
          // 403 is authoritative (demoted or inactive): re-read the group at once instead of waiting for a retry.
          else if (error instanceof ApiError && error.status === 403) void refreshRef.current()
          else setTransferStale(true)
        })
      }
    }).catch(error => {
      if (alive.current && version === generation.current && !controller.signal.aborted) handleError(error)
    })
    return () => { controller.abort() }
  }, [groupId, revision, accessLost, handleError])

  /** Authoritative re-read after writes, conflicts and stale responses; keeps the current view on transient failures. */
  const refresh = useCallback(() => {
    const read = async (afterDenial: boolean): Promise<GroupDetails | null> => {
      const signal = life.current?.signal
      if (!signal || signal.aborted || departing.current) return null
      const version = ++transferGeneration.current
      const current = () => !signal.aborted && !departing.current && version === transferGeneration.current
      let group: GroupDetails
      try {
        group = await getGroup(groupId, signal)
      } catch (error) {
        if (current() && error instanceof ApiError && [401, 403, 404].includes(error.status)) handleError(error)
        return null
      }
      if (!current()) return null
      setDetails(group)
      if (group.role === 'MEMBER') {
        // An ordinary member can neither request nor receive a transfer: authoritative absence.
        setTransfer(null)
        setTransferStale(false)
        return group
      }
      try {
        const pending = await getOwnershipTransfer(groupId, signal)
        if (!current()) return null
        setTransfer(pending)
        setTransferStale(false)
        return group
      } catch (error) {
        if (!current()) return null
        // Only an authoritative 404 clears the transfer; keep the last confirmed status otherwise.
        if (error instanceof ApiError && error.status === 401) handleError(error)
        // A 403 means the role or membership changed since the details read: re-read once authoritatively.
        else if (error instanceof ApiError && error.status === 403 && !afterDenial) return read(true)
        else setTransferStale(true)
        return null
      }
    }
    return read(false)
  }, [groupId, handleError])
  useEffect(() => { refreshRef.current = refresh }, [refresh])

  // The page stays mounted across its tabs and statistics views (the header sheet must not flash). Tab-bound
  // handoffs end with their tab. Every route change within the page re-reads the group in the background and
  // looks for ownership notices, as a fresh mount did, keeping the current view.
  const [shownTab, setShownTab] = useState(tab)
  if (shownTab !== tab) {
    setShownTab(tab)
    setJoined(false)
    setSavedMembers(undefined)
    setCheckingAccess(false)
  }
  const enteredPath = useRef(location.pathname)
  useEffect(() => {
    if (enteredPath.current === location.pathname) return
    enteredPath.current = location.pathname
    if (status === 'ready') void refresh()
  }, [location.pathname, status, refresh])

  // The original requester sees each persisted ACCEPTED/DECLINED outcome once, then acknowledges it
  // explicitly; batches of up to 20 are read until drained. GET alone never consumes a notice.
  // Each route entry within the page checks again; a drain still running covers that entry itself.
  const noticeEntry = location.pathname
  useEffect(() => {
    if (status !== 'ready' || draining.current) return
    const signal = life.current?.signal
    if (!signal) return
    draining.current = true
    void (async () => {
      const presented = new Set<string>()
      try {
        for (;;) {
          const batch = (await listOwnershipNotices(groupId, signal)).filter(notice => !presented.has(notice.id.toLowerCase()))
          if (!batch.length || signal.aborted) return
          for (const notice of batch) {
            presented.add(notice.id.toLowerCase())
            await new Promise<void>(shown => showToast(noticeMessage(notice), shown))
            if (signal.aborted) return
            await acknowledgeOwnershipNotice(groupId, notice.id, signal)
          }
        }
      } catch (error) {
        // A failed read or acknowledgement stays safely retryable on the next visit.
        if (signal.aborted || !(error instanceof ApiError)) return
        if (error.status === 401) handleError(error)
        // 403 means inactive membership: confirm authoritatively and retire the group if so.
        else if (error.status === 403) void refreshRef.current()
      } finally {
        draining.current = false
      }
    })()
  }, [status, groupId, showToast, handleError, noticeEntry])

  /** A server-confirmed transfer state supersedes every read issued before it. */
  const confirmTransfer = useCallback((value: OwnershipTransfer | null) => {
    transferGeneration.current++
    setTransfer(value)
    setTransferStale(false)
  }, [])

  async function respond(answer: 'accept' | 'decline') {
    const pending = transfer
    const signal = life.current?.signal
    if (!pending || !signal || transferBusy) return
    setTransferBusy(true)
    setTransferError(null)
    try {
      // The request ID binds the answer to exactly this offer, never to a newer one.
      await (answer === 'accept' ? acceptOwnership : declineOwnership)(groupId, pending.id, signal)
      if (signal.aborted) return
      setTransferDialog(null)
      confirmTransfer(null)
      showToast(answer === 'accept' ? 'Du bist jetzt Owner dieser Playgroup.' : 'Du hast das Angebot abgelehnt. Deine Rolle bleibt unverändert.')
      if (!await refresh() && !signal.aborted) setTransferError('Die Antwort wurde bestätigt, aber die Gruppe konnte nicht aktualisiert werden. Lade die Gruppe neu.')
    } catch (error) {
      if (signal.aborted) return
      setTransferDialog(null)
      if (error instanceof ApiError && error.status === 401) { handleError(error); return }
      const fresh = await refresh()
      if (signal.aborted) return
      setTransferError(!fresh ? 'Die Antwort wurde nicht bestätigt und der aktuelle Stand konnte nicht geladen werden. Lade die Gruppe neu.'
        : error instanceof ApiError && [404, 409].includes(error.status) ? 'Dieses Angebot ist nicht mehr gültig. Der aktuelle Stand wurde geladen.'
          : error instanceof ApiError && error.status === 403 ? 'Diese Aktion ist für dich nicht mehr erlaubt. Der aktuelle Stand wurde geladen.'
            : 'Die Antwort wurde nicht bestätigt. Der aktuelle Stand wurde geladen; prüfe ihn vor einem erneuten Versuch.')
    } finally {
      if (!signal.aborted) setTransferBusy(false)
    }
  }

  function recheck() {
    generation.current++
    request.current?.abort()
    setDetails(null)
    setStatus('loading')
    setRevision(value => value + 1)
  }
  async function depart() {
    if (busy || !confirmLeave || !canLeave(details)) return
    setBusy(true)
    setConfirmLeave(false)
    // Retire every pending authoritative read before hiding private details.
    departing.current = true
    transferGeneration.current++
    setDetails(null)
    const controller = request.current!
    try {
      await leaveGroup(groupId, controller.signal)
      if (!alive.current || controller.signal.aborted) return
      callbacks.current.onNotice({ kind: 'success', message: 'Du hast die Playgroup erfolgreich verlassen.' })
      void navigate('/playgroups', { replace: true, state: null })
    } catch (error) {
      if (!alive.current || controller.signal.aborted) return
      departing.current = false
      if (error instanceof ApiError && error.status === 401) { handleError(error); return }
      callbacks.current.onNotice({ kind: 'error', message: 'Der Austritt wurde nicht bestätigt. Prüfe den aktuellen Gruppenzugriff vor einem erneuten Versuch.' })
      try {
        const fresh = await getGroup(groupId, controller.signal)
        if (!alive.current || controller.signal.aborted) return
        setDetails(fresh)
        setStatus('ready')
      } catch (checkError) {
        if (alive.current && !controller.signal.aborted) handleError(checkError)
      }
    } finally {
      if (alive.current) setBusy(false)
    }
  }

  // #457: the transfer dialogs keep naming the requester while their sheet rolls up after the answer.
  const shownTransfer = useRetained(transfer)

  return <Stack component="section" aria-label="Group details" ref={page}
    sx={{ gap: 2, minWidth: 0, minHeight: isInPageNavigation(location.state) ? reserve : undefined }}>
    {/* Stone wall behind every tab of the group page (#421). */}
    <StoneBackdrop />
    {/* One stable sheet across tabs. Keep the heading between the links in DOM order for programmatic focus. */}
    <ParchmentSheet compact><Stack sx={{ gap: 1 }}>
    <Box sx={{ display: 'grid', alignItems: 'center', gridTemplateColumns: '1fr auto', gap: 1,
      '& > a:has(.wax-seal)': { gridColumn: 2, gridRow: 1, gridAutoFlow: 'column', gap: 0.5, alignContent: 'center' },
      '& .wax-caption': { mt: 0, fontSize: { xs: '0.8125rem', sm: '0.875rem' }, '@media (max-width: 389px)': { width: 'min-content' } },
    }}>
      <Button component={Link} to="/playgroups" color="secondary"
        sx={{ justifySelf: 'start', minHeight: 44, px: 1, ml: -1, color: 'text.primary', fontSize: { xs: '0.8125rem', sm: '0.875rem' } }}>Zurück zu Playgroups</Button>
      {status === 'loading' && <Typography role="status" sx={{ gridColumn: '1 / -1' }}>Gruppenberechtigung wird geprüft…</Typography>}
      {details && !checkingAccess && <>
        <FramedGroupName>
          <Typography component="h2" variant="h4" ref={heading} tabIndex={-1}
            sx={{ minWidth: 0, textAlign: 'center', overflowWrap: 'anywhere', color: 'parchment.burgundyHover',
              fontWeight: 700, fontSize: { xs: 'clamp(1.25rem, 6vw, 1.375rem)', sm: '2.125rem' } }}>
            {details.name}
          </Typography>
        </FramedGroupName>
        <WaxSealLink to={`${groupUrl(groupId, 'games')}/new`} symbol="recordGame" size={40} label="Spiel erfassen" caption="Spiel erfassen" />
      </>}
    </Box>
    {details && !checkingAccess && <>
      {/* The selected tab carries a sliding ink shadow and a drawn quill underline (#461) instead of MUI's indicator. */}
      <Box data-ink-indicator="tabs" sx={{ position: 'relative', isolation: 'isolate' }}>
        <Tabs value={tab} variant="fullWidth" textColor="secondary" aria-label="Playgroup-Bereiche"
          onChange={(_event, value: GroupTab) => switchTab(groupUrl(groupId, value))}
          slotProps={{ indicator: { sx: { display: 'none' } } }}
          // The selected label uses the primary ink: the accent falls below 4.5:1 on the sheet's yellowed right edge (#461).
          sx={{ '@media (max-width: 360px)': { '& .MuiTabs-list': { display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)' } },
            '& .MuiTab-root': { minHeight: 48, minWidth: 0, px: 0.5, fontSize: { xs: '0.75rem', sm: '0.875rem' }, '&.Mui-selected': { color: 'text.primary' }, '&.Mui-focusVisible, &:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -3 } } }}>
          {/* No ripple: on the parchment it flashed as a dark box over the pressed tab (#465); focus keeps its own outline. */}
          {tabs.map(({ value, label }) => <Tab key={value} value={value} label={<span data-ink-label="">{label}</span>} id={`group-tab-${value}`} aria-controls={`group-panel-${value}`} disableRipple
            // Deliberately selecting Statistics always lands on its teaser page, even from a report.
            onClick={value === 'statistics' && tab === 'statistics' && statisticsView !== 'landing' ? () => switchTab(statisticsUrl(groupId)) : undefined} />)}
        </Tabs>
        <InkTabIndicator value={tab} />
      </Box>
    </>}
    </Stack></ParchmentSheet>
    {status === 'error' && <ParchmentSheet><Stack sx={{ gap: 1 }}>
      <AppThemeProvider><Alert severity="error">Die Gruppenberechtigung konnte nicht geprüft werden.</Alert></AppThemeProvider>
      <Button color="secondary" sx={{ color: 'text.primary' }} onClick={recheck}>Gruppe erneut laden</Button>
    </Stack></ParchmentSheet>}
    {details && <>
      {!checkingAccess && <>
      {transfer && details.role === 'ADMIN' && transfer.targetUserId.toLowerCase() === currentUser.id.toLowerCase() &&
        <TransferBanner transfer={transfer} busy={transferBusy} onInfo={() => setTransferDialog('info')}
          onDecline={() => { void respond('decline') }} onAccept={() => setTransferDialog('accept')} />}
      {transferError && <Alert severity="error" role="alert" onClose={() => setTransferError(null)}>{transferError}</Alert>}
      {transferStale && details.role !== 'MEMBER' && <Alert severity="warning" role="status"
        action={<Button color="inherit" size="small" onClick={() => { void refresh() }} sx={{ minHeight: 44 }}>Erneut versuchen</Button>}>
        Der Status der Eigentümerübertragung konnte nicht geprüft werden.
      </Alert>}
      {tab === 'overview' && <Box role="tabpanel" id="group-panel-overview" aria-labelledby="group-tab-overview" sx={{ display: 'grid', gap: 2, minWidth: 0 }}>
        {joined && <Alert severity="success" role="status" onClose={() => setJoined(false)}
          slotProps={{ closeButton: { 'aria-label': 'Hinweis schließen', sx: { width: 44, height: 44 } } }}
          sx={{ alignItems: 'center', fontWeight: 600 }}>Du bist der Playgroup beigetreten.</Alert>}
        <GroupOverview group={details} currentUserId={currentUser.id} onAccessError={handleError} />
      </Box>}
      {tab === 'statistics' && <Box role="tabpanel" id="group-panel-statistics" aria-labelledby="group-tab-statistics" sx={{ minWidth: 0 }}>
        {statisticsView === 'landing' ? <StatisticsLanding groupId={groupId} onAccessError={handleError} />
          : statisticsView === 'chooser' ? <StatisticsChooser groupId={groupId} />
            : <StatisticsReportPage groupId={groupId} report={statisticsView} onAccessError={handleError} />}
      </Box>}
      {tab === 'members' && <Box role="tabpanel" id="group-panel-members" aria-labelledby="group-tab-members" sx={{ display: 'grid', gap: 3, minWidth: 0 }}>
        <MembersDirectory groupId={groupId} details={details} currentUser={currentUser} transfer={transfer} transferStale={transferStale} refresh={refresh}
          onAccessError={handleError} onToast={showToast} onTransfer={confirmTransfer} />
        {canLeave(details) && <ParchmentSheet>
          <Button color="secondary" disabled={busy} onClick={() => setConfirmLeave(true)}
            sx={{ minHeight: 48, px: 0, color: 'text.primary' }}>Playgroup verlassen</Button>
        </ParchmentSheet>}
      </Box>}
      </>}
      {tab === 'games' && <GameManager group={details} currentUserId={currentUser.id}
        savedPanel={savedMembers && <SavedGamePanel
          onAgain={() => {
            const repeatGame = offerHandoff({ kind: 'repeat', userId: currentUser.id, groupId, memberIds: savedMembers, live: savedLive })
            void navigate(`${groupUrl(groupId, 'games')}/new`, { state: { repeatGame } })
          }}
          onDismiss={() => {
            setSavedMembers(undefined)
            void navigate(location.pathname, { replace: true, state: null })
            heading.current?.focus()
          }} />}
        onUnauthorized={() => { setDetails(null); onUnauthorized() }} onAccessLost={accessLost}
        onCheckingAccess={setCheckingAccess} onGroupConfirmed={group => { setDetails(group); setCheckingAccess(false) }} />}
    </>}
    <ConfirmDialog open={confirmLeave && canLeave(details)} id="leave" title="Playgroup verlassen?" confirm="Gruppe verlassen" symbol="leave" busy={busy}
      onClose={() => setConfirmLeave(false)} onConfirm={() => { void depart() }}>
      <Typography>Möchtest du diese Playgroup wirklich verlassen?</Typography>
      <Typography>Du verlierst sofort den Zugriff auf die Gruppe. Historische Spiele und Statistiken bleiben erhalten.</Typography>
    </ConfirmDialog>
    <ParchmentDialog open={transferDialog === 'info'} onClose={() => setTransferDialog(null)} aria-labelledby="transfer-info-title" fullWidth maxWidth="xs"
      paperSx={{ m: 2, width: 'calc(100% - 32px)' }}>
      <DialogTitle id="transfer-info-title" sx={{ pr: 7, fontWeight: 600 }}>Was bedeutet das?</DialogTitle>
      <IconButton aria-label="Schließen" onClick={() => setTransferDialog(null)} sx={{ position: 'absolute', top: 8, right: 8, width: 48, height: 48 }}><CloseIcon /></IconButton>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        <Typography>Wenn du annimmst, wirst du neuer Owner dieser Playgroup.</Typography>
        <Typography>Du erhältst alle Verwaltungsrechte. {shownTransfer?.requesterUsername} wird zu einem normalen Mitglied.</Typography>
        <Typography>Alle Spiele, Decks, Mitglieder und Statistiken bleiben erhalten.</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>Diese Information nimmt das Angebot nicht an.</Typography>
      </DialogContent>
      <DialogActions disableSpacing sx={sealActionsSx}>
        <DialogSeal symbol="check" label="Verstanden" caption="Verstanden" onClick={() => setTransferDialog(null)} />
      </DialogActions>
    </ParchmentDialog>
    <ConfirmDialog open={transferDialog === 'accept' && Boolean(transfer)} id="transfer-accept" title="Eigentümerschaft übernehmen?" confirm="Übernahme bestätigen"
      symbol="check" busy={transferBusy} onClose={() => setTransferDialog(null)} onConfirm={() => { void respond('accept') }}>
      <Typography>Du wirst neuer Owner mit vollständigen Verwaltungsrechten.</Typography>
      <Typography>{shownTransfer?.requesterUsername} wird zu einem normalen Mitglied. Alle Spiele, Decks, Mitglieder und Statistiken bleiben erhalten.</Typography>
    </ConfirmDialog>
    {/* #441: the same parchment sheet, place and lifetime as the app notice. */}
    <PageNotice key={currentToast?.key} open={Boolean(currentToast)} kind={currentToast?.shown ? 'info' : 'success'}
      message={currentToast?.message} onClose={() => setToasts(current => current.slice(1))} />
  </Stack>
}

/** Recipient-only offer banner shown above all four group tabs (#198 wireframe 06a). */
function TransferBanner({ transfer, busy, onInfo, onDecline, onAccept }: {
  transfer: OwnershipTransfer; busy: boolean; onInfo: () => void; onDecline: () => void; onAccept: () => void
}) {
  return <Box component="section" aria-labelledby="transfer-banner-title"
    sx={{ p: 2, border: '1px solid', borderColor: 'interaction.border', borderRadius: 1, bgcolor: 'background.raised', display: 'grid', gap: 1.5 }}>
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 1, mt: -1 }}>
        <Typography component="h3" id="transfer-banner-title" sx={{ fontWeight: 600, overflowWrap: 'break-word', minWidth: 0 }}>Eigentümerübertragung</Typography>
        <Button size="small" color="secondary" onClick={onInfo} sx={{ ml: 'auto', flexShrink: 0, minHeight: 44, mr: -1, px: 1, fontSize: '0.8125rem' }}>Was bedeutet das?</Button>
      </Box>
      <Typography sx={{ overflowWrap: 'break-word' }}>{transfer.requesterUsername} möchte dir die Eigentümerschaft übertragen.</Typography>
    </Box>
    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
      <Button variant="outlined" color="secondary" disabled={busy} onClick={onDecline} sx={{ minHeight: 48 }}>Ablehnen</Button>
      <Button variant="contained" disabled={busy} onClick={onAccept} sx={{ minHeight: 48 }}>Annehmen</Button>
    </Box>
  </Box>
}

/** Nonblocking, non-auto-dismissing confirmation after an acknowledged save. */
function SavedGamePanel({ onAgain, onDismiss }: { onAgain: () => void; onDismiss: () => void }) {
  return <ParchmentCard component="section" aria-labelledby="game-saved-title" sx={{
    p: 2, mb: 3, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 2,
    '@media (forced-colors: active)': { borderColor: 'CanvasText', '&::before': { display: 'none' } },
  }}>
    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: { xs: 1, sm: 1.5 } }}>
      <Box aria-hidden="true" sx={{ display: 'grid', placeItems: 'center', width: 32, height: 32, flexShrink: 0, borderRadius: '50%', border: '2px solid', color: 'success.main' }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m5 12 5 5 9-10" /></svg>
      </Box>
      <Box role="status" sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="h3" variant="h6" id="game-saved-title"
          sx={theme => ({ [theme.breakpoints.down('sm')]: { fontSize: '1.125rem' } })}>Spiel erfolgreich gespeichert</Typography>
        <Typography sx={{ color: 'text.secondary' }}>Deine Partie ist jetzt in der Spielehistorie dieser Playgroup sichtbar.</Typography>
      </Box>
      <IconButton aria-label="Hinweis schließen" onClick={onDismiss} sx={{
        width: 48, height: 48, flexShrink: 0, mt: -1, mr: -1, color: 'text.primary',
        '&.Mui-focusVisible, &:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 },
        '@media (forced-colors: active)': { '&.Mui-focusVisible, &:focus-visible': { outlineColor: 'Highlight' } },
      }}>
        <CloseIcon />
      </IconButton>
    </Box>
    <WaxSealButton symbol="repeatGame" label="Noch ein Spiel – gleiche Spieler" caption="Noch ein Spiel – gleiche Spieler" size={SEAL_PROMINENT}
      onClick={onAgain} style={{ justifySelf: 'center' }} />
  </ParchmentCard>
}
