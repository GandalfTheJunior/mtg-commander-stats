import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.resetModules() })

// jsdom has no image decoding or canvas: record what the rasterizer asks of the browser.
function stubBrowser({ blob = new Blob(['png']) as Blob | null, decode = () => Promise.resolve() } = {}) {
  const drawn: { width: number; height: number; args: unknown[] }[] = []
  vi.stubGlobal('Image', class { src = ''; naturalWidth = 1600; naturalHeight = 4780; decode = decode })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return { drawImage: (...args: unknown[]) => drawn.push({ width: this.width, height: this.height, args }) } as unknown as CanvasRenderingContext2D
  } as unknown as typeof HTMLCanvasElement.prototype.getContext)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(blob))
  const createObjectURL = vi.fn(() => `blob:tile-${createObjectURL.mock.calls.length}`)
  const revokeObjectURL = vi.fn()
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }))
  return { drawn, createObjectURL, revokeObjectURL }
}

test('the tile is rasterized at the screen\'s pixel density, at most twice its CSS size (#451)', async () => {
  const { rasterSize } = await import('./rasterTile')
  expect(rasterSize(760, 2271, 1)).toEqual({ width: 760, height: 2271 })
  expect(rasterSize(760, 2271, 1.5)).toEqual({ width: 1140, height: 3407 })
  expect(rasterSize(760, 2271, 3)).toEqual({ width: 1520, height: 4542 })
})

test('a large tile stays within the pixel budget of about 32 MB (#451)', async () => {
  const { rasterSize } = await import('./rasterTile')
  const { width, height } = rasterSize(1920, 5736, 2)
  expect(width * height).toBeLessThanOrEqual(8_000_000)
  expect(width * height).toBeGreaterThan(7_900_000)
  expect(height / width).toBeCloseTo(5736 / 1920, 2)
})

test('a source and size is drawn once into a bitmap that every layer shares (#451)', async () => {
  const { drawn, createObjectURL } = stubBrowser()
  const { rasterizeTile } = await import('./rasterTile')
  const size = { width: 760, height: 2271 }
  const [first, second] = await Promise.all([rasterizeTile('data:image/svg+xml,a', size), rasterizeTile('data:image/svg+xml,a', size)])
  expect(first).toBe('blob:tile-1')
  expect(second).toBe(first)
  expect(await rasterizeTile('data:image/svg+xml,a', size)).toBe(first)
  expect(drawn).toEqual([{ width: 760, height: 2271, args: [expect.anything(), 0, 0, 760, 2271] }])
  expect(createObjectURL).toHaveBeenCalledTimes(1)
})

test('a bitmap for another size replaces the previous one and releases its URL once ready (#451)', async () => {
  const { drawn, revokeObjectURL } = stubBrowser()
  const { rasterizeTile } = await import('./rasterTile')
  const narrow = { width: 760, height: 2271 }, wide = { width: 1520, height: 4542 }
  expect(await rasterizeTile('data:image/svg+xml,a', narrow)).toBe('blob:tile-1')
  const replacement = rasterizeTile('data:image/svg+xml,a', wide)
  expect(revokeObjectURL).not.toHaveBeenCalled()
  expect(await replacement).toBe('blob:tile-2')
  await vi.waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:tile-1'))
  // Only the latest bitmap is kept: the first size is drawn again when it returns.
  expect(await rasterizeTile('data:image/svg+xml,a', narrow)).toBe('blob:tile-3')
  await vi.waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:tile-2'))
  expect(drawn).toHaveLength(3)
  expect(revokeObjectURL).toHaveBeenCalledTimes(2)
})

test('a failed bitmap for another size keeps the previous one (#451)', async () => {
  stubBrowser()
  const { rasterizeTile } = await import('./rasterTile')
  const narrow = { width: 760, height: 2271 }
  const first = await rasterizeTile('data:image/svg+xml,a', narrow)
  const { revokeObjectURL } = stubBrowser({ decode: () => Promise.reject(new Error('broken image')) })
  await expect(rasterizeTile('data:image/svg+xml,a', { width: 1520, height: 4542 })).rejects.toThrow('broken image')
  expect(await rasterizeTile('data:image/svg+xml,a', narrow)).toBe(first)
  expect(revokeObjectURL).not.toHaveBeenCalled()
})

test('a failed rasterization is reported and tried again on the next request (#451)', async () => {
  stubBrowser({ decode: () => Promise.reject(new Error('broken image')) })
  const { rasterizeTile } = await import('./rasterTile')
  const size = { width: 760, height: 2271 }
  await expect(rasterizeTile('data:image/svg+xml,b', size)).rejects.toThrow('broken image')
  stubBrowser()
  await expect(rasterizeTile('data:image/svg+xml,b', size)).resolves.toMatch(/^blob:/)
})

test('a canvas that yields no image rejects the rasterization (#451)', async () => {
  stubBrowser({ blob: null })
  const { rasterizeTile } = await import('./rasterTile')
  await expect(rasterizeTile('data:image/svg+xml,c', { width: 760, height: 2271 })).rejects.toThrow('could not be rasterized')
})
