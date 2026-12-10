// About 32 MB once decoded; a tile for a wider or denser screen is drawn at a lower resolution.
const MAX_PIXELS = 8_000_000
// Above twice the CSS pixels, a sharper copy of the soft firelight edges is not visible.
const MAX_SCALE = 2

export type RasterSize = { width: number; height: number }

/** Pixel size for rasterizing a tile shown at `width` × `height` CSS pixels. */
export function rasterSize(width: number, height: number, pixelRatio = window.devicePixelRatio || 1): RasterSize {
  const scale = Math.min(pixelRatio, MAX_SCALE, Math.sqrt(MAX_PIXELS / (width * height)))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

const rasters = new Map<string, Promise<string>>()

/**
 * Draws an SVG tile once into a bitmap and returns an object URL for it (#451). A bitmap costs
 * far less to paint than the vector drawing it was made from, above all where a browser paints
 * in software and paints a layer again while its opacity changes. Each source and size is
 * rasterized once per session and shared by every layer that shows it.
 */
export function rasterizeTile(source: string, { width, height }: RasterSize): Promise<string> {
  const key = `${width}x${height} ${source}`
  let raster = rasters.get(key)
  if (!raster) {
    raster = (async () => {
      const image = new Image()
      image.src = source
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      if (!context) throw new Error('No 2D canvas for rasterizing the tile')
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve))
      if (!blob) throw new Error('The tile could not be rasterized')
      return URL.createObjectURL(blob)
    })()
    // A failed attempt may be retried by the next layer that asks.
    raster.catch(() => rasters.delete(key))
    rasters.set(key, raster)
  }
  return raster
}
