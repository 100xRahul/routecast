import type { Position, Route } from '../../api/types'
import { formatDuration, milesText } from '../../lib/format'
import { cumulativeMiles, haversineMiles } from '../../lib/geo'
import { LEVEL_LABEL } from '../../lib/risk'

export interface Callout {
  routeId: string
  position: Position
  headline: string
  detail: string
  /** Lower sorts first, so the engine keeps this label when two collide. */
  sortKey: number
  selected: boolean
}

const CANDIDATE_FRACTIONS = Array.from({ length: 17 }, (_, i) => 0.1 + i * 0.05)
/** The icon sits this far above its point, and labels keep this much air between them. */
const LIFT_PX = 2
const AIR_PX = 4
const OTHER_STRIDE = 8
/** Beyond this distance from the labels already placed, a spot gains nothing more. */
const LABEL_CLEARANCE_MILES = 60

export interface ScreenView {
  project: (position: Position) => { x: number; y: number }
  size: (text: Pick<Callout, 'headline' | 'detail'>) => { width: number; height: number }
  /** The part of the map the UI leaves visible. */
  area: { left: number; top: number; right: number; bottom: number }
}

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

function boxAbove(view: ScreenView, position: Position, text: Pick<Callout, 'headline' | 'detail'>): Box {
  const { x, y } = view.project(position)
  const { width, height } = view.size(text)
  return { left: x - width / 2, right: x + width / 2, bottom: y - LIFT_PX, top: y - LIFT_PX - height }
}

const inside = (box: Box, area: Box): boolean =>
  box.left >= area.left && box.right <= area.right && box.top >= area.top && box.bottom <= area.bottom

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
  /** Miles to the nearest vertex of another route: how much a label here sits on its own line. */
  alone: number
  box: Box | null
}

interface Choice {
  spots: Spot[]
  /** Labels that leave the visible area, plus pairs that cover each other. */
  clashes: number
  clearance: number
}

function judge(spots: Spot[], area: Box | undefined): Choice {
  let clashes = 0
  let clearance = 0
  spots.forEach((spot, i) => {
    clearance += spot.alone
    if (area && spot.box && !inside(spot.box, area)) {
      clashes += 1
    }
    spots.slice(i + 1).forEach((other) => {
      clearance += Math.min(haversineMiles(spot.position, other.position), LABEL_CLEARANCE_MILES)
      if (spot.box && other.box && overlaps(spot.box, other.box)) {
        clashes += 1
      }
    })
  })
  return { spots, clashes, clearance }
}

/**
 * One label per route, each on the spot where it is farthest from the other routes and from the other
 * labels, so a label sits on its own line. With a screen view, the choice first avoids labels that leave
 * the visible map or cover one another, because the map engine hides the lower-priority one of a
 * colliding pair. The selected route comes first, then rank, as the engine's priority.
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
  const options: Spot[][] = ordered.map((route, i) => {
    const coords = route.geometry.coordinates
    const miles = cumulativeMiles(coords, route.distance_miles)
    const others = [...sampled(routes.filter((other) => other.id !== route.id))]
    const text = texts[i]
    return CANDIDATE_FRACTIONS.flatMap((fraction) => {
      const position = pointAtFraction(coords, miles, fraction)
      if (!position || !text) {
        return []
      }
      return [
        { position, alone: nearest(position, others), box: view ? boxAbove(view, position, text) : null },
      ]
    })
  })
  if (options.some((spots) => spots.length === 0)) {
    return []
  }

  const better = (a: Choice, b: Choice): Choice =>
    b.clashes < a.clashes || (b.clashes === a.clashes && b.clearance > a.clearance) ? b : a
  const search = (index: number, chosen: Spot[]): Choice => {
    const spots = options[index]
    return spots
      ? spots.map((spot) => search(index + 1, [...chosen, spot])).reduce(better)
      : judge(chosen, view?.area)
  }
  const picked = search(0, [])

  return ordered.flatMap((route, order) => {
    const spot = picked.spots[order]
    const text = texts[order]
    return spot && text
      ? [
          {
            routeId: route.id,
            position: spot.position,
            ...text,
            sortKey: order,
            selected: route.id === selectedId,
          },
        ]
      : []
  })
}
