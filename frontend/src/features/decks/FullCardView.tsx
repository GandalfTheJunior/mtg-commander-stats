import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, ButtonBase, DialogContent, DialogTitle, Divider, IconButton, Stack, Typography } from '@mui/material'
import type { CardFace, CommanderSelectionRef, RelatedToken } from './api'
import { safeArtworkUrl } from '../../shared/ui/artworkUrl'
import { CommanderArtwork } from '../../shared/ui/CommanderArtwork'
import { CompanionRing } from '../../shared/ui/CommanderSignet'
import { ParchmentDialog } from '../../shared/ui/ParchmentDialog'
import { CloseIcon } from '../groups/MembersDirectory'

export type SavedCard = {
  name: string
  selectionRef: CommanderSelectionRef
  artworkFaceIndex: number | null
  artCropUrl: string | null
  cardFaces?: CardFace[] | null
  /** Saved Commander-printing token snapshot (#234). Companion snapshots never carry it. */
  relatedTokens?: RelatedToken[] | null
}

/** A deck's cards for the #525 card switcher: Commanders in saved order, then the Companion. */
export type DeckCards = {
  commanders: (SavedCard & { position: number })[]
  companion?: SavedCard | null
}

type Entry = { card: SavedCard; role: string }

function deckEntries(deck: DeckCards): Entry[] {
  const commanders = [...deck.commanders].sort((a, b) => a.position - b.position)
  return [
    ...commanders.map((card, index) => ({ card, role: commanders.length > 1 ? `Commander ${index + 1} von ${commanders.length}` : 'Commander' })),
    ...(deck.companion ? [{ card: deck.companion, role: 'Companion' }] : []),
  ]
}

/** Accessible name of a deck's single frame target (#525), e.g. "Karten anzeigen: A, B, Companion C". */
function deckCardsLabel(deck: DeckCards) {
  const entries = deckEntries(deck)
  const names = entries.map(({ card, role }) => role === 'Companion' ? `Companion ${card.name}` : card.name)
  return `${entries.length > 1 ? 'Karten' : 'Karte'} anzeigen: ${names.join(', ')}`
}

/** Preload only visible artwork. Retiring the view releases unfinished image requests. */
function useVisibleCardImages(cards: SavedCard[], target: RefObject<Element | null>, preload: 'visible' | 'immediate') {
  const urls = JSON.stringify([...new Set(cards.flatMap(card => card.cardFaces ?? []).map(face => safeArtworkUrl(face.imageUrl)).filter(Boolean))])
  useEffect(() => {
    const element = target.current
    const images: HTMLImageElement[] = []
    let started = false
    let active = true
    const start = () => {
      if (started || !active) return
      started = true
      for (const url of JSON.parse(urls) as string[]) {
        const image = new Image()
        image.decoding = 'async'
        image.src = url
        images.push(image)
      }
    }
    let observer: IntersectionObserver | undefined
    if (preload === 'immediate') start()
    else if (element && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return
        observer?.disconnect()
        start()
      }, { rootMargin: '0px', threshold: 0 })
      observer.observe(element)
    }
    return () => {
      active = false
      observer?.disconnect()
      for (const image of images) if (!image.complete) image.removeAttribute('src')
    }
  }, [urls, target, preload])
}

/** Hover, press and focus of an artwork trigger on parchment (#415, #431). */
const artworkTriggerSx = {
  '&:hover': { outline: '2px solid', outlineColor: 'secondary.main' },
  '&:active': { outline: '3px solid', outlineColor: 'secondary.dark', filter: 'brightness(0.82)' },
  '&.Mui-focusVisible, &:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 },
} as const

