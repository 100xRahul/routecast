import type { Position, Route } from '../../api/types'
import { formatDuration, milesText } from '../../lib/format'
import { cumulativeMiles, haversineMiles } from '../../lib/geo'
import { LEVEL_LABEL } from '../../lib/risk'

/** Which edge of the label sits on the route point, so the label lies on the opposite side of it. */
export type Anchor = 'bottom' | 'top' | 'left' | 'right'

export interface Callout {
  routeId: string
  position: Position
  anchor: Anchor
  headline: string
  detail: string
  /** Lower sorts first, so the engine keeps this label when two collide. */
  sortKey: number
  selected: boolean
}

const CANDIDATE_FRACTIONS = Array.from({ length: 17 }, (_, i) => 0.1 + i * 0.05)
const ANCHORS: readonly Anchor[] = ['bottom', 'top', 'left', 'right']
/** The label sits this far off its point, and labels keep this much air between them. */
export const LIFT_PX = 2
const AIR_PX = 9
/** A line this close to a label's face counts as under it. */
const COVER_PX = 3
const SAMPLE_PX = 8
/** Candidates kept per route after the cheap screen-space ranking, so the joint search stays small. */
const KEPT_PER_ROUTE = 20
const OWN_ROUTE_WEIGHT = 4
/** Pins and checkpoint markers are single points, so each hit counts for much more than a route sample. */
const EVIDENCE_WEIGHT = 12
/** Offsets that trace a pin's footprint: it rises about 28 px above its point. */
const MARKER_FOOTPRINT: readonly (readonly [number, number])[] = [
  [0, 0],
  [-6, 0],
  [6, 0],
  [0, -6],
  [0, 6],
]
const PIN_FOOTPRINT: readonly (readonly [number, number])[] = [
  [0, 0],
  [0, -10],
  [0, -20],
  [0, -28],
  [-8, -20],
  [8, -20],
]
const OTHER_STRIDE = 8
/** Beyond this distance from the labels already placed, a spot gains nothing more. */
const LABEL_CLEARANCE_MILES = 60

export interface ScreenView {
  project: (position: Position) => { x: number; y: number }
  /** Image size in px, including the soft margin around the visible face. */
  size: (text: Pick<Callout, 'headline' | 'detail'>) => { width: number; height: number; margin: number }
  /** The endpoint pins: a label that sits on one hides the place the route starts or ends. */
  pins: Position[]
  /** The selected route's High and worse checkpoint markers, which are evidence a label must not hide. */
  markers: Position[]
  /** The part of the map the UI leaves visible; a label that would leave it is dropped. */
  area: { left: number; top: number; right: number; bottom: number }
  /** Map controls inside the area, which a label must not sit under either. */
  blocked: { left: number; top: number; right: number; bottom: number }[]
}

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

function boxAt(
  view: ScreenView,
  position: Position,
  anchor: Anchor,
  text: Pick<Callout, 'headline' | 'detail'>,
): Box {
  const { x, y } = view.project(position)
  const { width, height } = view.size(text)
  switch (anchor) {
    case 'bottom':
      return { left: x - width / 2, right: x + width / 2, bottom: y - LIFT_PX, top: y - LIFT_PX - height }
    case 'top':
      return { left: x - width / 2, right: x + width / 2, top: y + LIFT_PX, bottom: y + LIFT_PX + height }
    case 'left':
      return { left: x + LIFT_PX, right: x + LIFT_PX + width, top: y - height / 2, bottom: y + height / 2 }
    case 'right':
      return { left: x - LIFT_PX - width, right: x - LIFT_PX, top: y - height / 2, bottom: y + height / 2 }
  }
}

/** The visible face of a label, without the shadow margin, grown by `grow` px. */
function faceOf(box: Box, margin: number, grow: number): Box {
  return {
    left: box.left + margin - grow,
    right: box.right - margin + grow,
    top: box.top + margin - grow,
    bottom: box.bottom - margin + grow,
  }
}

/** Points about every SAMPLE_PX along a route as drawn on screen, so a line crossing a label is found. */
function screenSamples(view: ScreenView, coords: readonly Position[]): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  let previous: { x: number; y: number } | null = null
  for (const coord of coords) {
    const point = view.project(coord)
    if (previous) {
      const steps = Math.floor(Math.hypot(point.x - previous.x, point.y - previous.y) / SAMPLE_PX)
      for (let step = 1; step <= steps; step++) {
        out.push({
          x: previous.x + ((point.x - previous.x) * step) / (steps + 1),
          y: previous.y + ((point.y - previous.y) * step) / (steps + 1),
        })
      }
    }
    out.push(point)
    previous = point
  }
  return out
}

const hasPoint = (box: Box, point: { x: number; y: number }): boolean =>
  point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom

const inside = (box: Box, area: Box): boolean =>
  box.left >= area.left && box.right <= area.right && box.top >= area.top && box.bottom <= area.bottom

const crosses = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

const overlaps = (a: Box, b: Box): boolean =>
  a.left < b.right + AIR_PX &&
  b.left < a.right + AIR_PX &&
  a.top < b.bottom + AIR_PX &&
  b.top < a.bottom + AIR_PX

function nearest(point: Position, candidates: Iterable<Position>): number {
  let best = Infinity
  for (const candidate of candidates) {
    best = Math.min(best, haversineMiles(point, candidate))
  }
  return best
}

function* sampled(routes: readonly Route[]): Generator<Position> {
  for (const route of routes) {
    const coords = route.geometry.coordinates
    for (let i = 0; i < coords.length; i += OTHER_STRIDE) {
      const point = coords[i]
      if (point) {
        yield point
      }
    }
  }
}

