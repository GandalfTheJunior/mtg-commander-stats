import { ParchmentHeading } from '../../shared/ui/ParchmentHeading'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { SEAL_PROMINENT, WaxSealButton } from '../../shared/ui/WaxSealButton'
import { Alert, Box, Button, ButtonBase, DialogActions, DialogContent, DialogTitle, IconButton, ListSubheader, MenuItem,
  Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material'
import { ApiError } from '../../shared/http/client'
import { changeMemberRole, createQuickProfile, deleteQuickProfile, offerOwnership, removeMember, renameQuickProfile, withdrawOwnership, type GroupDetails, type GroupMember, type OwnershipTransfer } from './api'
import type { CurrentUser } from '../auth/api'
import { groupUrl } from './groupNavigation'
import { ParchmentCard } from '../../shared/ui/ParchmentCard'
import { DialogSeal, ParchmentDialog } from '../../shared/ui/ParchmentDialog'
import { ParchmentMenu } from '../../shared/ui/ParchmentMenu'
import { sealActionsSx } from '../../shared/ui/parchmentDialogSx'
import { useRetained } from '../../shared/ui/useRetained'
import type { WaxSealSymbol } from '../../shared/ui/WaxSealButton'
import InvitationDialog from './InvitationDialog'
import { InkTabIndicator } from './InkTabIndicator'
import ProfileClaimDialog from '../claims/ProfileClaimDialog'
import { useInvitationCreation } from './useInvitationCreation'
import { displaySuffixes } from './groupSuffixes'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'
import { sheetFieldOutline } from '../../shared/ui/parchmentSx'
import { actionLabels, blank, canonicalName, directoryMemory, offerDirectoryMemory, fallbackOverflowRows, filters, matchesFilter, memberActions, normalized, roleLabel,
  type DirectoryMemory, type MemberAction, type MemberFilter } from './membersModel'

/**
 * Shared confirmation layout for the approved #198 dialogs: title with X, body, quiet note, and the main action as a
 * stamped wax seal with the secondary action below it (#457) on a parchment sheet that unrolls and rolls up again.
 */
export function ConfirmDialog({ open, title, children, note, confirm, symbol, busy, onConfirm, onClose, id, cancel }: {
  open: boolean; title: string; children: ReactNode; note?: string; confirm: string; busy: boolean
  /** Relief of the main action's wax seal (#457). */
  symbol: WaxSealSymbol
  onConfirm: () => void; onClose: () => void; id: string
  /** Replaces the default Abbrechen secondary button. */
  cancel?: { label: string; onClick: () => void }
}) {
  return <ParchmentDialog open={open} onClose={busy ? undefined : onClose} aria-labelledby={`${id}-title`} aria-describedby={`${id}-body`} fullWidth maxWidth="xs"
    paperSx={{ m: 2, width: 'calc(100% - 32px)' }}>
    {/* #449: on 320px phones long German compounds (Eigentümerschaft) must fit the title line beside the X. */}
    <DialogTitle id={`${id}-title`} sx={{ pl: { xs: 2, sm: 3 }, pr: 7, fontWeight: 600, fontSize: { xs: '1.25rem', sm: undefined } }}>{title}</DialogTitle>
    <IconButton aria-label="Schließen" onClick={onClose} disabled={busy} sx={{ position: 'absolute', top: 8, right: 8, width: 48, height: 48 }}>
      <CloseIcon />
    </IconButton>
    <DialogContent id={`${id}-body`} sx={{ display: 'grid', gap: 2 }}>
      {children}
      {note && <Typography variant="body2" sx={{ color: 'text.secondary' }}>{note}</Typography>}
    </DialogContent>
    <DialogActions disableSpacing sx={sealActionsSx}>
      <DialogSeal symbol={symbol} label={confirm} caption={confirm} busy={busy} onClick={onConfirm} />
      <Button variant="outlined" color="secondary" onClick={cancel?.onClick ?? onClose} disabled={busy}>{cancel?.label ?? 'Abbrechen'}</Button>
    </DialogActions>
  </ParchmentDialog>
}


export function CloseIcon() {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18" /></svg>
}

type Pending = { action: Exclude<MemberAction, 'deck' | 'rename' | 'claim'>; member: GroupMember }
/** `unverified`: an ambiguous rename could not be reconciled yet; saving stays blocked until a state check succeeds. */
type Rename = { member: GroupMember; value: string; focused: boolean; error: string | null; created: boolean; unverified?: boolean }

export default function MembersDirectory({ groupId, details, currentUser, transfer, transferStale, refresh, onAccessError, onToast, onTransfer }: {
  groupId: string
  details: GroupDetails
  currentUser: CurrentUser
  /** The pending transfer visible to this viewer (OWNER requester or ADMIN target), if any. */
  transfer: OwnershipTransfer | null
  /** The latest transfer-status read failed; no new offer may be started until it is confirmed again. */
  transferStale: boolean
  /** Authoritative re-read of group details and transfer status; null when it could not be confirmed. */
  refresh: () => Promise<GroupDetails | null>
  onAccessError: (error: unknown) => void
  onToast: (message: string) => void
  onTransfer: (transfer: OwnershipTransfer | null) => void
}) {
  const navigate = useNavigate()
  const invitation = useInvitationCreation(groupId, onAccessError)
  const [shownInvitation, setShownInvitation] = useState(invitation.state)
  if (invitation.state !== null && invitation.state !== shownInvitation) setShownInvitation(invitation.state)
  const location = useLocation()
  const [restored] = useState(() => directoryMemory(location.state, currentUser.id, groupId))
  const [filter, setFilter] = useState<MemberFilter>(restored?.filter ?? 'all')
  const [search, setSearch] = useState(restored?.search ?? '')
  const [overflowing, setOverflowing] = useState(false)
  const [menu, setMenu] = useState<{ anchor: HTMLElement; member: GroupMember } | null>(null)
  const [confirm, setConfirm] = useState<Pending | null>(null)
  const [created, setCreated] = useState<GroupMember | null>(null)
  const [rename, setRename] = useState<Rename | null>(null)
  const [claim, setClaim] = useState<GroupMember | null>(null)
  const [reveal, setReveal] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [creatingProfile, setCreatingProfile] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const pending = useRef(false)
  const life = useRef<AbortController | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const controller = new AbortController()
    life.current = controller
    return () => controller.abort()
  }, [])

  const suffixes = displaySuffixes(details.members.map(member => ({ id: member.userId, name: member.username })))
  const isOwnRow = (member: GroupMember) => member.userId.toLowerCase() === currentUser.id.toLowerCase()
  // The claim dialog exists only while the fresh roster still offers it: a demotion or a vanished profile retires it and its code.
  const claimTarget = claim && details.role !== 'MEMBER'
    ? details.members.find(member => member.quickProfile && member.userId.toLowerCase() === claim.userId.toLowerCase()) ?? null : null
  // #457: the claim dialog stays mounted while its sheet rolls up; each opening mounts a fresh one.
  const [shownClaim, setShownClaim] = useState(claimTarget)
  if (claimTarget && claimTarget !== shownClaim) setShownClaim(claimTarget)
  const [claimOpening, setClaimOpening] = useState(0)
  const ownerTransfer = transfer && details.role === 'OWNER' && transfer.requesterId.toLowerCase() === currentUser.id.toLowerCase() ? transfer : null
  const subset = details.members.filter(member => matchesFilter(member, filter))
  const term = normalized(search)
  const visible = term ? subset.filter(member => normalized(member.username).includes(term)) : subset
  const showSearch = overflowing || search !== ''

  // Search only appears when the unfiltered roster would overflow its bounded list area.
  const measure = useCallback(() => {
    const element = list.current
    if (!element) return
    const row = element.querySelector<HTMLElement>('li')
    const style = getComputedStyle(element)
    const limit = parseFloat(style.maxHeight)
    const rowHeight = row?.offsetHeight ?? 0
    const count = details.members.length
    // The cards are separated by the list's row gap (#429); `max-height` also covers padding and
    // borders when the list uses `border-box` sizing.
    const gaps = (parseFloat(style.rowGap) || 0) * Math.max(count - 1, 0)
    const box = style.boxSizing === 'border-box'
      ? [style.paddingTop, style.paddingBottom, style.borderTopWidth, style.borderBottomWidth].reduce((sum, value) => sum + (parseFloat(value) || 0), 0)
      : 0
    setOverflowing(rowHeight > 0 && Number.isFinite(limit)
      ? rowHeight * count + gaps + box > limit
      : count > fallbackOverflowRows)
  }, [details.members.length])
  useLayoutEffect(measure, [measure, visible.length])
  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])

  // Back from a member's decks restores filter, search and both scroll offsets after the group heading took focus.
  useEffect(() => {
    if (!restored) return
    const frame = requestAnimationFrame(() => {
      if (list.current) list.current.scrollTop = restored.listScroll
      window.scrollTo(0, restored.pageScroll)
    })
    return () => cancelAnimationFrame(frame)
  }, [restored])

  // A newly created profile is revealed in Alle with the search cleared.
  useEffect(() => {
    if (!reveal) return
    const row = list.current?.querySelector<HTMLElement>(`[data-member="${reveal}"]`)
    if (!row) return
    row.scrollIntoView?.({ block: 'nearest' })
    row.querySelector<HTMLElement>('[data-row-action]')?.focus({ preventScroll: true })
    setReveal(null)
  }, [reveal, details])

  function remember() {
    const memory: DirectoryMemory = { filter, search, listScroll: list.current?.scrollTop ?? 0, pageScroll: window.scrollY }
    const state = typeof location.state === 'object' && location.state !== null ? location.state as Record<string, unknown> : {}
    // Only an opaque token enters history state; the presentation stays in memory for this user, group and session.
    const token = offerDirectoryMemory(currentUser.id, groupId, memory, location.state)
    void navigate(location.pathname, { replace: true, state: { ...state, membersDirectory: token } })
  }
  function openDecks(member: GroupMember, create = false) {
    remember()
    // Both destinations return through history so Back restores the remembered directory presentation.
    void navigate(`${groupUrl(groupId, 'members')}/${encodeURIComponent(member.userId)}/decks${create ? '/new' : ''}`,
      { state: { fromMembers: true } })
  }

  /** Writes only report success after confirmation; anything else is reconciled by an authoritative read. */
  async function reconcile(error: unknown, fallback: string) {
    if (error instanceof ApiError && error.status === 401) { onAccessError(error); return }
    const fresh = await refresh()
    if (life.current?.signal.aborted) return
    if (!fresh) { setFeedback(`${fallback} Der aktuelle Stand konnte nicht geladen werden. Lade die Gruppe neu, bevor du es erneut versuchst.`); return }
    setFeedback(error instanceof ApiError && error.status === 403 ? 'Diese Aktion ist für dich nicht mehr erlaubt. Die Mitgliederliste wurde aktualisiert.'
      : error instanceof ApiError && error.status === 404 ? 'Dieses Mitglied ist nicht mehr aktiv. Die Mitgliederliste wurde aktualisiert.'
        : error instanceof ApiError && error.status === 409 ? 'Die Playgroup wurde zwischenzeitlich geändert. Prüfe den aktualisierten Stand und versuche es bei Bedarf erneut.'
          : `${fallback} Prüfe den aktualisierten Stand, bevor du es erneut versuchst.`)
  }
  async function write<T>(operation: (signal: AbortSignal) => Promise<T>, fallback: string): Promise<T | undefined> {
    if (pending.current || !life.current) return undefined
    const signal = life.current.signal
    pending.current = true
    setBusy(true)
    setFeedback(null)
    try {
      return await operation(signal)
    } catch (error) {
      if (!signal.aborted) await reconcile(error, fallback)
      return undefined
    } finally {
      if (!signal.aborted) { pending.current = false; setBusy(false) }
    }
  }

  function choose(action: MemberAction, member: GroupMember) {
    setMenu(null)
    if (action === 'deck') openDecks(member, true)
    else if (action === 'rename') setRename({ member, value: '', focused: false, error: null, created: false })
    else if (action === 'claim') { setClaim(member); setClaimOpening(opening => opening + 1) }
    else setConfirm({ action, member })
  }

  async function confirmAction() {
    if (!confirm) return
    const { action, member } = confirm
    const fallbacks = {
      promote: 'Die Ernennung wurde nicht bestätigt.', demote: 'Die Zurückstufung wurde nicht bestätigt.',
      remove: 'Die Entfernung wurde nicht bestätigt.', delete: 'Die Löschung wurde nicht bestätigt.',
      transfer: 'Das Angebot wurde nicht bestätigt.',
    }
    const result = await write(async signal => {
      if (action === 'promote' || action === 'demote') await changeMemberRole(groupId, member.userId, action === 'promote' ? 'ADMIN' : 'MEMBER', signal)
      else if (action === 'remove') await removeMember(groupId, member.userId, signal)
      else if (action === 'delete') await deleteQuickProfile(groupId, member.userId, signal)
      else onTransfer(await offerOwnership(groupId, member.userId, signal))
      return true
    }, fallbacks[action])
    if (life.current?.signal.aborted) return
    setConfirm(null)
    if (!result) return
    onToast(action === 'promote' ? `${member.username} ist jetzt Admin.`
      : action === 'demote' ? `${member.username} ist jetzt Mitglied.`
        : action === 'remove' ? `${member.username} wurde aus der Playgroup entfernt.`
          : action === 'delete' ? `„${member.username}“ wurde gelöscht.`
            : `Angebot an ${member.username} gesendet.`)
    // Server-confirmed state decides the refreshed rows, order and permissions.
    if (!await refresh() && !life.current?.signal.aborted) setFeedback('Die Änderung wurde bestätigt, aber die Mitgliederliste konnte nicht aktualisiert werden. Lade die Gruppe neu.')
  }

  async function createProfile() {
    if (pending.current) return
    setCreatingProfile(true)
    const profile = await write(signal => createQuickProfile(groupId, signal), 'Das Schnellprofil wurde nicht bestätigt.')
    if (!life.current?.signal.aborted) setCreatingProfile(false)
    if (!profile || life.current?.signal.aborted) return
    setCreated(profile)
    void refresh()
  }
  function finishCreated(profile: GroupMember) {
    setCreated(null)
    setRename(null)
    setFilter('all')
    setSearch('')
    setReveal(profile.userId)
  }

  async function saveRename() {
    if (!rename || rename.unverified || blank(rename.value) || pending.current || !life.current) return
    const { member, value, created: fromCreate } = rename
    const signal = life.current.signal
    pending.current = true
    setBusy(true)
    setRename(current => current && { ...current, error: null })
    try {
      const renamed = await renameQuickProfile(groupId, member.userId, value, signal)
      if (signal.aborted) return
      onToast(`Schnellprofil umbenannt in „${renamed.username}“.`)
      if (fromCreate) finishCreated(renamed)
      else setRename(null)
      if (!await refresh() && !signal.aborted) setFeedback('Die Umbenennung wurde bestätigt, aber die Mitgliederliste konnte nicht aktualisiert werden. Lade die Gruppe neu.')
    } catch (error) {
      if (signal.aborted) return
      if (error instanceof ApiError && error.status === 409 && error.code === 'QUICK_PROFILE_NAME_TAKEN') {
        setRename(current => current && { ...current, error: 'Diesen Namen verwendet bereits ein anderes Schnellprofil dieser Playgroup. Wähle einen anderen Namen.' })
      } else if (error instanceof ApiError && error.status === 400) {
        setRename(current => current && { ...current, error: error.code === 'NAME_TOO_LONG'
          ? 'Der Name ist zu lang. Verwende höchstens 20 Zeichen.'
          : 'Der Name wurde nicht akzeptiert. Erlaubt sind Buchstaben, Ziffern 0–9, Satzzeichen und einzelne Leerzeichen zwischen Wörtern, keine Emojis.' })
      } else if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        // The profile (or access) is gone: never reopen the "Schnellprofil erstellt" dialog for it.
        setRename(null)
        setCreated(null)
        await reconcile(error, 'Die Umbenennung wurde nicht bestätigt.')
      } else {
        // Ambiguous outcome: keep the typed name and reconcile before any retry is possible.
        await reconcileRename(member, value, fromCreate, signal)
      }
    } finally {
      if (!signal.aborted) { pending.current = false; setBusy(false) }
    }
  }
  /** Awaits an authoritative read after an ambiguous rename; the caller keeps writes blocked meanwhile. */
  async function reconcileRename(member: GroupMember, value: string, fromCreate: boolean, signal: AbortSignal) {
    const fresh = await refresh()
    if (signal.aborted) return
    if (!fresh) {
      setRename(current => current && { ...current, unverified: true,
        error: 'Die Umbenennung konnte nicht bestätigt werden und der aktuelle Stand konnte nicht geladen werden. Prüfe den Stand, bevor du erneut speicherst.' })
      return
    }
    const current = fresh.members.find(candidate => candidate.userId.toLowerCase() === member.userId.toLowerCase())
    if (!current?.quickProfile) {
      setRename(null)
      setCreated(null)
      setFeedback('Dieses Schnellprofil ist nicht mehr aktiv. Die Mitgliederliste wurde aktualisiert.')
    } else if (current.username === canonicalName(value)) {
      // The earlier write did reach the server.
      onToast(`Schnellprofil umbenannt in „${current.username}“.`)
      if (fromCreate) finishCreated(current)
      else setRename(null)
    } else {
      setRename(existing => existing && { ...existing, member: current, unverified: false,
        error: `Die Umbenennung wurde nicht übernommen. Der aktuelle Name ist „${current.username}“. Du kannst erneut speichern.` })
    }
  }
  async function checkRename() {
    if (!rename || pending.current || !life.current) return
    const signal = life.current.signal
    pending.current = true
    setBusy(true)
    try {
      await reconcileRename(rename.member, rename.value, rename.created, signal)
    } finally {
      if (!signal.aborted) { pending.current = false; setBusy(false) }
    }
  }
  function closeRename() {
    if (busy || !rename) return
    // Cancelling never deletes a just-created profile; it keeps its generated name.
    if (rename.created) finishCreated(rename.member)
    else setRename(null)
  }

  async function withdraw() {
    if (!ownerTransfer) return
    const done = await write(async signal => { await withdrawOwnership(groupId, ownerTransfer.id, signal); return true },
      'Die Anfrage konnte nicht zurückgezogen werden.')
    if (!done || life.current?.signal.aborted) return
    onTransfer(null)
    onToast('Dein Angebot zur Eigentümerübertragung wurde zurückgezogen.')
    void refresh()
  }

  const menuActions = menu ? memberActions(details.role, currentUser.id, menu.member, Boolean(transfer) || transferStale) : []
  // #457: the dialogs keep showing their subject while their sheet rolls up after closing.
  const shownConfirm = useRetained(confirm)
  const confirmCopy = shownConfirm && dialogCopy(shownConfirm)
  const shownCreated = useRetained(created)
  const shownRename = useRetained(rename)

  return <Stack component="section" aria-labelledby="members-heading" sx={{ gap: 2, minWidth: 0 }}>
    {/* Heading, the two create actions and the filters share one parchment sheet (#437). */}
    <ParchmentSheet><Stack sx={{ gap: 2 }}>
    <ParchmentHeading id="members-heading" title="Mitglieder" />
    <Box component="span" id="member-row-hint" sx={{ display: 'none' }}>Öffnet die Decks dieses Mitglieds</Box>
    {/* #471: both seals share the row equally; their captions wrap between words on narrow phones. */}
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1, justifyItems: 'center', alignItems: 'start' }}>
      <WaxSealButton symbol="addPlayer" label="Spieler einladen" caption="Spieler einladen" size={SEAL_PROMINENT}
        busy={invitation.busy} focusableWhileBusy onClick={invitation.create} />
      <WaxSealButton symbol="quickProfile" label="Schnellprofil erstellen" caption="Schnellprofil erstellen" size={SEAL_PROMINENT}
        busy={creatingProfile} disabled={busy} onClick={() => { void createProfile() }} />
    </Box>
    {/* The filters read as labels on the parchment like the playgroup tabs, with the same ink indicator (#466). */}
    <Box data-ink-indicator="member-filters" sx={{ position: 'relative', isolation: 'isolate' }}>
      <ToggleButtonGroup exclusive fullWidth size="small" value={filter} aria-label="Mitglieder filtern"
        onChange={(_event, value: MemberFilter | null) => { if (value) setFilter(value) }}
        sx={{ '& .MuiToggleButton-root.MuiToggleButtonGroup-grouped': { minHeight: 48, px: 0.5, textTransform: 'none', lineHeight: 1.25, fontSize: { xs: '0.75rem', sm: '0.875rem' },
          // The tabs' line height, no borders or fills; the selected label uses the primary ink like the selected tab (#461).
          // The label sits 4px above center, so the underline under a wrapped second line stays inside the cell.
          pt: 0.5, pb: 1.5, m: 0, border: 0, borderRadius: 0, color: 'text.secondary', bgcolor: 'transparent',
          '&:hover, &.Mui-selected, &.Mui-selected:hover': { bgcolor: 'transparent' }, '&.Mui-selected': { color: 'text.primary' },
          '&.Mui-focusVisible, &:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -3 } } }}>
        {/* The inner span stays inline, so a wrapped label is measured line by line (shadow and underline follow the text). */}
        {filters.map(option => <ToggleButton key={option.value} value={option.value} disableRipple>
          <Box component="span" sx={{ textAlign: 'center' }}><span data-ink-label=""><FilterLabel text={option.label} /></span></Box>
        </ToggleButton>)}
      </ToggleButtonGroup>
      <InkTabIndicator value={filter} selected='[aria-pressed="true"]' />
    </Box>
    </Stack></ParchmentSheet>
    {/* The search keeps sticking while the list scrolls, on its own parchment strip (#437). */}
    {showSearch && <Box sx={{ position: 'sticky', top: 0, zIndex: 1 }}>
      {/* The sheet's own padding keeps the field clear of the torn edge and its yellowed rim. */}
      <ParchmentSheet>
        <TextField inputRef={searchInput} type="search" value={search} onChange={event => setSearch(event.target.value)}
          placeholder="Mitglieder suchen …" fullWidth size="small"
          slotProps={{ htmlInput: { 'aria-label': 'Mitglieder suchen' }, input: { sx: sheetFieldOutline } }}
          sx={{ '& input': { minHeight: 32 } }} />
      </ParchmentSheet>
    </Box>}
    {ownerTransfer && <Box component="section" aria-labelledby="pending-transfer-title" role="status"
      sx={{ p: 2, border: '1px solid', borderColor: 'interaction.border', borderRadius: 1, bgcolor: 'background.raised', display: 'grid', gap: 0.5 }}>
      <Typography id="pending-transfer-title" sx={{ fontWeight: 600 }}>Eigentümerübertragung angefragt</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>Angebot an {ownerTransfer.targetUsername} · Antwort ausstehend</Typography>
      <Button color="secondary" disabled={busy} onClick={() => { void withdraw() }}
        sx={{ justifySelf: 'start', minHeight: 44, px: 0, textDecoration: 'underline', textUnderlineOffset: '0.25em' }}>Anfrage zurückziehen</Button>
    </Box>}
    {feedback && <Alert severity="error" role="alert" onClose={() => setFeedback(null)}
      sx={{ '& .MuiAlert-message': { minWidth: 0, overflowWrap: 'break-word' } }}>{feedback}</Alert>}
    {visible.length === 0 ? <EmptyState term={search} filter={filter}
      onReset={() => { setSearch(''); searchInput.current?.focus() }} onAll={() => setFilter('all')} />
      : <Box component="ul" ref={list} aria-label="Aktive Mitglieder"
        // `isolation` keeps the cards' stacked content below the sticky search field. The padding
        // leaves room for the parchment's torn edge, shadow and focus outline inside the scroll area.
        sx={{ listStyle: 'none', p: 1, m: 0, display: 'grid', gap: 1, isolation: 'isolate',
          maxHeight: 'max(320px, calc(100dvh - 300px))', overflowY: 'auto', overscrollBehavior: 'contain' }}>
        {visible.map(member => {
          const actions = memberActions(details.role, currentUser.id, member, Boolean(transfer) || transferStale)
          const suffix = suffixes.get(member.userId)
          // Compact parchment sheet without the rolled edge (#429).
          return <ParchmentCard component="li" key={member.userId} data-member={member.userId} sx={{ flexShrink: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 72, py: 1, pl: 1.5, pr: 0.5 }}>
              <ButtonBase data-row-action onClick={() => openDecks(member)} aria-describedby="member-row-hint"
                sx={{ position: 'static', flex: 1, minWidth: 0, justifyContent: 'flex-start', textAlign: 'left', display: 'block',
                  // The stretched layers make the whole card the target: `::after` takes the clicks across the
                  // card and carries the ink wash below the text, `::before` the focus outline above it. The
                  // actions button stays on top and outside this button, so pressing it does not press the card.
                  '&::before, &::after': { content: '""', position: 'absolute', inset: 0 },
                  '&::before': { pointerEvents: 'none' },
                  '&::after': { zIndex: -1, transition: 'background-color 150ms ease-out',
                    '@media (prefers-reduced-motion: reduce)': { transition: 'none' } },
                  '&:hover::after': { bgcolor: 'parchment.wash' },
                  '&:active::after': { bgcolor: 'parchment.washPressed', transition: 'none' },
                  // Only the card-wide ink outline marks focus, not the global button outline around the text.
                  '&:focus-visible': { outline: 'none' },
                  '&.Mui-focusVisible::before, &:focus-visible::before': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -3 } }}>
                <Typography component="span" sx={{ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden',
                  fontSize: '1.0625rem', overflowWrap: 'break-word' }}>
                  {member.username}
                  {suffix && <Typography component="span" variant="body2" sx={{ color: 'text.secondary' }}> · ID: {suffix}</Typography>}
                  {isOwnRow(member) && <Typography component="span" sx={{ fontSize: 'inherit' }}> (Du)</Typography>}
                </Typography>
                <Typography component="span" variant="body2" sx={{ display: 'block', color: 'text.secondary' }}>{roleLabel(member)}</Typography>
              </ButtonBase>
              {actions.length > 0 && <IconButton aria-label={`Aktionen für ${member.username}${suffix ? ` (ID: ${suffix})` : ''}`} aria-haspopup="menu"
                aria-expanded={menu?.member.userId === member.userId} disabled={busy}
                onClick={event => { event.stopPropagation(); setMenu({ anchor: event.currentTarget, member }) }}
                // Ink-outlined button on the paper, with the parchment controls' hover and pressed tones (#382).
                sx={{ position: 'relative', zIndex: 1, width: 48, height: 48, flexShrink: 0, borderRadius: 1, color: 'text.primary',
                  border: '1px solid', borderColor: 'interaction.border',
                  '&:hover': { bgcolor: 'interaction.hover' }, '&:active': { bgcolor: 'interaction.pressed' },
                  '&.Mui-focusVisible, &:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 },
                  '&.Mui-disabled': { color: 'text.disabled', borderColor: 'text.disabled' } }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
                  <circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" />
                </svg>
              </IconButton>}
              <Box component="span" aria-hidden="true" sx={{ flexShrink: 0, width: 24, textAlign: 'center', fontSize: 28, lineHeight: 1, color: 'text.secondary', pointerEvents: 'none' }}>›</Box>
            </Box>
          </ParchmentCard>
        })}
      </Box>}
    {/* #468: the actions unroll on a parchment scroll from the bottom to the top. */}
    <ParchmentMenu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(null)}
      slotProps={{ list: { 'aria-label': menu ? `Aktionen für ${menu.member.username}` : undefined } }}>
      {menu && <ListSubheader sx={{ lineHeight: 2.5, fontWeight: 600 }}>{menu.member.username} · {roleLabel(menu.member)}</ListSubheader>}
      {menuActions.map(action => <MenuItem key={action} sx={{ minHeight: 48 }} onClick={() => menu && choose(action, menu.member)}>{actionLabels[action]}</MenuItem>)}
    </ParchmentMenu>
    {confirmCopy && <ConfirmDialog open={Boolean(confirm)} id="member-confirm" title={confirmCopy.title} note={confirmCopy.note} confirm={confirmCopy.confirm}
      symbol={confirmCopy.symbol} busy={busy}
      onClose={() => setConfirm(null)} onConfirm={() => { void confirmAction() }}>
      {confirmCopy.body.map(text => <Typography key={text}>{text}</Typography>)}
    </ConfirmDialog>}
    <ConfirmDialog open={Boolean(created) && !rename} id="profile-created" title="Schnellprofil erstellt" confirm="Übernehmen" symbol="check" busy={busy}
      note="Das Profil wurde bereits gespeichert."
      onClose={() => created && finishCreated(created)} onConfirm={() => created && finishCreated(created)}
      cancel={{ label: 'Namen ändern', onClick: () => created && setRename({ member: created, value: '', focused: false, error: null, created: true }) }}>
      <Typography>Dein neues Schnellprofil heißt:</Typography>
      <Typography sx={{ fontWeight: 600, overflowWrap: 'break-word' }}>„{shownCreated?.username}“</Typography>
      <Typography>Möchtest du den Namen ändern oder direkt übernehmen?</Typography>
    </ConfirmDialog>
    <ParchmentDialog open={Boolean(rename)} onClose={closeRename} aria-labelledby="rename-title" fullWidth maxWidth="xs"
      paperSx={{ m: 2, width: 'calc(100% - 32px)' }}>
      <Box component="form" noValidate aria-busy={busy} onSubmit={event => { event.preventDefault(); void saveRename() }}>
        <DialogTitle id="rename-title" sx={{ pr: 7, fontWeight: 600 }}>Schnellprofil umbenennen</DialogTitle>
        <IconButton aria-label="Schließen" onClick={closeRename} disabled={busy} sx={{ position: 'absolute', top: 8, right: 8, width: 48, height: 48 }}><CloseIcon /></IconButton>
        <DialogContent sx={{ pt: 1 }}>
          <Typography component="label" htmlFor="rename-profile-name" sx={{ display: 'block', mb: 1, fontWeight: 600 }}>Profilname</Typography>
          {/* The old name is only a gray hint that disappears on focus; the new name must be typed explicitly. */}
          <TextField id="rename-profile-name" fullWidth autoComplete="off" disabled={busy} value={shownRename?.value ?? ''}
            placeholder={shownRename && !shownRename.focused ? shownRename.member.username : undefined}
            onFocus={() => setRename(current => current && { ...current, focused: true })}
            onBlur={() => setRename(current => current && { ...current, focused: false })}
            onChange={event => setRename(current => current && { ...current, value: event.target.value, error: null })}
            error={Boolean(shownRename?.error)}
            helperText={shownRename?.error ?? 'Gib einen neuen Namen mit höchstens 20 Zeichen ein.'}
            slotProps={{ formHelperText: { role: shownRename?.error ? 'alert' : undefined } }} />
        </DialogContent>
        <DialogActions disableSpacing sx={sealActionsSx}>
          {shownRename?.unverified
            ? <DialogSeal symbol="recheck" label="Stand erneut prüfen" caption="Stand erneut prüfen" busy={busy} onClick={() => { void checkRename() }} />
            : <DialogSeal type="submit" symbol="save" label="Speichern" caption="Speichern" busy={busy} disabled={!rename || blank(rename.value)} />}
          <Button variant="outlined" color="secondary" onClick={closeRename} disabled={busy}>Abbrechen</Button>
        </DialogActions>
      </Box>
    </ParchmentDialog>
    {shownClaim && <ProfileClaimDialog key={`${shownClaim.userId}:${claimOpening}`} open={Boolean(claimTarget)} groupId={groupId}
      profile={shownClaim} onClose={() => setClaim(null)}
      onExited={() => setShownClaim(null)}
      onUnauthorized={onAccessError} onTargetLost={error => { setClaim(null); void reconcile(error, 'Die Einladung wurde nicht bestätigt.') }} />}
    {/* #456: the last invitation stays shown while its sheet rolls up after closing. */}
    {shownInvitation && <InvitationDialog open={invitation.state !== null} state={shownInvitation} busy={invitation.busy}
      onRetry={invitation.create} onClose={invitation.close} onExited={() => setShownInvitation(null)} />}
  </Stack>
}

function dialogCopy({ action, member }: Pending): { title: string; body: string[]; note?: string; confirm: string; symbol: WaxSealSymbol } {
  const name = member.username
  switch (action) {
    case 'promote': return { title: 'Zum Admin ernennen?', confirm: 'Ernennung bestätigen', symbol: 'check', body: [
      `Möchtest du ${name} zum Admin ernennen?`,
      `${name} erhält zusätzliche Verwaltungsrechte, etwa zum Entfernen gewöhnlicher Mitglieder.`] }
    case 'demote': return { title: 'Zum Mitglied zurückstufen?', confirm: 'Zurückstufung bestätigen', symbol: 'check', body: [
      `Möchtest du ${name} zum Mitglied zurückstufen?`,
      `${name} verliert die Admin-Rechte und kann keine Mitglieder mehr verwalten.`] }
    case 'remove': return { title: 'Mitglied entfernen?', confirm: 'Mitglied entfernen', symbol: 'trash', body: [
      `Möchtest du ${name} wirklich aus dieser Playgroup entfernen?`,
      `${name} verliert sofort den Zugriff. Bereits aufgezeichnete Spiele und Statistiken bleiben erhalten.`],
    note: 'Ein späterer Beitritt ist mit einer neuen, gültigen Einladung möglich.' }
    case 'delete': return { title: 'Schnellprofil löschen?', confirm: 'Schnellprofil löschen', symbol: 'trash', body: [
      `Möchtest du „${name}“ wirklich löschen?`,
      'Das Profil wird entfernt und seine Decks stehen nicht mehr zur Auswahl. Bereits aufgezeichnete Spiele und Statistiken bleiben anonymisiert erhalten.'],
    note: 'Diese Aktion kann nicht rückgängig gemacht werden.' }
    case 'transfer': return { title: 'Eigentümerschaft anbieten?', confirm: 'Angebot senden', symbol: 'check', body: [
      `Möchtest du ${name} anbieten, die Eigentümerschaft dieser Playgroup zu übernehmen?`,
      `${name} muss das Angebot ausdrücklich annehmen. Bis dahin bleibst du Owner.`],
    note: 'Solange das Angebot aussteht, kannst du es zurückziehen.' }
  }
}

/**
 * A filter label breaks only before its last word, so a long label takes at most two lines on a narrow
 * screen and its cell never gets narrower than the words kept together (#466).
 */
function FilterLabel({ text }: { text: string }) {
  const last = text.lastIndexOf(' ')
  if (last < 0) return text
  return <><Box component="span" sx={{ whiteSpace: 'nowrap' }}>{text.slice(0, last)}</Box>{text.slice(last)}</>
}

function EmptyState({ term, filter, onReset, onAll }: { term: string; filter: MemberFilter; onReset: () => void; onAll: () => void }) {
  // Without a search term only Nur Schnellprofile can be empty: every active group has its registered OWNER.
  const searching = term !== ''
  if (!searching && filter !== 'quick') return null
  return <ParchmentSheet><Stack role="status" sx={{ alignItems: 'center', textAlign: 'center', gap: 1.5, py: 1 }}>
    <Typography component="p" variant="h6" sx={{ fontWeight: 600 }}>{searching ? 'Keine Mitglieder gefunden' : 'Keine Schnellprofile vorhanden'}</Typography>
    <Typography variant="body2" sx={{ color: 'text.secondary', overflowWrap: 'break-word' }}>
      {searching ? `Für „${term}“ gibt es keine Treffer.` : 'In dieser Playgroup wurden noch keine Schnellprofile erstellt.'}
    </Typography>
    <Button variant="outlined" color="secondary" onClick={searching ? onReset : onAll}
      sx={{ mt: 1, minHeight: 48, px: 2, color: 'text.primary', borderColor: 'text.secondary' }}>
      {searching ? 'Suche zurücksetzen' : 'Alle Mitglieder anzeigen'}
    </Button>
  </Stack></ParchmentSheet>
}
