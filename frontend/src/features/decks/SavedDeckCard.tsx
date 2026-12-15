import { useId, useRef, type ReactNode } from 'react'
import { Box, ButtonBase, CardActionArea, Typography } from '@mui/material'
import type { Deck } from './api'
import type { MemberDeck } from '../games/api'
import { ParchmentCard } from '../../shared/ui/ParchmentCard'
import { CommanderSignet, CompanionLine } from '../../shared/ui/CommanderSignet'
import { FullCardView } from './FullCardView'
import { ManaBoxLink } from './ManaBoxLink'
import { ManaSymbols } from './ManaSymbols'

/** Discreet pencil marking an artwork image as the trigger for its artwork gallery. */
export function PencilBadge({ size = 28 }: { size?: number }) {
  return <Box component="span" aria-hidden="true" sx={{ position: 'absolute', top: 4, right: 4, width: size, height: size, borderRadius: 1,
    display: 'grid', placeItems: 'center', bgcolor: 'background.paper', color: 'text.primary', border: '1px solid', borderColor: 'interaction.border', boxShadow: 1 }}>
    <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" focusable="false">
      <path d="M4 20l4-1 11-11-3-3L5 16l-1 4z" />
    </svg>
  </Box>
}

/** Half the 44px pencil target, which is centred on the signet's top-right corner (#525). */
const PENCIL_REACH = 22

/**
 * The deck card's single artwork-gallery trigger (#431, #525): a small round pencil sitting half outside the signet's
 * top-right corner, with a 44px target. It is a sibling of the signet target, never nested in it.
 */
function PencilButton({ deckName, onClick }: { deckName: string; onClick: (trigger: HTMLButtonElement) => void }) {
  return <ButtonBase aria-label={`Artwork ändern: ${deckName}`} aria-haspopup="dialog" onClick={event => onClick(event.currentTarget)}
    sx={{ position: 'absolute', top: -PENCIL_REACH, right: -PENCIL_REACH, width: 44, height: 44, zIndex: 1, borderRadius: '50%',
      '&:hover > span': { outline: '2px solid', outlineColor: 'secondary.main' },
      '&:active > span': { outline: '3px solid', outlineColor: 'secondary.dark', filter: 'brightness(0.82)' },
      '&:focus-visible, &.Mui-focusVisible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: -3 } }}>
    <Box component="span" aria-hidden="true" sx={{ width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center',
      bgcolor: 'background.paper', color: 'text.primary', border: '1px solid', borderColor: 'interaction.border', boxShadow: 1 }}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" focusable="false">
        <path d="M4 20l4-1 11-11-3-3L5 16l-1 4z" />
      </svg>
    </Box>
  </ButtonBase>
}

/** The L signet as the single target of the full card view (#525); the optional pencil sits beside it, outside the frame. */
function DeckSignet({ deck, pencil }: { deck: Deck | MemberDeck; pencil?: ReactNode }) {
  const signet = useRef<HTMLDivElement>(null)
  // Each saved artwork choice gets a fresh viewer, as before (#431).
  const artworks = [...deck.commanders, ...(deck.companion ? [deck.companion] : [])]
  return <Box ref={signet} sx={{ position: 'relative', width: 112, ...(pencil && { mt: `${PENCIL_REACH - 12}px`, mr: `${PENCIL_REACH - 12}px` }) }}>
    <FullCardView key={JSON.stringify(artworks.map(card => [card.artCropUrl, card.illustrationId, card.artworkFaceIndex]))}
      deck={deck} preloadTarget={signet}>
      <CommanderSignet deck={deck} size="L" />
    </FullCardView>
    {pencil}
  </Box>
}

type EditableProps = {
  deck: Deck; readOnly?: false; onOpen: () => void
  onOpenArtwork?: (deck: Deck, trigger: HTMLButtonElement) => void
}
/** Group-scoped member view (#199): the signet opens the shared viewer, the ManaBox icon is the only other target. */
type ReadOnlyProps = { deck: MemberDeck; readOnly: true; onOpen?: never; onOpenArtwork?: never }

/**
 * Compact personal deck card (#201). Commander names are prominent and the deck name quieter. The signet (full card
 * view, #525), the single pencil (artwork gallery, #431), the ManaBox link and the text region (editor) are independent,
 * non-nested targets.
 * Both variants are compact parchment sheets without the rolled edge (#415).
 */
export default function SavedDeckCard(props: EditableProps | ReadOnlyProps) {
  const id = useId()
  const { deck } = props
  const companion = deck.companion ?? null
  if (props.readOnly) return <ParchmentCard component="li">
    <Box sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 1.5, p: 1.5, alignItems: 'start' }}>
      <DeckSignet deck={deck} />
      <Box sx={{ minWidth: 0, overflowWrap: 'break-word' }}>
        <Typography component="h3" variant="h6" sx={{ fontSize: '1.0625rem', lineHeight: 1.3 }}>
          {[...deck.commanders].sort((a, b) => a.position - b.position)
            .map(commander => <Box key={commander.position} component="span" sx={{ display: 'block' }}>{commander.name}</Box>)}
        </Typography>
        <Box sx={{ mt: 0.5, display: 'grid', gap: 0.75, color: 'text.secondary' }}>
          {companion && <CompanionLine name={companion.name} />}
          {/* #449: when the name does not fit beside the link, the link moves to the next line instead of squeezing the name between letters. */}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5, minHeight: 32 }}>
            <Typography variant="body2" component="span" sx={{ minWidth: 0 }}>{deck.name}</Typography>
            <Box component="span" sx={{ flexShrink: 0, '& a': { width: 44, height: 44 } }}>
              <ManaBoxLink compact url={deck.manaBoxUrl} deckName={deck.name} />
            </Box>
          </Box>
          <ManaSymbols colors={deck.colorIdentity} size={22} />
        </Box>
      </Box>
    </Box>
  </ParchmentCard>
  const { onOpen, onOpenArtwork, deck: editable } = props
  return <ParchmentCard component="li">
    <Box sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 1.5, p: 1.5, alignItems: 'start' }}>
      <DeckSignet deck={deck} pencil={<PencilButton deckName={deck.name} onClick={trigger => onOpenArtwork?.(editable, trigger)} />} />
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
          {[...deck.commanders].sort((a, b) => a.position - b.position).map(commander => <Typography key={commander.position} component="span" variant="h6"
            sx={{ display: 'block', fontSize: '1.0625rem', lineHeight: 1.3 }}>{commander.name}</Typography>)}
        </CardActionArea>
        <Box id={`${id}-description`} sx={{ mt: 0.5, display: 'grid', gap: 0.75, color: 'text.secondary' }}>
          {companion && <CompanionLine name={companion.name} />}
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