/** Route vertices cluster in cities and switchbacks, so spread candidates by distance, not by index. */
function pointAtFraction(coords: readonly Position[], miles: readonly number[], fraction: number) {
  const target = (miles[miles.length - 1] ?? 0) * fraction
  const index = miles.findIndex((m) => m >= target)
  return coords[index < 0 ? coords.length - 1 : index]
}

function headlineOf(route: Route): string {
  const level = route.risk_summary.max_level
  return level === 'low'
    ? LEVEL_LABEL.low
    : `${LEVEL_LABEL[level]} ${milesText(route.risk_summary.miles_by_level[level])} mi`
}

interface Spot {
  position: Position
  anchor: Anchor
  /** Miles to the nearest vertex of another route: how much a label here sits on its own line. */
  alone: number
  box: Box | null
  /** Weighted count of route samples under the label's face; the label's own route counts most. */
  covered: number
  outside: boolean
}

interface Choice {
  spots: Spot[]
  /** Labels that leave the visible area, plus pairs that cover each other. */
  clashes: number
  covered: number
  clearance: number
}

function judge(spots: Spot[]): Choice {
  let clashes = 0
  let covered = 0
  let clearance = 0
  spots.forEach((spot, i) => {
    clearance += spot.alone
    covered += spot.covered
    if (spot.outside) {
      clashes += 1
    }
    spots.slice(i + 1).forEach((other) => {
      clearance += Math.min(haversineMiles(spot.position, other.position), LABEL_CLEARANCE_MILES)
      if (spot.box && other.box && overlaps(spot.box, other.box)) {
        clashes += 1
      }
    })
  })
  return { spots, clashes, covered, clearance }
}

/**
 * One label per route, each on the spot where it is farthest from the other routes and from the other
 * labels, so a label sits on its own line. With a screen view, the choice first avoids labels that leave
 * the visible map or cover one another, because the map engine hides the lower-priority one of a
 * colliding pair; then labels that sit on a route line, their own above all; and each label may lie on
 * any side of its point. The selected route comes first, then rank, as the engine's priority. A label that
 * still has no place inside the visible map is left out rather than drawn partly off it.
 */
export function calloutAnchors(
  routes: readonly Route[],
  selectedId: string | null,
  view?: ScreenView,
): Callout[] {
  const ordered = [...routes].sort(
    (a, b) => Number(b.id === selectedId) - Number(a.id === selectedId) || a.rank - b.rank,
  )
  const texts = ordered.map((route) => ({
    headline: headlineOf(route),
    detail: `${formatDuration(route.trip_time_s)}${route.is_recommended ? ', Recommended' : ''}`,
  }))
  const pins = view
    ? view.pins.flatMap((pin) => {
        const { x, y } = view.project(pin)
        return PIN_FOOTPRINT.map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
      })
    : []
  const markers = view
    ? view.markers.flatMap((marker) => {
        const { x, y } = view.project(marker)
        return MARKER_FOOTPRINT.map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
      })
    : []
  const lines = view ? ordered.map((route) => screenSamples(view, route.geometry.coordinates)) : []
  const options: Spot[][] = ordered.map((route, i) => {
    const coords = route.geometry.coordinates
    const miles = cumulativeMiles(coords, route.distance_miles)
    const others = [...sampled(routes.filter((other) => other.id !== route.id))]
    const text = texts[i]
    const spots = CANDIDATE_FRACTIONS.flatMap((fraction) => {
      const position = pointAtFraction(coords, miles, fraction)
      if (!position || !text) {
        return []
      }
      const alone = nearest(position, others)
      return (view ? ANCHORS : ANCHORS.slice(0, 1)).map((anchor): Spot => {
        const box = view ? boxAt(view, position, anchor, text) : null
        if (!view || !box) {
          return { position, anchor, alone, box, covered: 0, outside: false }
        }
        const { margin } = view.size(text)
        const face = faceOf(box, margin, COVER_PX)
        const covered =
          lines.reduce(
            (sum, samples, other) =>
              sum +
              samples.filter((point) => hasPoint(face, point)).length * (other === i ? OWN_ROUTE_WEIGHT : 1),
            0,
          ) +
          [...pins, ...markers].filter((point) => hasPoint(face, point)).length * EVIDENCE_WEIGHT
        const shown = faceOf(box, margin, 0)
        const outside = !inside(shown, view.area) || view.blocked.some((control) => crosses(shown, control))
        return { position, anchor, alone, box, covered, outside }
      })
    })
    return view
      ? spots
          .sort((a, b) => Number(a.outside) - Number(b.outside) || a.covered - b.covered || b.alone - a.alone)
          .slice(0, KEPT_PER_ROUTE)
      : spots
  })
  if (options.some((spots) => spots.length === 0)) {
    return []
  }

  const better = (a: Choice, b: Choice): Choice => {
    if (a.clashes !== b.clashes) {
      return b.clashes < a.clashes ? b : a
    }
    if (a.covered !== b.covered) {
      return b.covered < a.covered ? b : a
    }
    return b.clearance > a.clearance ? b : a
  }
  const search = (index: number, chosen: Spot[]): Choice => {
    const spots = options[index]
    return spots ? spots.map((spot) => search(index + 1, [...chosen, spot])).reduce(better) : judge(chosen)
  }
  const picked = search(0, [])

  return ordered.flatMap((route, order) => {
    const spot = picked.spots[order]
    const text = texts[order]
    return spot && text && !spot.outside
      ? [
          {
            routeId: route.id,
            position: spot.position,
            anchor: spot.anchor,
            ...text,
            sortKey: order,
            selected: route.id === selectedId,
          },
        ]
      : []
  })
}
