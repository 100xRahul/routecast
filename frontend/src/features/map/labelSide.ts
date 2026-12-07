import { type Box, boxArea, grow, overlapArea } from './boxes'

/** Where the estimated-position label sits against its chevron. */
export type Side =
  'right' | 'left' | 'below' | 'above' | 'belowStart' | 'aboveStart' | 'belowEnd' | 'aboveEnd'

/** In the order they are tried. */
export const SIDES: readonly Side[] = [
  'right',
  'left',
  'below',
  'above',
  'belowStart',
  'aboveStart',
  'belowEnd',
  'aboveEnd',
]

export const LABEL_HEIGHT_PX = 16
// From the chevron's centre to the nearest edge of the label.
const GAP_PX = 15
// A label above or below the chevron may also hang off it to one side, which keeps it inside the map next to an edge.
export const HANG_PX = 8
// A label within this many px of the area's edge counts as inside: projected positions are fractional, and the
// area is already kept 8 px off what covers the map.
const EDGE_SLACK_PX = 0.5

/** The label's rectangle on each side of a chevron at `at`. */
export function labelBoxes(at: { x: number; y: number }, width: number): Record<Side, Box> {
  const { x, y } = at
  const half = LABEL_HEIGHT_PX / 2
  const row = (left: number, top: number): Box => ({
    left,
    right: left + width,
    top,
    bottom: top + LABEL_HEIGHT_PX,
  })
  return {
    right: row(x + GAP_PX, y - half),
    left: row(x - GAP_PX - width, y - half),
    below: row(x - width / 2, y + GAP_PX),
    above: row(x - width / 2, y - GAP_PX - LABEL_HEIGHT_PX),
    belowStart: row(x - HANG_PX, y + GAP_PX),
    aboveStart: row(x - HANG_PX, y - GAP_PX - LABEL_HEIGHT_PX),
    belowEnd: row(x + HANG_PX - width, y + GAP_PX),
    aboveEnd: row(x + HANG_PX - width, y - GAP_PX - LABEL_HEIGHT_PX),
  }
}

/**
 * The first side that keeps the whole label inside `area` and clear of everything in `avoid`. When every side
 * inside the area touches something, the inside side that covers the least; with no side inside at all (the
 * chevron is out of view), the one that leaves the area least. The label is always placed, never dropped.
 */
export function chooseSide(
  at: { x: number; y: number },
  width: number,
  area: Box,
  avoid: readonly Box[],
): Side {
  const boxes = labelBoxes(at, width)
  const grown = grow(area, EDGE_SLACK_PX)
  const cost = (side: Side): [number, number] => {
    const box = boxes[side]
    return [
      boxArea(box) - overlapArea(box, grown),
      avoid.reduce((sum, other) => sum + overlapArea(box, other), 0),
    ]
  }
  const costs = SIDES.map((side) => ({ side, cost: cost(side) }))
  const best = costs.reduce((a, b) =>
    b.cost[0] < a.cost[0] || (b.cost[0] === a.cost[0] && b.cost[1] < a.cost[1]) ? b : a,
  )
  return best.side
}
