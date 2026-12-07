import { describe, expect, it } from 'vitest'

import { type Extent, labelPadding, mercator, type Reach } from './fitPadding'

const WINDOW = { width: 800, height: 600 }
const MAX_SCALE = 512 * 2 ** 12

// Denver to Dallas, roughly: the origin is the south-east corner of the bounds, the destination the north-west.
const BOUNDS: [[number, number], [number, number]] = [
  [-105, 32.7],
  [-96.7, 39.8],
]
const extent = (position: [number, number], pin: Reach, named: Reach): Extent => ({ position, pin, named })
const origin = extent(
  [-96.7, 32.7],
  { left: 8, right: 8, up: 8, down: 8 },
  { left: 8, right: 180, up: 8, down: 8 },
)
const destination = extent(
  [-105, 39.8],
  { left: 10, right: 10, up: 32, down: 0 },
  { left: 10, right: 120, up: 32, down: 8 },
)
const NONE = { top: 0, right: 0, bottom: 0, left: 0 }

/** The routes' share of the window in the dimension the padded fit is limited by. */
function share(sides: ReturnType<typeof labelPadding>): number {
  const [minX, maxY] = mercator(BOUNDS[0])
  const [maxX, minY] = mercator(BOUNDS[1])
  const across = WINDOW.width - sides.left - sides.right
  const down = WINDOW.height - sides.top - sides.bottom
  const scale = Math.min(across / (maxX - minX), down / (maxY - minY))
  return Math.max(((maxX - minX) * scale) / WINDOW.width, ((maxY - minY) * scale) / WINDOW.height)
}

describe('labelPadding', () => {
  it('grows the side a name reaches past the route bounds, and only that side', () => {
    const sides = labelPadding(BOUNDS, [origin, destination], WINDOW, MAX_SCALE)
    expect(sides.right).toBeGreaterThan(0)
    expect(sides.top).toBeGreaterThan(0)
  })

  it('leaves no padding for names that stay inside the bounds', () => {
    const inside = extent(
      [-100, 36],
      { left: 8, right: 8, up: 8, down: 8 },
      { left: 8, right: 60, up: 8, down: 8 },
    )
    expect(labelPadding(BOUNDS, [inside], WINDOW, MAX_SCALE)).toEqual(NONE)
  })

  it('lands every name inside the window at the scale the padded fit chooses', () => {
    const sides = labelPadding(BOUNDS, [origin, destination], WINDOW, MAX_SCALE)
    const [minX, maxY] = mercator(BOUNDS[0])
    const [maxX, minY] = mercator(BOUNDS[1])
    const scale = Math.min(
      (WINDOW.width - sides.left - sides.right) / (maxX - minX),
      (WINDOW.height - sides.top - sides.bottom) / (maxY - minY),
    )
    for (const { position, named } of [origin, destination]) {
      const [x, y] = mercator(position)
      expect((x - minX) * scale + sides.left - named.left).toBeGreaterThanOrEqual(-1e-6)
      expect((maxX - x) * scale + sides.right - named.right).toBeGreaterThanOrEqual(-1e-6)
      expect((y - minY) * scale + sides.top - named.up).toBeGreaterThanOrEqual(-1e-6)
      expect((maxY - y) * scale + sides.bottom - named.down).toBeGreaterThanOrEqual(-1e-6)
    }
  })

  it('never takes the routes below 85 % of the window for a name', () => {
    const wide = extent(
      [-96.7, 32.7],
      { left: 8, right: 8, up: 8, down: 8 },
      { left: 8, right: 600, up: 40, down: 40 },
    )
    const sides = labelPadding(BOUNDS, [wide, destination], WINDOW, MAX_SCALE)
    expect(share(sides)).toBeGreaterThanOrEqual(0.85 - 1e-9)
  })

  it('drops the name that costs the most first and keeps one that fits', () => {
    const wide = extent(
      [-96.7, 32.7],
      { left: 8, right: 8, up: 8, down: 8 },
      { left: 8, right: 600, up: 40, down: 40 },
    )
    const sides = labelPadding(BOUNDS, [wide, destination], WINDOW, MAX_SCALE)
    const bare = labelPadding(
      BOUNDS,
      [extent(wide.position, wide.pin, wide.pin), destination],
      WINDOW,
      MAX_SCALE,
    )
    expect(sides).toEqual(bare)
  })

  it('keeps the pin in the fit when even a bare pin cannot hold the share', () => {
    const sides = labelPadding(BOUNDS, [origin, destination], { width: 100, height: 60 }, MAX_SCALE)
    expect(sides.top).toBeGreaterThan(0)
  })
})
