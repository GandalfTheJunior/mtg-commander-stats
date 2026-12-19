import { useEffect, useId, useRef, useState } from 'react'
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, ButtonBase, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material'
import { ApiError } from '../../shared/http/client'
import { listArtworks, listDecks, updateCommanderArtwork, updateCompanionArtwork, type Artwork, type CommanderSelectionRef, type Deck, type SavedCommander, type SavedCompanion } from './api'
import { CommanderArtwork } from '../../shared/ui/CommanderArtwork'
import { sameFraming } from '../../shared/ui/artworkFraming'
import { FramingAction } from './ArtworkFramingDialog'
import { usePreviewArtwork } from './usePreviewArtwork'
import { safeArtworkUrl } from '../../shared/ui/artworkUrl'

type Presentation = Pick<Artwork, 'scryfallCardId' | 'artworkFaceIndex'>
const sameImage = (left: Presentation, right: Presentation) => left.scryfallCardId === right.scryfallCardId && left.artworkFaceIndex === right.artworkFaceIndex

const sameArt = (left: Artwork, right: Artwork) => sameImage(left, right) && sameFraming(left, right)

/** A saved card whose artwork a gallery changes: one Commander slot or the genuine Companion. */
export type ArtworkSlot = { kind: 'commander'; card: SavedCommander } | { kind: 'companion'; card: SavedCompanion }
const slotOf = (deck: Deck | undefined, slot: ArtworkSlot) => slot.kind === 'companion' ? deck?.companion ?? undefined
  : deck?.commanders.find(item => item.position === slot.card.position)

