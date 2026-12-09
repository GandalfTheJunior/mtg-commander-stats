import { useId, useRef, type ReactNode, type RefObject } from 'react'
import { Box, ButtonBase, CardActionArea, Typography } from '@mui/material'
import type { Deck, SavedCommander, SavedCompanion } from './api'
import type { MemberDeck } from '../games/api'
import { ParchmentCard } from '../../shared/ui/ParchmentCard'
import { FullCardView } from './FullCardView'
import { ManaBoxLink } from './ManaBoxLink'
import { ManaSymbols } from './ManaSymbols'

// Artwork slots on parchment (#415): a control-strength border, a hover outline and a distinct, darker press.
const narrow = '@media (max-width: 359.98px)'
const wide = '@media (min-width: 360px)'
const artSlot = { border: '1px solid', borderColor: 'interaction.border', '&:hover': { outline: '2px solid', outlineColor: 'secondary.main' },
  '&:active': { outline: '3px solid', outlineColor: 'secondary.dark', filter: 'brightness(0.82)' } }

/** Discreet pencil marking an artwork image as the trigger for its artwork gallery. */
export function PencilBadge({ size = 28 }: { size?: number }) {
  return <Box component="span" aria-hidden="true" sx={{ position: 'absolute', top: 4, right: 4, width: size, height: size, borderRadius: 1,
    display: 'grid', placeItems: 'center', bgcolor: 'background.paper', color: 'text.primary', border: '1px solid', borderColor: 'interaction.border', boxShadow: 1 }}>
    <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" focusable="false">
      <path d="M4 20l4-1 11-11-3-3L5 16l-1 4z" />
    </svg>
  </Box>
}

