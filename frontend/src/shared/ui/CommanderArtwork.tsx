import { useLayoutEffect, useRef, useState } from 'react'
import { Box, Typography } from '@mui/material'
import { safeArtworkUrl } from './artworkUrl'
import { artworkBounds, centered, framingOf, sameFraming, type Framing, type Size } from './artworkFraming'

type Props = {
  commander: { name: string; artCropUrl: string | null } & Partial<Framing>
  compact?: boolean
  onImage?: (size: Size | null) => void
}

export function CommanderArtwork(props: Props) {
  const { commander } = props
  return <ArtworkImage key={JSON.stringify([commander.name, commander.artCropUrl])} {...props} />
}

function ArtworkImage({ commander, compact, onImage }: Props) {
  const [image, setImage] = useState<Size | null>()
  const [frame, setFrame] = useState<Size>()
  const container = useRef<HTMLDivElement>(null)
  const src = safeArtworkUrl(commander.artCropUrl)
  const adjusted = !sameFraming(commander, centered)
  useLayoutEffect(() => {
    const element = container.current
    if (!element || !adjusted || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setFrame(entry.contentRect))
    observer.observe(element)
    return () => observer.disconnect()
  }, [adjusted])
  const bounds = adjusted && image && frame ? artworkBounds(image, frame, framingOf(commander)) : undefined
  return src && image !== null
    ? <Box ref={container} sx={{ position: 'relative', overflow: 'hidden', width: '100%', height: '100%' }}>
      <Box component="img" src={src} alt={`Illustration für ${commander.name}`} loading={onImage ? 'eager' : 'lazy'} decoding="async" draggable={false}
        onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
          const size = naturalWidth && naturalHeight ? { width: naturalWidth, height: naturalHeight } : null
          setImage(size)
          onImage?.(size)
        }}
        onError={() => { setImage(null); onImage?.(null) }}
        sx={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover', maxWidth: 'none' }}
        style={bounds && { ...bounds, position: 'absolute' }} />
    </Box>
    : <Box role="img" aria-label={`Keine Illustration für ${commander.name} verfügbar`}
      sx={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%', p: 1, boxSizing: 'border-box', bgcolor: 'background.raised' }}>
      <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center' }}>{compact ? '—' : 'Bild nicht verfügbar'}</Typography>
    </Box>
}
