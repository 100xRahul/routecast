import { describe, expect, it } from 'vitest'

import { type Extent, labelPadding, mercator } from './fitPadding'

const WINDOW = { width: 800, height: 600 }
const MAX_SCALE = 512 * 2 ** 12

// Denver to Dallas, roughly: the origin is the south-east corner of the bounds, the destination the north-west.
const BOUNDS: [[number, number], [number, number]] = [
  [-105, 32.7],
  [-96.7, 39.8],
]
const origin: Extent = { position: [-96.7, 32.7], left: 8, right: 180, up: 8, down: 8 }
const destination: Extent = { position: [-105, 39.8], left: 10, right: 120, up: 32, down: 8 }

describe('labelPadding', () => {
  it('grows the side a name reaches past the route bounds, and only that side', () => {
    const sides = labelPadding(BOUNDS, [origin, destination], WINDOW, MAX_SCALE)
    expect(sides.right).toBeGreaterThan(100)
    expect(sides.top).toBeGreaterThan(20)
    expect(sides.left).toBeGreaterThan(0)
    expect(sides.bottom).toBeGreaterThan(0)
  })

  it('leaves no padding for names that stay inside the bounds', () => {
    const inside: Extent = { position: [-100, 36], left: 8, right: 60, up: 8, down: 8 }
    expect(labelPadding(BOUNDS, [inside], WINDOW, MAX_SCALE)).toEqual({
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    })
  })

  it('lands every name inside the window at the scale the padded fit chooses', () => {
    const sides = labelPadding(BOUNDS, [origin, destination], WINDOW, MAX_SCALE)
    const [minX, maxY] = mercator(BOUNDS[0])
    const [maxX, minY] = mercator(BOUNDS[1])
    const scale = Math.min(
      (WINDOW.width - sides.left - sides.right) / (maxX - minX),
      (WINDOW.height - sides.top - sides.bottom) / (maxY - minY),
    )
    for (const { position, left, right, up, down } of [origin, destination]) {
      const [x, y] = mercator(position)
      // Window edges measured from the route's own extremes, which sit sides.* inside the window.
      expect((x - minX) * scale + sides.left - left).toBeGreaterThanOrEqual(-1e-6)
      expect((maxX - x) * scale + sides.right - right).toBeGreaterThanOrEqual(-1e-6)
      expect((y - minY) * scale + sides.top - up).toBeGreaterThanOrEqual(-1e-6)
      expect((maxY - y) * scale + sides.bottom - down).toBeGreaterThanOrEqual(-1e-6)
    }
  })

  it('gives up on names when the window cannot hold them', () => {
    expect(labelPadding(BOUNDS, [origin, destination], { width: 100, height: 60 }, MAX_SCALE)).toEqual({
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    })
  })
})
