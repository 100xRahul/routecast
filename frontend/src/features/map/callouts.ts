import type { Position, Route } from '../../api/types'
import { formatDuration, milesText } from '../../lib/format'
import { cumulativeMiles, haversineMiles } from '../../lib/geo'
import { LEVEL_LABEL } from '../../lib/risk'
import type { Box } from './boxes'
import {
  type Anchor,
  boxAt,
  type Callout,
  faceOf,
  hasPoint,
  leaves,
  overlaps,
  screenSamples,
  type ScreenView,
} from './calloutBoxes'

const CANDIDATE_FRACTIONS = Array.from({ length: 17 }, (_, i) => 0.1 + i * 0.05)
const ANCHORS: readonly Anchor[] = ['bottom', 'top', 'left', 'right']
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

function textOf(route: Route): Pick<Callout, 'headline' | 'detail'> {
  return {
    headline: headlineOf(route),
    detail: `${formatDuration(route.trip_time_s)}${route.is_recommended ? ', Recommended' : ''}`,
  }
}

interface Spot {
  position: Position
  anchor: Anchor
  /** Miles to the nearest vertex of another route: how much a label here sits on its own line. */
  alone: number
  box: Box | null
  /** Weighted count of route samples under the label's face; the label's own route counts most. */
  covered: number
}

interface Choice {
  spots: Spot[]
  covered: number
  clearance: number
}

function judge(spots: Spot[]): Choice {
  let covered = 0
  let clearance = 0
  spots.forEach((spot, i) => {
    clearance += spot.alone
    covered += spot.covered
    spots.slice(i + 1).forEach((other) => {
      clearance += Math.min(haversineMiles(spot.position, other.position), LABEL_CLEARANCE_MILES)
    })
  })
  return { spots, covered, clearance }
}

const better = (a: Choice, b: Choice): Choice => {
  if (a.covered !== b.covered) {
    return b.covered < a.covered ? b : a
  }
  return b.clearance > a.clearance ? b : a
}

/** The best set with one spot from each list and no two labels touching, or null when no such set exists. */
function bestSet(options: readonly Spot[][], chosen: Spot[] = []): Choice | null {
  const spots = options[chosen.length]
  if (!spots) {
    return judge(chosen)
  }
  let best: Choice | null = null
  for (const spot of spots) {
    const { box } = spot
    if (box && chosen.some((other) => other.box && overlaps(box, other.box))) {
      continue
    }
    const found = bestSet(options, [...chosen, spot])
    if (found) {
      best = best ? better(best, found) : found
    }
  }
  return best
}

/**
 * Labels on routes, in priority order: the selected route's, then rank 1's, then the rest by rank. A label is
 * never drawn while one of higher priority is missing, so the choice is the longest run from the top that has a
 * place for each of its labels at once. Each label sits where it is farthest from the other routes and from the
 * other labels, and each may lie on any side of its point. With a screen view a place is inside the visible map,
 * off the map controls and the drawn place names and clear of the other labels, and lines under a label (its own
 * above all) count against it. The selected route's label takes its compact one-line form when the full one has
 * no place, and no label at all when even that has none.
 */
export function calloutAnchors(
  routes: readonly Route[],
  selectedId: string | null,
  view?: ScreenView,
): Callout[] {
  const ordered = [...routes].sort(
    (a, b) => Number(b.id === selectedId) - Number(a.id === selectedId) || a.rank - b.rank,
  )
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

  const spotsFor = (index: number, text: Pick<Callout, 'headline' | 'detail'>): Spot[] => {
    const route = ordered[index]
    if (!route) {
      return []
    }
    const coords = route.geometry.coordinates
    const miles = cumulativeMiles(coords, route.distance_miles)
    const others = [...sampled(routes.filter((other) => other.id !== route.id))]
    const spots = CANDIDATE_FRACTIONS.flatMap((fraction) => {
      const position = pointAtFraction(coords, miles, fraction)
      if (!position) {
        return []
      }
      const alone = nearest(position, others)
      return (view ? ANCHORS : ANCHORS.slice(0, 1)).flatMap((anchor): Spot[] => {
        if (!view) {
          return [{ position, anchor, alone, box: null, covered: 0 }]
        }
        const box = boxAt(view, position, anchor, text)
        if (leaves(box, view)) {
          return []
        }
        const face = faceOf(box)
        const covered =
          lines.reduce(
            (sum, samples, other) =>
              sum +
              samples.filter((point) => hasPoint(face, point)).length *
                (other === index ? OWN_ROUTE_WEIGHT : 1),
            0,
          ) +
          [...pins, ...markers].filter((point) => hasPoint(face, point)).length * EVIDENCE_WEIGHT
        return [{ position, anchor, alone, box, covered }]
      })
    })
    return view
      ? spots.sort((a, b) => a.covered - b.covered || b.alone - a.alone).slice(0, KEPT_PER_ROUTE)
      : spots
  }

  const first = ordered[0]
  if (!first) {
    return []
  }
  const full = textOf(first)
  let selectedText = full
  let selectedSpots = spotsFor(0, full)
  if (selectedSpots.length === 0) {
    selectedText = { headline: full.headline, detail: null }
    selectedSpots = spotsFor(0, selectedText)
  }
  const rest = ordered.slice(1).map((route, i) => spotsFor(i + 1, textOf(route)))
  for (let count = rest.length; count >= 0; count--) {
    const picked = bestSet([selectedSpots, ...rest.slice(0, count)])
    if (picked) {
      return picked.spots.flatMap((spot, i): Callout[] => {
        const route = ordered[i]
        return route
          ? [
              {
                routeId: route.id,
                position: spot.position,
                anchor: spot.anchor,
                ...(i === 0 ? selectedText : textOf(route)),
                selected: route.id === selectedId,
              },
            ]
          : []
      })
    }
  }
  return []
}