export function FullCardView({ card, deck, artwork = false, compact = false, preloadTarget, preload = 'visible', label, children }: {
  /** Accessible trigger name; defaults to "Karte anzeigen: <name>" or the deck's card list. */
  label?: string
  artwork?: boolean
  compact?: boolean
  preloadTarget?: RefObject<Element | null>
  preload?: 'visible' | 'immediate'
  /** Trigger content, e.g. the Commander signet (#525); the whole content is one target. */
  children?: ReactNode
  /** A single card, or a deck whose cards the view switches between (#525). */
  card?: SavedCard
  deck?: DeckCards
}) {
  const entries = deck ? deckEntries(deck) : [{ card: card!, role: '' }]
  const cards = entries.map(entry => entry.card)
  const [open, setOpen] = useState(false)
  // #501: the sheet stays mounted while it rolls up and leaves in `onExited`. Each opening gets fresh content, so a
  // reopened card starts at its preferred face with the tokens collapsed.
  const [opening, setOpening] = useState<number | null>(null)
  const show = () => { setOpen(true); setOpening(count => (count ?? 0) + 1) }
  const target = useRef<HTMLDivElement>(null)
  const name = label ?? (deck ? deckCardsLabel(deck) : `Karte anzeigen: ${card!.name}`)
  useVisibleCardImages(cards, preloadTarget ?? target, preload)
  return <Box ref={target} sx={{ minWidth: 0, ...(artwork ? { width: '100%', height: '100%' } : {}) }}>
    {children ? <ButtonBase aria-label={name} aria-haspopup="dialog" onClick={show}
      sx={{ display: 'block', minWidth: 44, minHeight: 44, borderRadius: '4px', ...artworkTriggerSx }}>
      {children}
    </ButtonBase> : artwork ? <ButtonBase aria-label={name} aria-haspopup="dialog" onClick={show}
      sx={{ width: '100%', height: '100%', '&.Mui-focusVisible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -3 } }}>
      <CommanderArtwork commander={cards[0]} compact={compact} />
    </ButtonBase> : <Button aria-label={name} aria-haspopup="dialog" onClick={show}>
      Karte anzeigen: {cards[0].name}
    </Button>}
    {/* #501: a parchment sheet whatever surface the trigger sits on; `ParchmentDialog` provides its own theme. */}
    {opening !== null && <CardDialog key={JSON.stringify([opening, cards])} entries={entries} open={open} onClose={() => setOpen(false)}
      onExited={() => setOpening(null)} />}
  </Box>
}

/** Scryfall `normal` images are 488×680; the card is sized by this ratio so it always fits uncropped. */
const CARD_RATIO = 488 / 680
/** Half of the approved ~350 ms card turn; the face changes at the half-turn (#239 §4). */
const HALF_TURN_MS = 175
const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
/** #525: a swipe switches cards only after this horizontal distance, and only when it is clearly horizontal. */
const SWIPE_MIN_PX = 48
const SWIPE_DOMINANCE = 2
/** #533: the card image strip follows a drag once it moved this far, more horizontally than vertically. */
const DRAG_SLOP_PX = 6
/** #533: slide and spring-back of the card image strip, the gap between its cards and the pull towards a missing card. */
const SLIDE_MS = 250
const SLIDE_GAP_PX = 16
const EDGE_DAMPING = 0.25

function cardFaces(card: SavedCard): CardFace[] {
  return card.cardFaces?.length ? card.cardFaces : [{ faceIndex: null, name: card.name, typeLine: null, oracleText: null, imageUrl: null }]
}

/** Each card starts at its preferred face: an exceptional gameplay face, otherwise the saved artwork face. */
function preferredFace(card: SavedCard) {
  const preferred = card.selectionRef.gameplayFaceIndex ?? card.artworkFaceIndex
  return Math.max(0, cardFaces(card).findIndex(face => face.faceIndex === preferred))
}

function FlipIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
    strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M20 12a8 8 0 0 0-14.2-5" /><path d="M5 3v4h4" /><path d="M4 12a8 8 0 0 0 14.2 5" /><path d="M19 21v-4h-4" />
  </svg>
}

/**
 * #501: on a parchment sheet that unrolls from bottom to top and rolls up again on every close path.
 * #525: with more than one card, a row of tabs below the title switches between the deck's cards; everything else
 * belongs to the selected card and starts afresh on every switch, without replaying the unroll.
 * Approved #239 layout: header (title + top-right X, no footer close), optional right-aligned flip row, the complete
 * card image sized to the visible body height, then real name/type/rules text. Wide screens put the text to the right.
 * The #235 token accordion follows the rules text in the same text column; it belongs to the saved printing, not the face.
 */
function CardDialog({ entries, open, onClose, onExited }: { entries: Entry[]; open: boolean; onClose: () => void; onExited: () => void }) {
  const id = useId()
  const close = useRef<HTMLButtonElement>(null)
  const turner = useRef<HTMLDivElement>(null)
  const animation = useRef<Animation | null>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const swipe = useRef<{ x: number; y: number; pointer: number; dragging: boolean; shown: number } | null>(null)
  const strip = useRef<HTMLDivElement>(null)
  const slide = useRef<Animation | null>(null)
  const body = useRef<HTMLDivElement>(null)
  // Every opening starts at the first card.
  const [current, setCurrent] = useState(0)
  const card = entries[current].card
  const faces = cardFaces(card)
  const [selected, setSelected] = useState(() => preferredFace(card))
  // #533: during a slide the card that is leaving sits on one side of the strip; otherwise both sides hold the neighbours.
  const [outgoing, setOutgoing] = useState<{ face: CardFace; side: -1 | 1 } | null>(null)
  const face = faces[selected]
  const switchable = entries.length > 1
  // Front/back only for two separately displayable physical sides. Adventure/split faces share one image and keep
  // name-based selection of their rules faces instead of a misleading physical card turn.
  const images = faces.map(option => safeArtworkUrl(option.imageUrl))
  const flippable = faces.length === 2 && !!images[0] && !!images[1] && images[0] !== images[1]
  const selectable = faces.length > 1 && !flippable
  // A switched card starts at the top, as a fresh opening does: the scroll body stays mounted across switches.
  useLayoutEffect(() => { if (body.current) body.current.scrollTop = 0 }, [current])

  // #533: the strip's resting position is its own style (no transform); an animation only moves it from an offset back
  // to rest, so a missing finish event (#436) can never leave the card displaced: it only delays clearing `outgoing`,
  // whose card then waits hidden outside the clipped column.
  const stopSlide = () => {
    slide.current?.cancel(); slide.current = null
    if (strip.current) strip.current.style.transform = ''
  }
  const settle = (from: number) => {
    const element = strip.current
    stopSlide()
    if (!element || !from || typeof element.animate !== 'function' || prefersReducedMotion()) return
    const running = element.animate([{ transform: `translateX(${from}px)` }, { transform: 'translateX(0)' }], { duration: SLIDE_MS, easing: 'ease-out' })
    slide.current = running
    running.onfinish = () => {
      if (slide.current !== running) return
      slide.current = null
      setOutgoing(null)
    }
  }
  // Closing (or leaving) cancels a running turn or slide, so the sheet rolls up with the card at rest.
  useEffect(() => {
    if (open) return
    animation.current?.cancel(); animation.current = null
    slide.current?.cancel(); slide.current = null
    if (strip.current) strip.current.style.transform = ''
  }, [open])
  useEffect(() => () => { animation.current?.cancel(); animation.current = null; slide.current?.cancel(); slide.current = null }, [])
  // A switch resets the face (and, through its key, the token accordion) as a fresh opening does. Title, tabs and text
  // switch at once; only the image slides in from the side of the card order (#533), continuing from where a drag
  // left it (`shown`). A switch that cannot happen lets a dragged strip spring back.
  const show = (next: number, shown = 0) => {
    if (!open || next === current || next < 0 || next >= entries.length) { settle(shown); return }
    animation.current?.cancel(); animation.current = null
    const direction = next > current ? 1 : -1
    const animated = !!strip.current && typeof strip.current.animate === 'function' && !prefersReducedMotion()
    stopSlide()
    flushSync(() => {
      setCurrent(next)
      setSelected(preferredFace(entries[next].card))
      setOutgoing(animated ? { face, side: direction > 0 ? -1 : 1 } : null)
    })
    if (animated) settle(shown + direction * (strip.current!.offsetWidth + SLIDE_GAP_PX))
  }
  const onTabKey = (event: KeyboardEvent) => {
    const last = entries.length - 1
    const next = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: last }[event.key]
    if (next === undefined) return
    event.preventDefault()
    const target = Math.min(last, Math.max(0, next))
    show(target)
    tabs.current[target]?.focus()
  }
  // Phone: a clearly horizontal touch swipe on the card image moves to the next/previous card, without wrapping.
  // `touch-action: pan-y` leaves vertical scrolling to the browser, which cancels the pointer instead.
  // #533: once the gesture is horizontal the strip follows the finger with the neighbouring card attached; towards a
  // missing card it only gives way damped. Reduced motion keeps the plain swipe without tracking.
  const swipeStart = (event: PointerEvent) => {
    swipe.current = null
    if (!switchable || event.pointerType === 'mouse') return
    if (slide.current) { stopSlide(); setOutgoing(null) }
    swipe.current = { x: event.clientX, y: event.clientY, pointer: event.pointerId, dragging: false, shown: 0 }
  }
  const swipeMove = (event: PointerEvent) => {
    const start = swipe.current, element = strip.current
    if (!start || start.pointer !== event.pointerId || !element || prefersReducedMotion()) return
    const dx = event.clientX - start.x, dy = event.clientY - start.y
    if (!start.dragging && (Math.abs(dx) < DRAG_SLOP_PX || Math.abs(dx) <= Math.abs(dy))) return
    start.dragging = true
    const width = element.offsetWidth
    const pulled = entries[current + (dx < 0 ? 1 : -1)] ? dx : dx * EDGE_DAMPING
    start.shown = width ? Math.max(-width, Math.min(width, pulled)) : pulled
    element.style.transform = `translateX(${start.shown}px)`
  }
  const swipeEnd = (event: PointerEvent) => {
    const start = swipe.current
    swipe.current = null
    if (!start || start.pointer !== event.pointerId) return
    const dx = event.clientX - start.x, dy = event.clientY - start.y
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < SWIPE_DOMINANCE * Math.abs(dy)) { settle(start.shown); return }
    show(current + (dx < 0 ? 1 : -1), start.shown)
  }
  const swipeCancel = (event: PointerEvent) => {
    const start = swipe.current
    if (!start || start.pointer !== event.pointerId) return
    swipe.current = null
    settle(start.shown)
  }
  // The strip's sides: the leaving card during a slide, otherwise the neighbours at their preferred faces.
  const sideFace = (side: -1 | 1) => {
    if (outgoing) return outgoing.side === side ? outgoing.face : null
    const neighbour = entries[current + side]?.card
    return neighbour ? cardFaces(neighbour)[preferredFace(neighbour)] : null
  }

  const flip = () => {
    if (animation.current || !open) return // A turn is already running; ignore repeated activation.
    const next = 1 - selected
    const element = turner.current
    if (!element || typeof element.animate !== 'function' || prefersReducedMotion()) { setSelected(next); return }
    const timing = { duration: HALF_TURN_MS }
    const out = element.animate([{ transform: 'perspective(1600px) rotateY(0deg)' }, { transform: 'perspective(1600px) rotateY(90deg)' }],
      { ...timing, easing: 'ease-in', fill: 'forwards' })
    animation.current = out
    out.onfinish = () => {
      // Swap image and text together while the card is edge-on, then turn the new face in (never mirrored).
      flushSync(() => setSelected(next))
      out.cancel()
      const back = element.animate([{ transform: 'perspective(1600px) rotateY(-90deg)' }, { transform: 'perspective(1600px) rotateY(0deg)' }],
        { ...timing, easing: 'ease-out' })
      animation.current = back
      back.onfinish = () => { animation.current = null }
    }
  }

  // The scroll body is a size container, so 100cqh is its visible height below the (possibly wrapped) header.
  // Reserve the flip row so the whole card fits without initial scrolling; 9rem keeps tiny landscape views legible.
  const reserved = flippable || selectable ? 72 : 16
  const cardWidth = `max(9rem, calc((100cqh - ${reserved}px) * ${CARD_RATIO}))`
  return <ParchmentDialog open={open} onClose={onClose} onExited={onExited} onEntered={() => close.current?.focus()}
    fullWidth maxWidth="md" scroll="paper" aria-labelledby={`${id}-title`}
    paperSx={{ m: { xs: 1, sm: 2 }, width: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 32px)' },
      height: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 32px)' }, maxHeight: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 32px)' } }}>
    <DialogTitle id={`${id}-title`} sx={{ pr: 8, pl: { xs: 2, sm: 3 }, overflowWrap: 'break-word', borderBottom: '1px solid', borderColor: 'divider' }}>
      {card.name}
    </DialogTitle>
    <IconButton ref={close} aria-label="Schließen" onClick={onClose} sx={{ position: 'absolute', top: 8, right: 8, width: 48, height: 48 }}>
      <CloseIcon />
    </IconButton>
    {switchable && <Box role="tablist" aria-label="Karten des Decks" onKeyDown={onTabKey}
      sx={{ display: 'grid', gridTemplateColumns: `repeat(${entries.length}, minmax(0, 1fr))`, gap: 1, px: { xs: 2, sm: 3 }, py: 1.5,
        borderBottom: '1px solid', borderColor: 'divider' }}>
      {entries.map((entry, index) => <CardTab key={index} entry={entry} active={index === current} id={`${id}-tab-${index}`}
        panel={`${id}-panel`} ref={element => { tabs.current[index] = element }} onClick={() => show(index)} />)}
    </Box>}
    {/* The panel is focusable, so keyboard users can scroll a card without focusable content (e.g. no tokens). */}
    <DialogContent ref={body} {...(switchable && { role: 'tabpanel', id: `${id}-panel`, 'aria-labelledby': `${id}-tab-${current}`, tabIndex: 0 })}
      sx={{ containerType: 'size', px: { xs: 2, sm: 3 }, pt: '16px !important',
        '&:focus-visible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -3 } }}>
      <Box sx={{ display: 'grid', gap: { xs: 2, sm: 3 }, alignItems: 'start',
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: `min(55%, ${cardWidth}) minmax(0, 1fr)` } }}>
        <Box sx={{ width: { xs: `min(100%, ${cardWidth})`, sm: '100%' }, mx: { xs: 'auto', sm: 0 }, minWidth: 0 }}>
          {flippable && <Stack direction="row" sx={{ justifyContent: 'flex-end', alignItems: 'center', gap: 1, mb: 1 }}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>{selected === 0 ? 'Vorderseite' : 'Rückseite'}</Typography>
            <IconButton aria-label={selected === 0 ? 'Rückseite anzeigen' : 'Vorderseite anzeigen'} onClick={flip}
              sx={{ width: 48, height: 48, border: '1px solid', borderColor: 'interaction.border' }}>
              <FlipIcon />
            </IconButton>
          </Stack>}
          {selectable && <Stack direction="row" role="group" aria-label="Kartenseite" sx={{ gap: 1, flexWrap: 'wrap', justifyContent: 'flex-end', mb: 1 }}>
            {faces.map((option, index) => <Button key={index} aria-pressed={selected === index} onClick={() => setSelected(index)}>
              {index + 1}: {option.name}
            </Button>)}
          </Stack>}
          {switchable ? <Box data-card-swipe="" onPointerDown={swipeStart} onPointerMove={swipeMove} onPointerUp={swipeEnd}
            onPointerCancel={swipeCancel} sx={{ overflow: 'hidden', touchAction: 'pan-y' }}>
            <Box ref={strip} sx={{ position: 'relative' }}>
              {([-1, 1] as const).map(side => {
                const neighbour = sideFace(side)
                return neighbour && <Box key={`${side}-${neighbour.imageUrl}`} aria-hidden="true" data-card-side={side}
                  sx={{ position: 'absolute', top: 0, left: 0, width: '100%', transform: `translateX(calc(${side * 100}% + ${side * SLIDE_GAP_PX}px))` }}>
                  <CardImage face={neighbour} />
                </Box>
              })}
              <Box ref={turner} sx={{ backfaceVisibility: 'hidden' }}>
                <CardImage key={face.imageUrl} face={face} />
              </Box>
            </Box>
          </Box> : <Box ref={turner} sx={{ backfaceVisibility: 'hidden' }}>
            <CardImage key={face.imageUrl} face={face} />
          </Box>}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          {/* Only the face text is live; the token section stays outside so expanding it is not re-announced. */}
          <Box sx={{ overflowWrap: 'break-word' }} aria-live="polite">
            <Typography component="h3" variant="h6">{face.name}</Typography>
            <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>{face.typeLine || 'Typzeile nicht gespeichert.'}</Typography>
            <Divider sx={{ my: 2 }} />
            <Typography sx={{ whiteSpace: 'pre-wrap', userSelect: 'text' }}>{face.oracleText === '' ? 'Diese Kartenseite hat keinen Regeltext.'
              : face.oracleText ?? 'Regeltext nicht gespeichert.'}</Typography>
          </Box>
          {!!card.relatedTokens?.length && <TokenAccordion key={current} tokens={card.relatedTokens} maxWidth={cardWidth} />}
        </Box>
      </Box>
    </DialogContent>
  </ParchmentDialog>
}

