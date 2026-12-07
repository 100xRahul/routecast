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

export interface LabelSize {
  width: number
  height: number
}

/** A route callout the label may cover, because it is only route furniture and the label is evidence. */
export interface CalloutBox {
  routeId: string
  selected: boolean
  box: Box
}

// From the chevron's centre to the nearest edge of the label.
const GAP_PX = 15
// A label above or below the chevron may also hang off it to one side, which keeps it inside the map next to an edge.
export const HANG_PX = 8
// A label within this many px of the area's edge counts as inside: projected positions are fractional, and the
// area is already kept 8 px off what covers the map.
const EDGE_SLACK_PX = 0.5

/** The label's rectangle on each side of a chevron at `at`. */
export function labelBoxes(at: { x: number; y: number }, { width, height }: LabelSize): Record<Side, Box> {
  const { x, y } = at
  const half = height / 2
  const row = (left: number, top: number): Box => ({ left, right: left + width, top, bottom: top + height })
  return {
    right: row(x + GAP_PX, y - half),
    left: row(x - GAP_PX - width, y - half),
    below: row(x - width / 2, y + GAP_PX),
    above: row(x - width / 2, y - GAP_PX - height),
    belowStart: row(x - HANG_PX, y + GAP_PX),
    aboveStart: row(x - HANG_PX, y - GAP_PX - height),
    belowEnd: row(x + HANG_PX - width, y + GAP_PX),
    aboveEnd: row(x + HANG_PX - width, y - GAP_PX - height),
  }
}

/**
 * Where the label goes, in this order: the first side that keeps all of it inside `area` and clear of everything.
 * Failing that, the first side inside the area that touches only route callouts, one that covers only unselected
 * callouts before one that covers the selected route's; those callouts are `hides`, not drawn while the label is
 * there. Failing that, the inside side that covers the least of what `avoid` holds; with no side inside at all
 * (the chevron is out of view), the one that leaves the area least. The label is always placed, never dropped,
 * and never drawn over a callout that is drawn.
 */
export function chooseSide(
  at: { x: number; y: number },
  size: LabelSize,
  area: Box,
  avoid: readonly Box[],
  callouts: readonly CalloutBox[],
): { side: Side; hides: ReadonlySet<string> } {
  const boxes = labelBoxes(at, size)
  const grown = grow(area, EDGE_SLACK_PX)
  const options = SIDES.map((side) => {
    const box = boxes[side]
    return {
      side,
      outside: boxArea(box) - overlapArea(box, grown),
      hard: avoid.reduce((sum, other) => sum + overlapArea(box, other), 0),
      covers: callouts.filter((callout) => overlapArea(box, callout.box) > 0),
    }
  })
  const pick = (chosen: (typeof options)[number]) => ({
    side: chosen.side,
    hides: new Set(chosen.covers.map((callout) => callout.routeId)),
  })
  const clear = options.filter((option) => option.outside === 0 && option.hard === 0)
  const chosen =
    clear.find((option) => option.covers.length === 0) ??
    clear.find((option) => option.covers.every((callout) => !callout.selected)) ??
    clear[0]
  if (chosen) {
    return pick(chosen)
  }
  return pick(
    options.reduce((a, b) =>
      b.outside < a.outside ||
      (b.outside === a.outside &&
        (b.hard < a.hard || (b.hard === a.hard && b.covers.length < a.covers.length)))
        ? b
        : a,
    ),
  )
}
