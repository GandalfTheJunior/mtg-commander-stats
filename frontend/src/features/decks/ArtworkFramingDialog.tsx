import { useId, useRef, useState, type PointerEvent } from 'react'
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Slider, Stack, Typography } from '@mui/material'
import { CommanderArtwork } from '../../shared/ui/CommanderArtwork'
import { artworkBounds, centered, framingOf, type Framing, type Size } from '../../shared/ui/artworkFraming'
import type { Artwork } from './api'

type Props = { name: string; artwork: Artwork; onApply: (artwork: Artwork) => void }
type Point = { x: number; y: number }
const directions = [
  { key: 'ArrowLeft', label: 'links', x: -1, y: 0, rotation: 180 },
  { key: 'ArrowUp', label: 'oben', x: 0, y: -1, rotation: 270 },
  { key: 'ArrowDown', label: 'unten', x: 0, y: 1, rotation: 90 },
  { key: 'ArrowRight', label: 'rechts', x: 1, y: 0, rotation: 0 },
]
const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))
const zoomed = (zoom: number) => clamp(zoom, 1, 3)
function moved(value: Framing, dx: number, dy: number) {
  return { ...value, artworkPositionX: clamp(value.artworkPositionX - dx), artworkPositionY: clamp(value.artworkPositionY - dy) }
}
function gesture(points: Map<number, Point>) {
  const [a, b = a] = points.values()
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
}

/** Separate from the options grid so saved art stays adjustable even if discovery is offline. */
export function FramingAction({ name, artwork, disabled, onApply }: Omit<Props, 'artwork'> & { artwork: Artwork | null; disabled: boolean }) {
  const [loaded, setLoaded] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const ready = artwork?.artCropUrl && artwork.artCropUrl === loaded
  return <>
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, mb: 2, flexWrap: 'wrap' }}>
      <Box sx={{ width: { xs: 60, sm: 80 }, aspectRatio: '4 / 3', borderRadius: 1, overflow: 'hidden', bgcolor: 'background.raised' }}>
        <CommanderArtwork commander={{ ...artwork, name, artCropUrl: artwork?.artCropUrl ?? null }} compact
          onImage={size => setLoaded(size ? artwork?.artCropUrl ?? null : null)} />
      </Box>
      <Button variant="outlined" sx={{ px: 1.25, flex: '1 1 152px', maxWidth: 232 }} disabled={disabled || !ready} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Ausschnitt anpassen
      </Button>
    </Stack>
    {open && artwork && <ArtworkFramingDialog name={name} artwork={artwork} onClose={() => setOpen(false)}
      onApply={art => { setOpen(false); onApply(art) }} />}
  </>
}

