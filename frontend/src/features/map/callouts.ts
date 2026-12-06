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

const CANDIDATE_FRACTIONS = [0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85]
const OTHER_STRIDE = 8
/** Beyond this distance from the labels already placed, a spot gains nothing more. */
const LABEL_CLEARANCE_MILES = 60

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

/**
 * One label per route, on the spot where it is farthest from the other routes and from the labels
 * already placed (the selected route first), so a label sits on its own line. The map engine still
 * decides at draw time whether it fits.
 */
export function calloutAnchors(routes: readonly Route[], selectedId: string | null): Callout[] {
  const ordered = [...routes].sort(
    (a, b) => Number(b.id === selectedId) - Number(a.id === selectedId) || a.rank - b.rank,
  )
  const placed: Position[] = []
  const anchors = ordered.flatMap((route, order) => {
    const coords = route.geometry.coordinates
    const miles = cumulativeMiles(coords, route.distance_miles)
    const others = [...sampled(routes.filter((other) => other.id !== route.id))]
    const scored = CANDIDATE_FRACTIONS.flatMap((fraction) => {
      const position = pointAtFraction(coords, miles, fraction)
      if (!position) {
        return []
      }
      const clearance = nearest(position, others) + Math.min(nearest(position, placed), LABEL_CLEARANCE_MILES)
      return [{ position, clearance }]
    }).sort((a, b) => b.clearance - a.clearance)
    const best = scored[0]
    if (!best) {
      return []
    }
    placed.push(best.position)
    return [
      {
        routeId: route.id,
        position: best.position,
        headline: headlineOf(route),
        detail: `${formatDuration(route.trip_time_s)}${route.is_recommended ? ', Recommended' : ''}`,
        sortKey: order,
        selected: route.id === selectedId,
      },
    ]
  })
  return anchors
}
