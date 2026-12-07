import type { Position } from '../../api/types'

/** How far a shape reaches from the point it marks, in px. */
export interface Reach {
  left: number
  right: number
  up: number
  down: number
}

/** A pin, and the larger reach it has while its place name is drawn beside it. */
export interface Extent {
  position: Position
  pin: Reach
  named: Reach
}

export interface Sides {
  top: number
  right: number
  bottom: number
  left: number
}

/** The routes keep at least this share of the window in the dimension that limits the fit. */
const MIN_ROUTE_SHARE = 0.85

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

interface Fit {
  scale: number
  /** The routes' share of the window in the dimension that limits the fit. */
  share: number
  sides: Sides
}

const NO_SIDES: Sides = { top: 0, right: 0, bottom: 0, left: 0 }

function fitWith(
  bounds: readonly [Position, Position],
  pins: readonly { position: Position; reach: Reach }[],
  window: { width: number; height: number },
  maxScale: number,
): Fit {
  const [south, west, north, east] = [bounds[0][1], bounds[0][0], bounds[1][1], bounds[1][0]]
  const [minX, maxY] = mercator([west, south])
  const [maxX, minY] = mercator([east, north])
  const placed = pins.map(({ position, reach }) => ({ reach, at: mercator(position) }))
  const across: Item[] = [
    { at: minX, before: 0, after: 0 },
    { at: maxX, before: 0, after: 0 },
    ...placed.map(({ reach, at }) => ({ at: at[0], before: reach.left, after: reach.right })),
  ]
  const down: Item[] = [
    { at: minY, before: 0, after: 0 },
    { at: maxY, before: 0, after: 0 },
    ...placed.map(({ reach, at }) => ({ at: at[1], before: reach.up, after: reach.down })),
  ]
  const scale = Math.min(
    scaleLimit(across, window.width, maxScale),
    scaleLimit(down, window.height, maxScale),
  )
  if (!(scale > 0)) {
    return { scale: 0, share: 0, sides: NO_SIDES }
  }
  const share =
    scale >= maxScale
      ? 1
      : Math.max(((maxX - minX) * scale) / window.width, ((maxY - minY) * scale) / window.height)
  const sides = placed.reduce<Sides>(
    (grown, { reach, at }) => ({
      left: Math.max(grown.left, reach.left - (at[0] - minX) * scale),
      right: Math.max(grown.right, reach.right - (maxX - at[0]) * scale),
      top: Math.max(grown.top, reach.up - (at[1] - minY) * scale),
      bottom: Math.max(grown.bottom, reach.down - (maxY - at[1]) * scale),
    }),
    NO_SIDES,
  )
  return { scale, share, sides }
}

/**
 * Padding to add to the UI's own on each side so that one `fitBounds` frames the pins and their names, not only
 * the route points. Each name reaches a fixed number of px, so how far it pokes past the bounds depends on the
 * scale; the scale is the largest one at which the routes and every name fit the window, so the names land
 * inside it exactly. A name never costs the routes more than their `MIN_ROUTE_SHARE` of the window: the name
 * whose removal frees the most is left out of the fit first and, with the pin alone, the rest follow.
 */
export function labelPadding(
  bounds: readonly [Position, Position],
  extents: readonly Extent[],
  window: { width: number; height: number },
  maxScale: number,
): Sides {
  const fitFor = (kept: readonly boolean[]): Fit =>
    fitWith(
      bounds,
      extents.map(({ position, pin, named }, i) => ({ position, reach: kept[i] ? named : pin })),
      window,
      maxScale,
    )
  let kept = extents.map(() => true)
  let current = fitFor(kept)
  while (current.share < MIN_ROUTE_SHARE) {
    const options = kept
      .flatMap((isKept, i) => (isKept ? [kept.map((k, j) => k && j !== i)] : []))
      .map((next) => ({ next, fit: fitFor(next) }))
    const [first, ...rest] = options
    if (!first) {
      break
    }
    const best = rest.reduce((a, b) => (b.fit.share > a.fit.share ? b : a), first)
    kept = best.next
    current = best.fit
  }
  return current.sides
}
