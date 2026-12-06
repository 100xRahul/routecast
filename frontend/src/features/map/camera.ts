import type { LngLatBoundsLike, Map as MapLibreMap, PaddingOptions } from 'maplibre-gl'

import type { PlanResponse, Position, Route } from '../../api/types'
import { shortPlace } from '../../lib/place'
import { textWidth } from './calloutImage'

const ENDPOINT_TEXT_PX = 13
const ESTIMATED_TEXT_PX = 12
// The pin, its offset and a margin to the screen edge.
const ENDPOINT_LABEL_GAP_PX = 36

export const ESTIMATED_LABEL = 'Estimated position'

export const CONTINENTAL_US: LngLatBoundsLike = [
  [-125, 24.5],
  [-66.9, 49.5],
]

export function routeBounds(route: Route): LngLatBoundsLike {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const [lon, lat] of route.geometry.coordinates) {
    west = Math.min(west, lon)
    east = Math.max(east, lon)
    south = Math.min(south, lat)
    north = Math.max(north, lat)
  }
  return [
    [west, south],
    [east, north],
  ]
}

/** Place names and the estimated-position label sit to the right of their markers, so the camera keeps room for the longest. */
export function endpointLabelRoom(plan: PlanResponse | null): number {
  if (!plan) {
    return 0
  }
  const widest = Math.max(
    ...[plan.inputs.origin.label, plan.inputs.destination.label].map((label) =>
      textWidth(shortPlace(label), 600, ENDPOINT_TEXT_PX),
    ),
    textWidth(ESTIMATED_LABEL, 400, ESTIMATED_TEXT_PX),
  )
  return Math.ceil(widest) + ENDPOINT_LABEL_GAP_PX
}

export function endpointPositions(plan: PlanResponse | null): Position[] {
  return plan
    ? [
        [plan.inputs.origin.lon, plan.inputs.origin.lat],
        [plan.inputs.destination.lon, plan.inputs.destination.lat],
      ]
    : []
}

const HIGH_INDEX = 2

/** The High and worse checkpoints of a route: evidence that nothing drawn over the map should hide. */
export function hazardPositions(route: Route | null): Position[] {
  return (route?.checkpoints ?? [])
    .filter((cp) => cp.risk.level_index >= HIGH_INDEX)
    .map((cp) => [cp.lon, cp.lat])
}

const FOCUS_MIN_ZOOM = 9

export function revealPoint(map: MapLibreMap, padding: PaddingOptions, lon: number, lat: number): void {
  const { x, y } = map.project([lon, lat])
  const { clientWidth: width, clientHeight: height } = map.getCanvas()
  const { left, right, top, bottom } = padding
  const visible =
    x >= (left ?? 0) && x <= width - (right ?? 0) && y >= (top ?? 0) && y <= height - (bottom ?? 0)
  if (!visible) {
    map.easeTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), FOCUS_MIN_ZOOM), padding, duration: 600 })
  }
}
