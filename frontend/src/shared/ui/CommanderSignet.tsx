import { Box, Typography } from '@mui/material'
import type { Framing } from './artworkFraming'
import { CommanderArtwork } from './CommanderArtwork'

const visuallyHidden = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const

type Artwork = Partial<Framing> & { name: string; artCropUrl: string | null }
export type CommanderSignetSource = {
  commanders: (Artwork & { position: number })[]
  companion?: Artwork | null
}

const sizes = {
  S: { width: 48, height: 35 },
  M: { width: 64, height: 47 },
  L: { width: 112, height: 82 },
}

function ordered(deck: CommanderSignetSource) {
  return [...deck.commanders].sort((a, b) => a.position - b.position).slice(0, 2)
}

function Slot({ card, x, y, scale }: { card: Artwork; x: number; y: number; scale: number }) {
  return <Box sx={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${scale}%`, height: `${scale}%`,
    borderRadius: '3px', bgcolor: 'background.raised', boxShadow: 1, outline: '1px solid', outlineColor: 'text.secondary', outlineOffset: '-1px',
    '& img': { objectFit: 'contain' }, '& > *': { borderRadius: 'inherit' },
    '& [role="img"]': { p: 0, '& > *': { lineHeight: 1 } } }}>
    <CommanderArtwork commander={card} compact />
  </Box>
}

/** Decorative frame. The adjacent text supplies the card names. */
export function CommanderSignet({ deck, size = 'M', draw = false }: {
  deck?: CommanderSignetSource; size?: keyof typeof sizes; draw?: boolean
}) {
  const commanders = deck ? ordered(deck) : []
  const companion = deck?.companion
  const partners = commanders.length === 2
  return <Box aria-hidden="true" sx={{ ...sizes[size], position: 'relative', flexShrink: 0, display: 'grid', placeItems: 'center',
    bgcolor: 'background.raised', borderRadius: '4px', color: 'text.secondary',
    boxShadow: theme => `inset 0 1px 3px ${theme.palette.divider}` }}>
    {draw && '—'}
    {commanders.map((card, i) => partners
      ? <Slot key={card.position} card={card} x={i * 51.5} y={companion ? 12 : 25.75} scale={48.5} />
      : <Slot key={card.position} card={card} x={companion ? 12.5 : 0} y={0} scale={companion ? 75 : 100} />)}
    {companion && <Slot card={companion} x={30} y={partners ? 55 : 60} scale={40} />}
  </Box>
}

/** Drawn C ring of the Companion line (#524): decorative, the text supplies "Companion:". */
export function CompanionRing() {
  return <svg aria-hidden="true" focusable="false" width="1em" height="1em" viewBox="0 0 20 20" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" style={{ verticalAlign: '-0.15em', flexShrink: 0 }}>
    <circle cx="10" cy="10" r="9" />
    <path d="M13 7a4.25 4.25 0 1 0 0 6" />
  </svg>
}

export function CompanionLine({ name }: { name: string }) {
  return <Typography variant="body2" sx={{ color: 'text.secondary', overflowWrap: 'anywhere', fontStyle: 'normal' }}>
    {/* The visible space stays outside the hidden prefix, so the accessible name keeps it too. */}
    <CompanionRing /><Box component="span" sx={visuallyHidden}>Companion:</Box> {name}
  </Typography>
}

export function CommanderText({ deck, regular = false, deckName, component = 'div', dense = false }: {
  deck: CommanderSignetSource; regular?: boolean; deckName?: string; component?: 'div' | 'span' | 'h3' | 'h4'; dense?: boolean
}) {
  return <>
    <Typography component={component} sx={{ fontWeight: regular ? 400 : 700, minWidth: 0, overflowWrap: 'anywhere',
      ...(component !== 'div' && { fontSize: '1.0625rem' }), ...(dense && { lineHeight: 1.3 }) }}>
      {/* Preserve word boundaries in the history link text (#354). */}
      {ordered(deck).map(card => <Box component="span" key={card.position} sx={{ display: 'block' }}>{card.name}{regular && ' '}</Box>)}
    </Typography>
    {deck.companion && <CompanionLine name={deck.companion.name} />}
    {deckName && <Typography variant="body2" sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}>{deckName}</Typography>}
  </>
}