/** The deck card's single artwork-gallery trigger (#431): a 44px target at the top right of the artwork cluster. */
function PencilButton({ deckName, onClick }: { deckName: string; onClick: (trigger: HTMLButtonElement) => void }) {
  return <ButtonBase aria-label={`Artwork ändern: ${deckName}`} aria-haspopup="dialog" onClick={event => onClick(event.currentTarget)}
    sx={{ position: 'absolute', top: 0, right: 0, width: 44, height: 44, zIndex: 4, borderRadius: 1,
      '&:hover > span': { outline: '2px solid', outlineColor: 'secondary.main' },
      '&:active > span': { outline: '3px solid', outlineColor: 'secondary.dark', filter: 'brightness(0.82)' },
      '&:focus-visible, &.Mui-focusVisible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 } }}>
    <PencilBadge />
  </ButtonBase>
}

/** Artwork slot (#199, #431): opens the shared #222 full-card viewer, never the artwork gallery. */
function ViewerArt({ card, label, preloadTarget, sx }: {
  card: SavedCommander | SavedCompanion; label: string; preloadTarget: RefObject<HTMLDivElement | null>; sx: object
}) {
  return <Box title={card.artist ? `Illustration: ${card.artist}` : undefined}
    sx={{ position: 'absolute', overflow: 'hidden', borderRadius: 1, boxSizing: 'border-box',
      bgcolor: 'background.raised', boxShadow: 2, ...artSlot,
      '&:focus-within': { overflow: 'visible', zIndex: 3 }, ...sx }}>
    <FullCardView key={JSON.stringify([card.artCropUrl, card.illustrationId, card.artworkFaceIndex])} card={card} artwork compact
      preloadTarget={preloadTarget} label={label} />
  </Box>
}

type EditableProps = {
  deck: Deck; readOnly?: false; onOpen: () => void
  onOpenArtwork?: (deck: Deck, trigger: HTMLButtonElement) => void
}
/** Group-scoped member view (#199): artwork opens the shared viewer, the ManaBox icon is the only other target. */
type ReadOnlyProps = { deck: MemberDeck; readOnly: true; onOpen?: never; onOpenArtwork?: never }

/**
 * Compact personal deck card (#201). Commander names are prominent and the deck name quieter. Each artwork (full-card
 * view), the single pencil (artwork gallery, #431), the ManaBox link and the text region (editor) are independent,
 * non-nested targets.
 * Both variants are compact parchment sheets without the rolled edge (#415).
 */
export default function SavedDeckCard(props: EditableProps | ReadOnlyProps) {
  const id = useId()
  const { deck } = props
  const cluster = useRef<HTMLDivElement>(null)
  const paired = deck.commanders.length === 2
  const companion = deck.companion ?? null
  // Reserve stable dimensions so image loads cannot shift the card layout. Without the former "Karte anzeigen"
  // row, the editable card's artwork grows to fill the height of its text column (#431).
  const large = !props.readOnly
  // Below 360px the wider artwork would squeeze the text column, so the editable card keeps narrower widths there.
  const narrowWidth = paired ? 116 : 112
  const width = large ? 128 : paired ? (companion ? 140 : 116) : 112
  const responsive = (property: string, value: (columnWidth: number) => string | number) => large
    ? { [narrow]: { [property]: value(narrowWidth) }, [wide]: { [property]: value(width) } } : { [property]: value(width) }
  const badge = large ? 52 : 48
  // Read-only card: the Companion badge hangs below the Commander art. Editable card (#431): the Commander art fills
  // the whole cluster, as wide as without a Companion, and the badge lies inside it near the bottom edge, centred for
  // Partners and at the right otherwise.
  const overhang = companion && !large ? 12 : 0
  const height = large ? 128 : paired ? 92 : 84
  // The editable cluster stretches with its text column (from its reserved minimum), so slot heights are relative to
  // the cluster; the read-only cluster keeps its fixed size.
  const fill = (inset: number) => large ? `calc(100% - ${inset}px)` : height - inset + overhang
  const commanderSlot = (index: number) => paired
    ? { top: 0, left: index === 0 ? 0 : 'calc(50% + 2px)', width: 'calc(50% - 2px)', height: fill(overhang) }
    : companion && !large ? { top: 0, left: 0, width: 96, height: 72 } : { top: 0, left: 0, width: '100%', height: fill(0) }
  // A subtle dark rim keeps the Companion legible on top of other artwork.
  const companionSlot = { width: badge, height: badge, zIndex: 2, boxShadow: 3, border: '2px solid', borderColor: 'common.black',
    ...(!large ? { bottom: 0, right: 0 } : paired ? { bottom: 6, left: `calc(50% - ${badge / 2}px)` } : { bottom: 6, right: 6 }) }
  const artworks = (pencil?: ReactNode) => <Box ref={cluster} role="group" aria-label="Gespeicherte Kartenillustrationen"
    sx={{ position: 'relative', ...responsive('width', columnWidth => columnWidth), ...(large ? { alignSelf: 'stretch', minHeight: height } : { height: height + overhang }) }}>
    {deck.commanders.map((commander, index) => <ViewerArt key={commander.position} card={commander} preloadTarget={cluster}
      label={`Karte anzeigen: ${commander.name}`} sx={commanderSlot(index)} />)}
    {companion && <ViewerArt card={companion} preloadTarget={cluster} label={`Companion anzeigen: ${companion.name}`} sx={companionSlot} />}
    {pencil}
  </Box>
  if (props.readOnly) return <ParchmentCard component="li">
    <Box sx={{ display: 'grid', ...responsive('gridTemplateColumns', columnWidth => `${columnWidth}px minmax(0, 1fr)`), gap: 1.5, p: 1.5, alignItems: 'start' }}>
      {artworks()}
      <Box sx={{ minWidth: 0, overflowWrap: 'break-word' }}>
        <Typography component="h3" variant="h6" sx={{ fontSize: '1.0625rem', lineHeight: 1.3 }}>
          {deck.commanders.map(commander => <Box key={commander.position} component="span" sx={{ display: 'block' }}>{commander.name}</Box>)}
        </Typography>
        <Box sx={{ mt: 0.5, display: 'grid', gap: 0.75, color: 'text.secondary' }}>
          {/* #449: when the name does not fit beside the link, the link moves to the next line instead of squeezing the name between letters. */}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, minHeight: 32 }}>
            <Typography variant="body2" component="span" sx={{ minWidth: 0 }}>{deck.name}</Typography>
            <Box component="span" sx={{ flexShrink: 0, '& a': { width: 44, height: 44 } }}>
              <ManaBoxLink compact url={deck.manaBoxUrl} deckName={deck.name} />
            </Box>
          </Box>
          {companion && <Typography variant="body2">Companion: {companion.name}</Typography>}
          <ManaSymbols colors={deck.colorIdentity} size={22} />
        </Box>
      </Box>
    </Box>
  </ParchmentCard>
  const { onOpen, onOpenArtwork, deck: editable } = props
  return <ParchmentCard component="li">
    <Box sx={{ display: 'grid', ...responsive('gridTemplateColumns', columnWidth => `${columnWidth}px minmax(0, 1fr)`), gap: 1.5, p: 1.5, alignItems: 'start' }}>
      {artworks(<PencilButton deckName={deck.name} onClick={trigger => onOpenArtwork?.(editable, trigger)} />)}
      <Box sx={{ position: 'relative', isolation: 'isolate', pointerEvents: 'none', minWidth: 0, pr: 3, overflowWrap: 'break-word' }}>
        <CardActionArea disableRipple onClick={onOpen} aria-label={`${deck.name} bearbeiten`} aria-describedby={`${id}-description`}
          sx={{ position: 'static', pointerEvents: 'auto', display: 'block', textAlign: 'left', color: 'text.primary', borderRadius: 1,
            // Keep the stretched hit area and its feedback behind all information in this isolated region. The feedback
            // is a translucent ink wash on parchment (#415), so the grain stays visible.
            '&::after': { content: '""', position: 'absolute', inset: -4, borderRadius: 1, zIndex: -1,
              transition: 'background-color 150ms ease-out', '@media (prefers-reduced-motion: reduce)': { transition: 'none' } },
            '&:hover::after': { bgcolor: 'parchment.wash' }, '&:active::after': { bgcolor: 'parchment.washPressed', transition: 'none' },
            '& .MuiCardActionArea-focusHighlight': { display: 'none' },
            '&.Mui-focusVisible::after, &:focus-visible::after': { outline: '3px solid', outlineColor: 'interaction.focus' } }}>
          {deck.commanders.map(commander => <Typography key={commander.position} component="span" variant="h6"
            sx={{ display: 'block', fontSize: '1.0625rem', lineHeight: 1.3 }}>{commander.name}</Typography>)}
        </CardActionArea>
        <Box id={`${id}-description`} sx={{ mt: 0.5, display: 'grid', gap: 0.75, color: 'text.secondary' }}>
          {companion && <Typography variant="body2">Companion: {companion.name}</Typography>}
          {/* #449: when the name does not fit beside the link, the link moves to the next line instead of squeezing the name between letters. */}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, minHeight: 32 }}>
            <Typography variant="body2" component="span" sx={{ minWidth: 0 }}>{deck.name}</Typography>
            {/* Positioned above the stretched editor target; the link is its sibling, never nested. */}
            <Box component="span" sx={{ position: 'relative', zIndex: 1, pointerEvents: 'auto', flexShrink: 0, '& a': { width: 48, height: 48 } }}>
              <ManaBoxLink compact url={deck.manaBoxUrl} deckName={deck.name} />
            </Box>
          </Box>
          <ManaSymbols colors={deck.colorIdentity} size={22} />
          <Typography variant="body2" component="span">Deck bearbeiten</Typography>
        </Box>
        <Box aria-hidden="true" sx={{ position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)', fontSize: 28, lineHeight: 1 }}>›</Box>
      </Box>
    </Box>
  </ParchmentCard>
}
