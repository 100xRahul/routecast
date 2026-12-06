import type { Position, Route } from '../../api/types'
import { formatDuration, milesText } from '../../lib/format'
import { haversineMiles } from '../../lib/geo'
import { LEVEL_LABEL } from '../../lib/risk'

export interface Callout {
  routeId: string
  position: Position
  text: string
  /** Lower sorts first, so the engine keeps this label when it has to drop one. */
  sortKey: number
  selected: boolean
}

const CANDIDATE_FRACTIONS = [0.12, 0.25, 0.4, 0.55, 0.7, 0.85]
const PER_ROUTE = 2
const OTHER_STRIDE = 8

function separation(point: Position, others: readonly Route[]): number {
  let nearest = Infinity
  for (const other of others) {
    const coords = other.geometry.coordinates
    for (let i = 0; i < coords.length; i += OTHER_STRIDE) {
      const candidate = coords[i]
      if (candidate) {
        nearest = Math.min(nearest, haversineMiles(point, candidate))
      }
    }
  }
  return nearest
}

function exposureText(route: Route): string {
  const level = route.risk_summary.max_level
  const miles = route.risk_summary.miles_by_level[level]
  return level === 'low' ? LEVEL_LABEL.low : `${LEVEL_LABEL[level]} ${milesText(miles)} mi`
}

function cumulativeMiles(coords: readonly Position[]): number[] {
  const miles = [0]
  for (let i = 1; i < coords.length; i++) {
    const from = coords[i - 1]
    const to = coords[i]
    miles.push((miles[i - 1] ?? 0) + (from && to ? haversineMiles(from, to) : 0))
  }
  return miles
}

/** Route vertices cluster in cities and switchbacks, so spread candidates by distance, not by index. */
function pointAtFraction(coords: readonly Position[], miles: readonly number[], fraction: number) {
  const target = (miles[miles.length - 1] ?? 0) * fraction
  const index = miles.findIndex((m) => m >= target)
  return coords[index < 0 ? coords.length - 1 : index]
}

/**
 * Candidate label spots on each route where it is farthest from the others, so a label sits on
 * its own line rather than where lines overlap. The map engine then drops what does not fit.
 */
export function calloutAnchors(routes: readonly Route[], selectedId: string | null): Callout[] {
  return routes.flatMap((route) => {
    const coords = route.geometry.coordinates
    const others = routes.filter((other) => other.id !== route.id)
    const miles = cumulativeMiles(coords)
    const text = `${route.id}  ${exposureText(route)}\n${formatDuration(route.trip_time_s)}${route.is_recommended ? ', Recommended' : ''}`
    const priority = route.id === selectedId ? 0 : route.rank
    return CANDIDATE_FRACTIONS.flatMap((fraction) => {
      const position = pointAtFraction(coords, miles, fraction)
      return position ? [{ position, score: separation(position, others) }] : []
    })
      .sort((a, b) => b.score - a.score)
      .slice(0, PER_ROUTE)
      .map(({ position }, rank) => ({
        routeId: route.id,
        position,
        text,
        sortKey: priority * 10 + rank,
        selected: route.id === selectedId,
      }))
  })
}