/** Loads the alternative illustrations of one gameplay identity and renders them as independent choices. */
function ArtworkOptions({ name, reference, current, disabled, busy, onPick, onUnauthorized }: {
  name: string; reference: CommanderSelectionRef; current: Presentation; disabled: boolean; busy: boolean
  onPick: (artwork: Artwork) => void; onUnauthorized: () => void
}) {
  const [options, setOptions] = useState<Artwork[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    const controller = new AbortController()
    listArtworks(reference, controller.signal).then(artworks => {
      if (active) setOptions(artworks.filter(art => safeArtworkUrl(art.artCropUrl)))
    }).catch((cause: unknown) => {
      if (!active) return
      if (cause instanceof ApiError && cause.status === 401) onUnauthorized()
      else setLoadError(true)
    })
    return () => { active = false; controller.abort() }
  }, [reference, revision, onUnauthorized])
  if (loadError) return <Alert severity="error">Artworks konnten nicht geladen werden.
    <Button onClick={() => { setLoadError(false); setOptions(null); setRevision(value => value + 1) }}>Erneut laden</Button>
  </Alert>
  if (options === null) return <Typography role="status">Artworks werden geladen…</Typography>
  if (options.length === 0) return <Typography>Keine verfügbaren Illustrationen gefunden.</Typography>
  return <Box component="ul" aria-label="Verfügbare Artworks" aria-busy={busy} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, listStyle: 'none', p: 0, m: 0, gap: 2 }}>
    {options.map((artwork, index) => <Box component="li" key={`${artwork.scryfallCardId}-${artwork.artworkFaceIndex}`}>
      <ButtonBase disabled={disabled} onClick={() => onPick(artwork)}
        aria-label={`Illustration ${index + 1}${artwork.artworkFaceIndex === null ? '' : `, Seite ${artwork.artworkFaceIndex + 1}`}${artwork.artist ? ` von ${artwork.artist}` : ''} auswählen`}
        aria-pressed={sameImage(current, artwork)}
        sx={{ display: 'block', width: '100%', textAlign: 'left', border: '2px solid', borderColor: sameImage(current, artwork) ? 'secondary.main' : 'divider', borderRadius: 1, overflow: 'hidden',
          '&:focus-visible, &.Mui-focusVisible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 } }}>
        <Box sx={{ aspectRatio: '4 / 3' }}><CommanderArtwork commander={{ name, artCropUrl: artwork.artCropUrl }} /></Box>
        <Stack sx={{ p: 1 }}>
          <Typography variant="body2">{artwork.artworkFaceIndex === null ? `Illustration ${index + 1}` : `Seite ${artwork.artworkFaceIndex + 1}`}{sameImage(current, artwork) ? ' · Aktuell' : ''}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>{artwork.artist || 'Künstlerangabe nicht verfügbar'}</Typography>
        </Stack>
      </ButtonBase>
    </Box>)}
  </Box>
}

type GalleryProps = { deck: Deck; onClose: () => void; onUpdated: (deck: Deck) => void; onReconciled: (decks: Deck[]) => void; onUnauthorized: () => void }

/** Every saved card with artwork, in display order: Commanders by position, then the genuine Companion. */
const slotsOf = (deck: Deck): ArtworkSlot[] => [
  ...[...deck.commanders].sort((left, right) => left.position - right.position).map(card => ({ kind: 'commander' as const, card })),
  ...(deck.companion ? [{ kind: 'companion' as const, card: deck.companion }] : []),
]
const keyOf = (slot: ArtworkSlot) => slot.kind === 'companion' ? 'companion' : `commander-${slot.card.position}`

/**
 * Collection gallery opened by the deck card's pencil (#431). A deck with a single artwork keeps the immediate
 * one-card gallery; a deck with Partners and/or a Companion edits all its artworks as one draft.
 */
export default function ArtworkGallery(props: GalleryProps) {
  const slots = slotsOf(props.deck)
  return slots.length === 1 ? <SingleArtworkGallery {...props} slot={slots[0]} /> : <MultiArtworkGallery {...props} slots={slots} />
}

/** Printing choices retain the immediate shortcut. Framing always waits for explicit confirmation. */
function SingleArtworkGallery({ deck, slot, onClose, onUpdated, onReconciled, onUnauthorized }: {
  deck: Deck; slot: ArtworkSlot; onClose: () => void; onUpdated: (deck: Deck) => void; onReconciled: (decks: Deck[]) => void; onUnauthorized: () => void
}) {
  const id = useId()
  const [phase, setPhase] = useState<'ready' | 'saving' | 'reconciling' | 'uncertain' | 'conflict'>('ready')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<Artwork>(slot.card)
  const [draft, setDraft] = useState<Artwork | null>(null)
  const pending = useRef(false)
  const attempted = useRef<Artwork | null>(null)
  const checking = useRef(false)
  const lifetime = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => { controller.abort(); lifetime.current = null }
  }, [])

  async function reconcile() {
    if (checking.current) return
    checking.current = true
    setPhase('reconciling')
    try {
      const decks = await listDecks(lifetime.current?.signal)
      if (!lifetime.current) return
      const updated = decks.find(item => item.id === deck.id)
      const current = slotOf(updated, slot)
      onReconciled(decks)
      if (!updated || !current || current.oracleId !== slot.card.oracleId) {
        setPhase('conflict')
        setError(`Das Deck wurde gelöscht oder der ${slot.kind === 'companion' ? 'Companion' : 'Commander'} wurde geändert. Die Deckliste ist aktualisiert. Schließe die Galerie und öffne bei Bedarf das aktuelle Artwork.`)
        return
      }
      setSaved(current)
      if (attempted.current && sameArt(current, attempted.current)) { onClose(); return }
      setError('Der gespeicherte Stand wurde geprüft. Bitte wähle das gewünschte Artwork erneut.')
      setPhase('ready'); pending.current = false
    } catch (cause) {
      if (!lifetime.current) return
      if (cause instanceof ApiError && cause.status === 401) { onUnauthorized(); return }
      setPhase('uncertain')
      setError('Das Speicherergebnis ist unklar. Prüfe zuerst den gespeicherten Stand, bevor du erneut wählst.')
    } finally { checking.current = false }
  }
  async function choose(artwork: Artwork) {
    if (pending.current) return
    if (sameArt(saved, artwork)) { onClose(); return }
    pending.current = true; attempted.current = artwork
    setPhase('saving'); setError('')
    try {
      const updated = slot.kind === 'companion'
        ? await updateCompanionArtwork(deck.id, slot.card, artwork, lifetime.current?.signal)
        : await updateCommanderArtwork(deck.id, { ...slot.card, ...saved }, artwork, lifetime.current?.signal)
      if (!lifetime.current) return
      onUpdated(updated); onClose()
    } catch (cause) {
      if (!lifetime.current) return
      if (cause instanceof ApiError && cause.status === 401) { onUnauthorized(); return }
      if (cause instanceof ApiError && [400, 403, 404, 409, 503].includes(cause.status)) {
        setError(cause.message); setPhase('ready'); pending.current = false
      } else await reconcile()
    }
  }
  const busy = phase === 'saving' || phase === 'reconciling' || phase === 'uncertain'
  return <Dialog open onClose={() => { if (!busy) onClose() }} aria-labelledby={`${id}-title`} fullWidth maxWidth="md">
    <DialogTitle id={`${id}-title`}>Artwork für {slot.card.name} ändern</DialogTitle>
    <DialogContent>
      <Typography sx={{ mb: 2 }}>{draft ? '„Fertig“ speichert deinen Ausschnitt. Eine andere Illustration setzt ihn zurück.' : 'Eine andere Illustration wird sofort gespeichert. Einen Ausschnitt bestätigst du mit „Fertig“.'} {slot.kind === 'companion' ? 'Der Companion bleibt' : 'Commander und Farben bleiben'} erhalten.</Typography>
      {phase === 'saving' && <Typography role="status">Artwork wird gespeichert…</Typography>}
      {phase === 'reconciling' && <Typography role="status">Gespeichertes Artwork wird geprüft…</Typography>}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {phase === 'uncertain' && <Button onClick={() => void reconcile()}>Gespeicherten Stand prüfen</Button>}
      <FramingAction name={slot.card.name} artwork={draft ?? saved} disabled={phase !== 'ready'} onApply={setDraft} />
      <ArtworkOptions name={slot.card.name} reference={slot.card.selectionRef} current={draft ?? saved} disabled={phase !== 'ready'}
        busy={phase === 'saving' || phase === 'reconciling'} onPick={artwork => {
          if (draft) {
            if (!sameImage(draft, artwork)) setDraft(artwork)
          } else if (sameImage(saved, artwork)) onClose()
          else void choose(artwork)
        }} onUnauthorized={onUnauthorized} />
      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>Illustrationen © Wizards of the Coast · Scryfall</Typography>
    </DialogContent>
    <DialogActions>
      {draft && phase !== 'conflict' ? <>
        <Button disabled={busy} onClick={onClose}>Abbrechen</Button>
        <Button variant="contained" disabled={busy} onClick={() => void choose(draft)}>Fertig</Button>
      </> : <Button disabled={busy} onClick={onClose}>Schließen</Button>}
    </DialogActions>
  </Dialog>
}

function ChevronIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
    strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6" /></svg>
}
const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * Multi-artwork gallery (#431): one collapsed section per card, at most one expanded. Choices are a local draft;
 * "Fertig" writes only the changed cards, one after another, and "Abbrechen" discards them. Saved cards stay saved
 * when a later write fails, and "Fertig" then retries only the remaining choices.
 */
function MultiArtworkGallery({ deck, slots, onClose, onUpdated, onReconciled, onUnauthorized }: GalleryProps & { slots: ArtworkSlot[] }) {
  const id = useId()
  const [phase, setPhase] = useState<'ready' | 'saving' | 'reconciling' | 'uncertain' | 'conflict'>('ready')
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [opened, setOpened] = useState<string[]>([])
  const [saved, setSaved] = useState<Record<string, Artwork>>(() => Object.fromEntries(slots.map(slot => [keyOf(slot), slot.card])))
  const [choices, setChoices] = useState<Record<string, Artwork>>({})
  const pending = useRef(false)
  const checking = useRef(false)
  const lifetime = useRef<AbortController | null>(null)
  const reduced = prefersReducedMotion()
  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => { controller.abort(); lifetime.current = null }
  }, [])
  const names = (keys: string[]) => slots.filter(slot => keys.includes(keyOf(slot))).map(slot => slot.card.name).join(', ')

  function pick(slot: ArtworkSlot, artwork: Artwork) {
    const key = keyOf(slot)
    setChoices(previous => {
      const next = { ...previous }
      if (sameArt(saved[key], artwork)) delete next[key]
      else next[key] = artwork
      return next
    })
    setExpanded(null)
    requestAnimationFrame(() => document.getElementById(`${id}-${key}-header`)?.focus())
  }
  async function reconcile(remaining: Record<string, Artwork>) {
    if (checking.current) return
    checking.current = true
    setPhase('reconciling')
    try {
      const decks = await listDecks(lifetime.current?.signal)
      if (!lifetime.current) return
      onReconciled(decks)
      const updated = decks.find(item => item.id === deck.id)
      const current = updated ? slotsOf(updated) : []
      const matching = slots.map(slot => current.find(item => keyOf(item) === keyOf(slot)))
      if (!updated || current.length !== slots.length || matching.some((item, index) => item?.card.oracleId !== slots[index].card.oracleId)) {
        setPhase('conflict')
        setError('Das Deck wurde gelöscht oder seine Commander oder sein Companion wurden geändert. Die Deckliste ist aktualisiert. Schließe die Galerie und öffne bei Bedarf das aktuelle Artwork.')
        return
      }
      const authoritative = Object.fromEntries(current.map(slot => [keyOf(slot), slot.card]))
      // A choice the server already holds counts as saved; only the others remain for "Fertig".
      const left = Object.fromEntries(Object.entries(remaining).filter(([key, artwork]) => !sameArt(authoritative[key], artwork)))
      setSaved(authoritative); setChoices(left)
      if (Object.keys(left).length === 0) { onClose(); return }
      setError(`Der gespeicherte Stand wurde geprüft. Nicht gespeichert: ${names(Object.keys(left))}. Wähle „Fertig“, um es erneut zu versuchen.`)
      setPhase('ready'); pending.current = false
    } catch (cause) {
      if (!lifetime.current) return
      if (cause instanceof ApiError && cause.status === 401) { onUnauthorized(); return }
      setPhase('uncertain')
      setError('Das Speicherergebnis ist unklar. Prüfe zuerst den gespeicherten Stand, bevor du erneut speicherst.')
    } finally { checking.current = false }
  }
  async function finish() {
    if (pending.current) return
    const remaining = { ...choices }
    const changed = slots.filter(slot => remaining[keyOf(slot)])
    if (changed.length === 0) { onClose(); return }
    pending.current = true
    setPhase('saving'); setError(''); setExpanded(null)
    for (const slot of changed) {
      const key = keyOf(slot)
      const artwork = remaining[key]
      try {
        const updated = slot.kind === 'companion'
          ? await updateCompanionArtwork(deck.id, slot.card, artwork, lifetime.current?.signal)
          : await updateCommanderArtwork(deck.id, { ...slot.card, ...saved[key] }, artwork, lifetime.current?.signal)
        if (!lifetime.current) return
        onUpdated(updated)
        delete remaining[key]
        setSaved(previous => ({ ...previous, [key]: artwork }))
        setChoices({ ...remaining })
      } catch (cause) {
        if (!lifetime.current) return
        if (cause instanceof ApiError && cause.status === 401) { onUnauthorized(); return }
        if (cause instanceof ApiError && [400, 403, 404, 409, 503].includes(cause.status)) {
          setError(`${cause.message} Nicht gespeichert: ${names(Object.keys(remaining))}.`)
          setPhase('ready'); pending.current = false
        } else await reconcile(remaining)
        return
      }
    }
    onClose()
  }
  const busy = phase === 'saving' || phase === 'reconciling' || phase === 'uncertain'
  const locked = phase !== 'ready'
  return <Dialog open onClose={() => { if (!busy) onClose() }} aria-labelledby={`${id}-title`} fullWidth maxWidth="md">
    <DialogTitle id={`${id}-title`}>Artworks für {deck.name} ändern</DialogTitle>
    <DialogContent>
      <Typography sx={{ mb: 2 }}>Wähle eine Karte und dann eine Illustration. Deine Auswahl wird erst mit „Fertig“ gespeichert.</Typography>
      {phase === 'saving' && <Typography role="status" sx={{ mb: 2 }}>Artworks werden gespeichert…</Typography>}
      {phase === 'reconciling' && <Typography role="status" sx={{ mb: 2 }}>Gespeicherte Artworks werden geprüft…</Typography>}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {phase === 'uncertain' && <Button sx={{ mb: 2 }} onClick={() => void reconcile({ ...choices })}>Gespeicherten Stand prüfen</Button>}
      <Stack sx={{ gap: 1 }}>
        {slots.map(slot => {
          const key = keyOf(slot)
          const choice = choices[key]
          const shown = choice ?? saved[key]
          return <Accordion key={key} disableGutters disabled={locked} expanded={expanded === key}
            onChange={(_, next) => { setExpanded(next ? key : null); if (next) setOpened(previous => previous.includes(key) ? previous : [...previous, key]) }}
            slotProps={{ heading: { component: 'h3' }, transition: reduced ? { timeout: 0 } : undefined }}
            sx={{ bgcolor: 'transparent', backgroundImage: 'none', boxShadow: 'none', '&::before': { display: 'none' },
              '&.Mui-disabled': { bgcolor: 'transparent' } }}>
            <AccordionSummary id={`${id}-${key}-header`} aria-controls={`${id}-${key}-panel`} expandIcon={<ChevronIcon />}
              sx={{ minHeight: 64, px: 1.5, border: '1px solid', borderColor: 'interaction.border', borderRadius: 1,
                '&.Mui-focusVisible': { bgcolor: 'transparent', outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 },
                '& .MuiAccordionSummary-content': { my: 1, alignItems: 'center', gap: 1.5, minWidth: 0 } }}>
              <Box aria-hidden="true" sx={{ width: 64, height: 48, flexShrink: 0, borderRadius: 0.5, overflow: 'hidden', bgcolor: 'background.raised' }}>
                <CommanderArtwork key={JSON.stringify([shown.scryfallCardId, shown.artworkFaceIndex])} commander={{ ...shown, name: slot.card.name }} compact />
              </Box>
              <Box sx={{ minWidth: 0, overflowWrap: 'break-word' }}>
                <Typography component="span" variant="body2" sx={{ display: 'block', color: 'text.secondary' }}>
                  {slot.kind === 'companion' ? 'Companion' : 'Commander'}{choice ? ' · geändert' : ''}
                </Typography>
                <Typography component="span" sx={{ display: 'block', fontWeight: 700 }}>{slot.card.name}</Typography>
              </Box>
            </AccordionSummary>
            <AccordionDetails id={`${id}-${key}-panel`} role="region" aria-labelledby={`${id}-${key}-header`} sx={{ px: 0, pt: 2 }}>
              {opened.includes(key) && <>
                <FramingAction name={slot.card.name} artwork={shown} disabled={locked} onApply={artwork => pick(slot, artwork)} />
                <ArtworkOptions name={slot.card.name} reference={slot.card.selectionRef} current={shown}
                  disabled={locked} busy={phase === 'saving' || phase === 'reconciling'}
                  onPick={artwork => pick(slot, sameImage(shown, artwork) ? shown : artwork)} onUnauthorized={onUnauthorized} />
              </>}
            </AccordionDetails>
          </Accordion>
        })}
      </Stack>
      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>Illustrationen © Wizards of the Coast · Scryfall</Typography>
    </DialogContent>
    <DialogActions>
      {phase === 'conflict' ? <Button onClick={onClose}>Schließen</Button> : <>
        <Button disabled={busy} onClick={onClose}>Abbrechen</Button>
        <Button variant="contained" disabled={busy} onClick={() => void finish()}>Fertig</Button>
      </>}
    </DialogActions>
  </Dialog>
}