/**
 * #525: one equal-width tab per card with its artwork and name (at most two lines; the full name and role stay in the
 * accessible name). The active tab differs by a stronger frame, a tinted ground and an underline, never by colour alone.
 */
function CardTab({ entry, active, id, panel, ref, onClick }: {
  entry: Entry; active: boolean; id: string; panel: string; ref: (element: HTMLButtonElement | null) => void; onClick: () => void
}) {
  return <ButtonBase ref={ref} role="tab" id={id} aria-selected={active} aria-controls={panel} tabIndex={active ? 0 : -1}
    aria-label={`${entry.card.name}, ${entry.role}`} onClick={onClick}
    sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5, minWidth: 0, minHeight: 44, p: active ? '5px' : '6px',
      pb: '10px', borderRadius: 1, border: active ? '2px solid' : '1px solid', borderColor: active ? 'text.primary' : 'interaction.border',
      bgcolor: active ? 'parchment.washPressed' : 'transparent', color: 'text.primary', ...artworkTriggerSx,
      '@media (forced-colors: active)': active ? { borderColor: 'Highlight' } : {} }}>
    <Box aria-hidden="true" sx={{ width: 48, height: 35, flexShrink: 0, borderRadius: '3px', overflow: 'hidden',
      outline: '1px solid', outlineColor: 'text.secondary', outlineOffset: '-1px', '& img': { objectFit: 'contain' } }}>
      <CommanderArtwork commander={entry.card} compact />
    </Box>
    <Typography component="span" variant="body2" aria-hidden="true" sx={{ fontWeight: active ? 700 : 400, lineHeight: 1.25, textAlign: 'center',
      overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
      {entry.role === 'Companion' && <><CompanionRing />{' '}</>}{entry.card.name}
    </Typography>
    {/* The underline is a border, so it survives forced colours; only the active tab has one. */}
    {active && <Box aria-hidden="true" data-tab-underline="" sx={{ position: 'absolute', left: '20%', right: '20%', bottom: 3,
      borderBottom: '3px solid', borderColor: 'text.primary', '@media (forced-colors: active)': { borderColor: 'Highlight' } }} />}
  </ButtonBase>
}

/** #501: image notices in ink on the sheet, framed like its other controls, instead of MUI's light-blue info tint. */
const inkNoticeSx = { bgcolor: 'transparent', color: 'text.primary', border: '1px solid', borderColor: 'interaction.border',
  '& .MuiAlert-icon': { color: 'text.secondary' } } as const

function CardImage({ face }: { face: CardFace }) {
  const [failed, setFailed] = useState(false)
  const src = safeArtworkUrl(face.imageUrl)
  return src && !failed
    ? <Box component="img" src={src} alt={`Vollständige Karte: ${face.name}`} onError={() => setFailed(true)}
      sx={{ display: 'block', width: '100%', height: 'auto', aspectRatio: '488 / 680', objectFit: 'contain' }} />
    : <Alert severity="info" sx={inkNoticeSx}>{failed ? 'Kartenbild konnte nicht geladen werden.' : 'Kein Kartenbild gespeichert.'}</Alert>
}

function ChevronIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"
    strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6" /></svg>
}

