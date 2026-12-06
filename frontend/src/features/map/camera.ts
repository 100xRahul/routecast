import type { LngLatBoundsLike } from 'maplibre-gl'

import type { PlanResponse, Route } from '../../api/types'
import { shortPlace } from '../../lib/place'
import { textWidth } from './calloutImage'

const ENDPOINT_TEXT_PX = 13
// The pin, its offset and a margin to the screen edge.
const ENDPOINT_LABEL_GAP_PX = 36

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

/** Place names sit to the right of their pins, so the camera keeps room for the longest. */
export function endpointLabelRoom(plan: PlanResponse | null): number {
  if (!plan) {
    return 0
  }
  const widest = Math.max(
    ...[plan.inputs.origin.label, plan.inputs.destination.label].map((label) =>
      textWidth(shortPlace(label), 600, ENDPOINT_TEXT_PX),
    ),
  )
  return Math.ceil(widest) + ENDPOINT_LABEL_GAP_PX
}
