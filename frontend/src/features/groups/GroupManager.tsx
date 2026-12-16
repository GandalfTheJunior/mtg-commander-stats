import { useCallback, useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { ParchmentCard } from '../../shared/ui/ParchmentCard'
import { DialogSeal, ParchmentDialog } from '../../shared/ui/ParchmentDialog'
import { sealActionsSx } from '../../shared/ui/parchmentDialogSx'
import { ParchmentSheet } from '../../shared/ui/ParchmentSheet'
import { StoneBackdrop } from '../../shared/ui/StoneBackdrop'
import { BARREL_INSET, parchmentPress } from '../../shared/ui/parchmentSx'
import { ApiError } from '../../shared/http/client'
import { createGroup, listGroups, type GroupListEntry } from './api'
import { useNavigate } from 'react-router'
import { groupSuffixes } from './groupSuffixes'
import { Alert, Box, Button, CardActionArea, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material'
import { SEAL_COMPACT, WaxSealButton, WaxSealLink } from '../../shared/ui/WaxSealButton'
import { AppThemeProvider } from '../../theme/AppThemeProvider'

type Notice = { kind: 'success' | 'error'; message: string } | null

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'Die Gruppenanfrage ist fehlgeschlagen. Bitte erneut versuchen.'
}

function Feedback({ notice }: { notice: Notice }) {
  return notice && <Alert severity={notice.kind} role={notice.kind === 'error' ? 'alert' : 'status'}
    sx={{ minWidth: 0, '& .MuiAlert-message': { minWidth: 0, overflowWrap: 'break-word' } }}>{notice.message}</Alert>
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
const counts = (group: GroupListEntry) => `${plural(group.memberCount, 'Mitglied', 'Mitglieder')} · ${plural(group.gameCount, 'Spiel', 'Spiele')}`

// The playgroup card is a parchment sheet with a rolled edge (#415); the content keeps clear of the roll.
// #538: one row, the card's own action on the left and the record seal beside it on the right.
const cardAction = {
  ...parchmentPress,
  display: 'block', flex: 1, minWidth: 0, textAlign: 'left', py: 1.5, pl: BARREL_INSET, pr: 1, minHeight: 72, color: 'text.primary',
  overflowWrap: 'break-word',
  '&.Mui-focusVisible, &:focus-visible': {
    outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -4,
  },
  '&.Mui-disabled': { bgcolor: 'action.disabledBackground', color: 'text.disabled', opacity: 1 },
} as const

// App keys this component by session lifetime. Retire reads and writes on unmount.
export default function GroupManager({ onUnauthorized, onDefaultEntryResolved }: {
  onUnauthorized: () => void
  onDefaultEntryResolved?: (groupId?: string) => void
}) {
  const navigate = useNavigate()
  const [groups, setGroups] = useState<GroupListEntry[]>([])
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)
  const [groupName, setGroupName] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [nameError, setNameError] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const request = useRef<AbortController | null>(null)
  const active = useRef(false)
  const pending = useRef(false)
  const nameInput = useRef<HTMLInputElement>(null)
  const suffixes = groupSuffixes(groups)

  useEffect(() => {
    active.current = true
    request.current = new AbortController()
    return () => { active.current = false; request.current?.abort() }
  }, [])

  const handleError = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) {
      setGroups([])
      onUnauthorized()
    } else setNotice({ kind: 'error', message: messageFrom(error) })
  }, [onUnauthorized])

  // Read the current entry intent when the request settles: deliberate navigation
  // to the list while loading cancels automatic opening without discarding the read.
  const resolveDefaultEntry = useEffectEvent((loaded?: GroupListEntry[]) => {
    if (!onDefaultEntryResolved) return
    const single = revision === 0 && loaded?.length === 1 ? loaded[0] : null
    onDefaultEntryResolved(single?.id)
  })

  useEffect(() => {
    let current = true
    const controller = new AbortController()
    listGroups(controller.signal).then((loaded) => {
      if (!current) return
      setGroups(loaded)
      setStatus('loaded')
      resolveDefaultEntry(loaded)
    }).catch((error: unknown) => {
      if (!current) return
      setGroups([])
      setStatus('error')
      handleError(error)
      if (!(error instanceof ApiError && error.status === 401)) resolveDefaultEntry()
    })
    return () => { current = false; controller.abort() }
  }, [revision, handleError])

  function closeDialog() {
    if (pending.current) return
    setDialogOpen(false)
    // Reconcile uncertain creation before offering another attempt from the list.
    if (createError) {
      setGroups([])
      setStatus('loading')
      setRevision(value => value + 1)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    // Match backend DisplayText boundaries; further name rules remain server-owned.
    const characters = Array.from(groupName.normalize('NFC'))
    const boundary = (character: string) => /\p{White_Space}/u.test(character) ||
      (character.codePointAt(0)! >= 0x1c && character.codePointAt(0)! <= 0x1f)
    while (characters.length && boundary(characters[0])) characters.shift()
    while (characters.length && boundary(characters[characters.length - 1])) characters.pop()
    const name = characters.join('')
    if (!name) { setNameError(true); nameInput.current?.focus(); return }
    pending.current = true
    setBusy(true)
    setCreateError(null)
    try {
      const group = await createGroup(name, request.current!.signal)
      if (!active.current) return
      setDialogOpen(false)
      void navigate(`/playgroups/${encodeURIComponent(group.id)}`)
    } catch (error) {
      if (!active.current) return
      if (error instanceof ApiError && error.status === 401) {
        setDialogOpen(false)
        handleError(error)
      } else setCreateError(error instanceof ApiError && error.status === 400
        ? 'Der Name wurde nicht akzeptiert. Erlaubt sind Buchstaben, Ziffern 0–9, Satzzeichen, Währungssymbole, + = < > und einzelne Leerzeichen zwischen Wörtern. Verwende höchstens 30 Zeichen und keine Emojis. Prüfe den Namen und versuche es erneut.'
        : 'Die Erstellung konnte nicht bestätigt werden. Prüfe nach dem Schließen des Dialogs zuerst die Playgroups, bevor du es erneut versuchst.')
    } finally {
      if (active.current) { pending.current = false; setBusy(false) }
    }
  }

  const loadingMessage = <Typography role="status">Playgroups werden geladen…</Typography>
  if (onDefaultEntryResolved && (status === 'loading' || (status === 'loaded' && groups.length === 1 && revision === 0))) {
    return <Stack><StoneBackdrop /><ParchmentSheet>{loadingMessage}</ParchmentSheet></Stack>
  }

  return (
    <Stack component="section" aria-labelledby="groups-heading"
      sx={{ gap: 3, minWidth: 0, color: 'text.primary', overflowWrap: 'break-word' }}>
      <StoneBackdrop />
      {/* Keep the list heading, its action and the immediate list status together. */}
      <ParchmentSheet><Stack sx={{ gap: 1.5 }}>
        {/* #471: the heading seal has no extra padding and a smaller gap, so "Meine Playgroups" stays on one line at 320px. */}
        <Stack direction="row" sx={{ gap: 1, justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography component="h2" variant="h5" id="groups-heading" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' }, fontWeight: 600 }}>Meine Playgroups</Typography>
          <WaxSealButton symbol="create" label="Playgroup erstellen" size={SEAL_COMPACT} style={{ flexShrink: 0, padding: 0 }} onClick={() => {
            setGroupName(''); setNameError(false); setCreateError(null); setDialogOpen(true)
          }} />
        </Stack>
        {status === 'loading' && loadingMessage}
        {status === 'loaded' && groups.length === 0 && <Typography>Du bist noch keiner Playgroup beigetreten. Erstelle eine eigene Playgroup oder öffne einen Einladungslink.</Typography>}
      </Stack></ParchmentSheet>
      {status === 'error' && (
        <ParchmentSheet><Stack sx={{ gap: 1 }}>
          <Typography>Playgroups konnten nicht geladen werden. Nutze „Playgroups aktualisieren“, um es erneut zu versuchen.</Typography>
          <AppThemeProvider><Feedback notice={notice} /></AppThemeProvider>
          <Button color="secondary" sx={{ color: 'text.primary' }}
            onClick={() => { setNotice(null); setGroups([]); setStatus('loading'); setRevision(value => value + 1) }}>Playgroups aktualisieren</Button>
        </Stack></ParchmentSheet>
      )}
      {status === 'loaded' && groups.length > 0 && (
        <Stack component="ul" aria-label="Deine Playgroups" sx={{ listStyle: 'none', p: 0, m: 0, gap: 2, minWidth: 0 }}>
          {groups.map((group) => (
            <ParchmentCard component="li" key={group.id} barrel sx={{ display: 'flex', alignItems: 'stretch' }}>
              <CardActionArea disableRipple sx={cardAction} onClick={() => { void navigate(`/playgroups/${encodeURIComponent(group.id)}`) }}
                aria-labelledby={`playgroup-name-${group.id}`} aria-description={`${counts(group)}, Übersicht, ${group.id}`}>
                <Typography component="span" id={`playgroup-name-${group.id}`} variant="h6" sx={{ display: 'block', fontWeight: 600 }}>
                  {group.name}{suffixes.has(group.id) && <> <Typography component="span" variant="body2"
                    sx={{ display: 'inline-block', maxWidth: '100%', color: 'text.secondary' }}>ID: {suffixes.get(group.id)}</Typography></>}
                </Typography>
                <Typography component="span" variant="body2" sx={{ display: 'block', color: 'text.secondary' }}>{counts(group)}</Typography>
              </CardActionArea>
              {/* A sibling of the card action, never inside it. The grain covers the sheet's 1px border, so 15px inside it keep 16px to the visible edge. */}
              <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0, pr: '15px' }}>
                <WaxSealLink to={`/playgroups/${encodeURIComponent(group.id)}/games/new`} symbol="recordGame" size={SEAL_COMPACT}
                  label={`Spiel erfassen: ${group.name}, ${group.id}`} />
              </Box>
            </ParchmentCard>
          ))}
        </Stack>
      )}
      <ParchmentDialog open={dialogOpen} onClose={closeDialog}
        aria-labelledby="create-group-heading" fullWidth maxWidth="xs"
        paperSx={{ m: 2, width: 'calc(100% - 32px)' }} onEntered={() => nameInput.current?.focus()}>
        <Box component="form" noValidate onSubmit={submit} aria-labelledby="create-group-heading" aria-busy={busy}>
          <DialogTitle id="create-group-heading" sx={{ p: { xs: 2, sm: 3 }, fontWeight: 600 }}>Playgroup erstellen</DialogTitle>
          <DialogContent sx={{ px: { xs: 2, sm: 3 }, pt: 2 }}>
            <Typography component="label" htmlFor="playgroups-create-name" sx={{ display: 'block', mb: 2, fontWeight: 600 }}>Name der Playgroup</Typography>
            <TextField inputRef={nameInput} id="playgroups-create-name" placeholder="z. B. Friday Commander" name="name" required disabled={busy} fullWidth
              value={groupName} onChange={(event) => { setGroupName(event.target.value); setNameError(false) }}
              error={nameError} helperText={nameError ? 'Bitte gib einen Namen für die Playgroup ein.' : undefined} />
            {busy && <Typography role="status" sx={{ mt: 2 }}>Playgroup wird erstellt…</Typography>}
            {createError && <Alert severity="error" sx={{ mt: 2 }}>{createError}</Alert>}
          </DialogContent>
          {/* #457: the main action as a stamped wax seal, centred above the secondary action. */}
          <DialogActions disableSpacing sx={{ ...sealActionsSx, p: { xs: 2, sm: 3 }, pt: 3 }}>
            <DialogSeal type="submit" symbol="plus" label="Erstellen" caption="Erstellen" busy={busy} />
            <Button variant="outlined" color="secondary" disabled={busy} onClick={closeDialog}>Abbrechen</Button>
          </DialogActions>
        </Box>
      </ParchmentDialog>
    </Stack>
  )
}