/**
 * #235: saved Scryfall-linked tokens of the Commander printing, collapsed by default. Token images mount (and so
 * load) only on first expansion, then stay mounted while collapsed so re-expanding reuses them. Count and order are
 * the saved snapshot's distinct printings; each token shows only its primary image, never a flip.
 */
function TokenAccordion({ tokens, maxWidth }: { tokens: RelatedToken[]; maxWidth: string }) {
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const [opened, setOpened] = useState(false)
  const reduced = prefersReducedMotion()
  return <Accordion disableGutters expanded={expanded} onChange={(_, next) => { setExpanded(next); if (next) setOpened(true) }}
    slotProps={{ heading: { component: 'h4' }, transition: reduced ? { timeout: 0 } : undefined }}
    sx={{ mt: 3, bgcolor: 'transparent', backgroundImage: 'none', boxShadow: 'none', '&::before': { display: 'none' } }}>
    <AccordionSummary id={`${id}-header`} aria-controls={`${id}-tokens`} expandIcon={<ChevronIcon />}
      sx={{ minHeight: 48, px: 2, border: '1px solid', borderColor: 'interaction.border', borderRadius: 1,
        '&.Mui-focusVisible': { bgcolor: 'transparent', outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 },
        '& .MuiAccordionSummary-content': { my: 1.5 } }}>
      <Typography component="span" sx={{ fontWeight: 700 }}>Zugehörige Tokens ({tokens.length})</Typography>
    </AccordionSummary>
    <AccordionDetails sx={{ px: 0, pt: 2, pb: 0 }}>
      {opened && <Stack component="ul" sx={{ listStyle: 'none', m: 0, p: 0, gap: 2 }}>
        {tokens.map((token, index) => <Box component="li" key={token.scryfallCardId}
          sx={{ width: { xs: '100%', sm: `min(100%, ${maxWidth})` }, mx: 'auto' }}>
          <TokenImage token={token} label={`Zugehöriger Token ${index + 1} von ${tokens.length}: ${token.name}${token.typeLine ? ` (${token.typeLine})` : ''}`} />
        </Box>)}
      </Stack>}
    </AccordionDetails>
  </Accordion>
}

