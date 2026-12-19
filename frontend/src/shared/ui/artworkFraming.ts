/** A focal point on the original illustration, independent of the current viewport. */
export type Framing = { artworkPositionX: number; artworkPositionY: number; artworkZoom: number }
export const centered: Framing = { artworkPositionX: 0.5, artworkPositionY: 0.5, artworkZoom: 1 }

export function framingOf({ artworkPositionX = 0.5, artworkPositionY = 0.5, artworkZoom = 1 }: Partial<Framing>): Framing {
  return { artworkPositionX, artworkPositionY, artworkZoom }
}

export function sameFraming(a: Partial<Framing>, b: Partial<Framing>) {
  const x = framingOf(a), y = framingOf(b)
  return x.artworkPositionX === y.artworkPositionX && x.artworkPositionY === y.artworkPositionY && x.artworkZoom === y.artworkZoom
}

export type Size = { width: number; height: number }
export function artworkBounds(image: Size, frame: Size, framing: Framing) {
  const scale = Math.max(frame.width / image.width, frame.height / image.height) * framing.artworkZoom
  const width = image.width * scale, height = image.height * scale
  // Clamp only the displayed translation. A different frame can reveal more of the original.
  const offset = (space: number, size: number, point: number) => Math.min(0, Math.max(space - size, space / 2 - point * size))
  return { width, height, left: offset(frame.width, width, framing.artworkPositionX), top: offset(frame.height, height, framing.artworkPositionY) }
}
