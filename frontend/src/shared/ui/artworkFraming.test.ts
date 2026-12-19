import { expect, test } from 'vitest'
import { artworkBounds, centered } from './artworkFraming'

const image = { width: 800, height: 600 }
for (const frame of [{ width: 320, height: 120 }, { width: 90, height: 90 }, { width: 60, height: 124 }]) {
  test.each([1, 1.65, 3])(`a subject near the top remains visible at ${frame.width}×${frame.height} and zoom %s`, artworkZoom => {
    const point = Object.freeze({ artworkPositionX: 0.62, artworkPositionY: 0.06, artworkZoom })
    const { width, height, left, top } = artworkBounds(image, frame, point)
    expect(width / height).toBeCloseTo(4 / 3)
    expect(Math.min(width / frame.width, height / frame.height)).toBeCloseTo(artworkZoom)
    expect(left).toBeLessThanOrEqual(0)
    expect(top).toBeLessThanOrEqual(0)
    expect(width + left).toBeGreaterThanOrEqual(frame.width - 1e-8)
    expect(height + top).toBeGreaterThanOrEqual(frame.height - 1e-8)
    expect(top + point.artworkPositionY * height).toBeCloseTo(Math.min(frame.height / 2, point.artworkPositionY * height))
    expect(left + point.artworkPositionX * width).toBeCloseTo(Math.max(frame.width / 2, frame.width - 0.38 * width))
  })
}
test('cover starts centered and clamps at the far corner', () => {
  const frame = { width: 200, height: 100 }
  expect(artworkBounds(image, frame, centered)).toEqual({ width: 200, height: 150, left: 0, top: -25 })
  expect(artworkBounds(image, frame, { artworkPositionX: 1, artworkPositionY: 1, artworkZoom: 3 }))
    .toEqual({ width: 600, height: 450, left: -400, top: -350 })
})