function ArtworkFramingDialog({ name, artwork, onClose, onApply }: Props & { onClose: () => void }) {
  const id = useId()
  const [value, setValue] = useState(() => framingOf(artwork))
  const [image, setImage] = useState<Size | null>(null)
  const pointers = useRef(new Map<number, Point>())
  const card = { ...artwork, ...value, name }
  const percent = Math.round(value.artworkZoom * 100)
  function zoom(amount: number) {
    setValue(previous => ({ ...previous, artworkZoom: zoomed(amount / 100) }))
  }
  function nudge({ x, y }: Point) {
    if (image) setValue(previous => moved(previous, x * 0.05 / previous.artworkZoom, y * 0.05 / previous.artworkZoom))
  }
  function drag(event: PointerEvent<HTMLDivElement>) {
    const points = pointers.current
    if (!image || !points.has(event.pointerId)) return
    const before = gesture(points)
    points.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const after = gesture(points)
    const frame = event.currentTarget.getBoundingClientRect()
    setValue(previous => {
      const bounds = artworkBounds(image, frame, previous)
      const next = zoomed(previous.artworkZoom * (before.distance ? after.distance / before.distance : 1))
      // Keep the illustration under the pinch midpoint while that midpoint moves.
      const ratio = next / previous.artworkZoom
      const dx = after.x - before.x + (ratio - 1) * (frame.left + frame.width / 2 - before.x)
      const dy = after.y - before.y + (ratio - 1) * (frame.top + frame.height / 2 - before.y)
      return moved({ ...previous, artworkZoom: next }, dx / (bounds.width * ratio), dy / (bounds.height * ratio))
    })
  }
  return <Dialog open onClose={onClose} aria-labelledby={id} fullWidth maxWidth="sm" scroll="paper"
    slotProps={{ paper: { sx: { m: 1.5, width: 'calc(100% - 24px)', maxHeight: 'calc(100% - 24px)',
      '& .MuiIconButton-root': { width: 44, height: 44 },
      '& :focus-visible, & .Mui-focusVisible': { outline: '3px solid', outlineColor: 'interaction.focus', outlineOffset: 2 } } } }}>
    <DialogTitle id={id} sx={{ fontSize: { xs: '1.175rem', sm: '1.35rem' }, display: 'flex', alignItems: 'center', justifyContent: 'space-between', pl: 2, pr: 1, py: 0.75 }}>
      Ausschnitt anpassen
      <IconButton aria-label="Schließen" onClick={onClose}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 5L19 19M19 5L5 19" /></svg>
      </IconButton>
    </DialogTitle>
    <DialogContent sx={{ px: 2, pb: 1 }}>
      <Typography sx={{ mb: 1, overflowWrap: 'anywhere', fontWeight: 700 }}>{name}</Typography>
      <Box role="group" aria-label="Bild verschieben" aria-describedby={id + '-help'} tabIndex={0}
        sx={{ aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: 1, bgcolor: 'background.raised', touchAction: 'none',
          userSelect: 'none', cursor: image ? 'grab' : 'default', '&:active': { cursor: 'grabbing' } }}
        onKeyDown={event => {
          const direction = directions.find(item => item.key === event.key)
          if (direction) { event.preventDefault(); nudge(direction) }
        }}
        onPointerDown={event => {
          if (!image || event.button !== 0 || pointers.current.size >= 2) return
          event.currentTarget.setPointerCapture(event.pointerId)
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
        }}
        onPointerMove={drag} onLostPointerCapture={event => pointers.current.delete(event.pointerId)}
        onPointerUp={event => pointers.current.delete(event.pointerId)} onPointerCancel={event => pointers.current.delete(event.pointerId)}>
        <CommanderArtwork commander={card} onImage={setImage} />
      </Box>
      <Typography component="span" aria-live="polite" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)' }}>
        Bildpunkt von links {Math.round(value.artworkPositionX * 100)} %, von oben {Math.round(value.artworkPositionY * 100)} %
      </Typography>
      <Typography id={id + '-help'} variant="body2" sx={{ mt: 1, color: 'text.secondary' }}>
        Bild ziehen oder mit den Pfeiltasten verschieben. Mit zwei Fingern zoomen.
      </Typography>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mt: 0.5 }}>
        <IconButton aria-label="Verkleinern" disabled={!image || percent <= 100} onClick={() => zoom(percent - 10)}>−</IconButton>
        <Slider aria-label="Zoom" getAriaValueText={v => v + ' %'} min={100} max={300} step={1} value={percent}
          disabled={!image} onChange={(_, amount) => zoom(Number(amount))} />
        <IconButton aria-label="Vergrößern" disabled={!image || percent >= 300} onClick={() => zoom(percent + 10)}>+</IconButton>
        <Typography sx={{ minWidth: '5ch', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{percent} %</Typography>
      </Stack>
      <Stack direction="row" sx={{ gap: 1, justifyContent: 'center' }}>
        {directions.map(dir => <IconButton key={dir.key} aria-label={`Bild nach ${dir.label} verschieben`} disabled={!image}
          onClick={() => nudge(dir)} sx={{ border: '1px solid', borderColor: 'divider' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"
            style={{ transform: `rotate(${dir.rotation}deg)` }}><path d="M4 12H20M12 4L20 12L12 20" /></svg>
        </IconButton>)}
      </Stack>
      <Stack direction="row" role="group" aria-label="Live-Vorschau" sx={{ gap: 1.5, mt: 2, alignItems: 'center', justifyContent: 'center' }}>
        {([['Breit', 2], ['Quadratisch', 1], ['Hoch', 0.65]] as const).map(([label, ratio]) =>
          <Box key={label} sx={{ width: `min(${ratio * 22}%, ${ratio * 92}px)`, textAlign: 'center' }}>
            <Box aria-hidden="true" sx={{ aspectRatio: ratio, overflow: 'hidden', borderRadius: 0.75, bgcolor: 'background.raised' }}>
              <CommanderArtwork commander={card} compact />
            </Box>
            <Typography variant="caption" sx={{ display: 'block', mt: 0.5, mx: -1.5 }}>{label}</Typography>
          </Box>)}
      </Stack>
      <Button color="inherit" disabled={!image} onClick={() => setValue(centered)}>Zurücksetzen</Button>
    </DialogContent>
    <DialogActions sx={{ flexWrap: 'wrap', '& .MuiButton-root': { px: 1.5 }, borderTop: '1px solid', borderColor: 'divider' }}>
      <Button onClick={onClose}>Abbrechen</Button>
      <Button variant="contained" disabled={!image} onClick={() => onApply({ ...artwork, ...value })}>Übernehmen</Button>
    </DialogActions>
  </Dialog>
}