function TokenImage({ token, label }: { token: RelatedToken; label: string }) {
  const [failed, setFailed] = useState(false)
  const image = useRef<HTMLImageElement>(null)
  const src = safeArtworkUrl(token.imageUrl)
  const message = failed ? 'Tokenbild konnte nicht geladen werden.' : 'Kein Tokenbild verfügbar.'
  // Leaving the dialog cancels unfinished downloads (#235 §5). Collapsing keeps the element, so this runs only on
  // unmount; the layout cleanup runs while the element is still attached, which Chromium needs to abort the transfer.
  // A re-run setup (StrictMode's simulated remount) restores the source that an earlier cleanup removed.
  useLayoutEffect(() => {
    const element = image.current
    if (element && src && !element.hasAttribute('src')) element.setAttribute('src', src)
    return () => { if (element && !element.complete) element.removeAttribute('src') }
  }, [src])
  return src && !failed
    ? <Box component="img" ref={image} src={src} alt={label} onError={() => setFailed(true)}
      sx={{ display: 'block', width: '100%', height: 'auto', aspectRatio: '488 / 680', objectFit: 'contain' }} />
    // An image-shaped stand-in (not a live alert) keeps the entry, its name and position in the list.
    : <Alert severity="info" role="img" aria-label={`${label}. ${message}`} sx={inkNoticeSx}>
      <Typography component="span" sx={{ display: 'block', fontWeight: 700, overflowWrap: 'break-word' }}>{token.name}</Typography>
      {message}
    </Alert>
}
