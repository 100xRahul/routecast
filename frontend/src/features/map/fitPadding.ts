import type { Position } from '../../api/types'

/** How far a pin and its name reach from the point they mark, in px. */
export interface Extent {
  position: Position
  left: number
  right: number
  up: number
  down: number
}

export interface Sides {
  top: number
  right: number
  bottom: number
  left: number
}

/** Web Mercator on the unit square, y growing southwards like the screen. */
export function mercator([lon, lat]: Position): [number, number] {
  const sin = Math.sin((lat * Math.PI) / 180)
  return [lon / 360 + 0.5, 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)]
}

interface Item {
  at: number
  before: number
  after: number
}

/** The largest scale (px per unit of the Mercator square) at which every item and its reach fits in `room` px. */
function scaleLimit(items: Item[], room: number, cap: number): number {
  let limit = cap
  for (const high of items) {
    for (const low of items) {
      const gap = high.at - low.at
      if (gap > 0) {
        limit = Math.min(limit, (room - high.after - low.before) / gap)
      }
    }
  }
  return limit
}

/**
 * Padding to add to the UI's own on each side so that one `fitBounds` frames the pins and their names, not only
 * the route points. Each name reaches a fixed number of px, so how far it pokes past the bounds depends on the
 * scale; the scale is the largest one at which the routes and every name fit the window, so the names land
 * inside it exactly.
 */
export function labelPadding(
  bounds: readonly [Position, Position],
  extents: readonly Extent[],
  window: { width: number; height: number },
  maxScale: number,
): Sides {
  const [south, west, north, east] = [bounds[0][1], bounds[0][0], bounds[1][1], bounds[1][0]]
  const [minX, maxY] = mercator([west, south])
  const [maxX, minY] = mercator([east, north])
  const pins = extents.map((extent) => ({ extent, at: mercator(extent.position) }))
  const across: Item[] = [
    { at: minX, before: 0, after: 0 },
    { at: maxX, before: 0, after: 0 },
    ...pins.map(({ extent, at }) => ({ at: at[0], before: extent.left, after: extent.right })),
  ]
  const down: Item[] = [
    { at: minY, before: 0, after: 0 },
    { at: maxY, before: 0, after: 0 },
    ...pins.map(({ extent, at }) => ({ at: at[1], before: extent.up, after: extent.down })),
  ]
  const scale = Math.min(
    scaleLimit(across, window.width, maxScale),
    scaleLimit(down, window.height, maxScale),
  )
  const none: Sides = { top: 0, right: 0, bottom: 0, left: 0 }
  if (!(scale > 0)) {
    return none
  }
  return pins.reduce<Sides>(
    (sides, { extent, at }) => ({
      left: Math.max(sides.left, extent.left - (at[0] - minX) * scale),
      right: Math.max(sides.right, extent.right - (maxX - at[0]) * scale),
      top: Math.max(sides.top, extent.up - (at[1] - minY) * scale),
      bottom: Math.max(sides.bottom, extent.down - (maxY - at[1]) * scale),
    }),
    none,
  )
}