/** Editor gallery: selecting closes the dialog and changes only the local draft; nothing is written. */
export function DraftArtworkGallery({ name, reference, current, onSelect, onClose, onUnauthorized }: {
  name: string; reference: CommanderSelectionRef; current: Artwork | null
  onSelect: (artwork: Artwork) => void; onClose: () => void; onUnauthorized: () => void
}) {
  const id = useId()
  const original = usePreviewArtwork(reference, current)
  const [draft, setDraft] = useState<Artwork | null>(null)
  const shown = draft ?? original
  return <Dialog open onClose={onClose} aria-labelledby={`${id}-title`} fullWidth maxWidth="md">
    <DialogTitle id={`${id}-title`}>Artwork für {name} wählen</DialogTitle>
    <DialogContent>
      <Typography sx={{ mb: 2 }}>Die Auswahl gilt für deinen Entwurf und wird erst mit dem Speichern des Decks übernommen.</Typography>
      <FramingAction name={name} artwork={shown} disabled={false} onApply={setDraft} />
      <ArtworkOptions name={name} reference={reference} current={shown ?? { scryfallCardId: reference.scryfallCardId, artworkFaceIndex: null }}
        disabled={false} busy={false} onPick={artwork => {
          if (draft) {
            if (!sameImage(draft, artwork)) setDraft(artwork)
          } else {
            if (!original || !sameImage(original, artwork)) onSelect(artwork)
            onClose()
          }
        }} onUnauthorized={onUnauthorized} />
      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2 }}>Illustrationen © Wizards of the Coast · Scryfall</Typography>
    </DialogContent>
    <DialogActions>
      {draft ? <>
        <Button onClick={onClose}>Abbrechen</Button>
        <Button variant="contained" onClick={() => { if (!original || !sameArt(original, draft)) onSelect(draft); onClose() }}>Fertig</Button>
      </> : <Button onClick={onClose}>Schließen</Button>}
    </DialogActions>
  </Dialog>
}
