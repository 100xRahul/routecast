import type { LngLatBoundsLike, Map as MapLibreMap, PaddingOptions } from 'maplibre-gl'

import type { PlanResponse, Position, Route } from '../../api/types'
import { shortPlace } from '../../lib/place'
import { textWidth } from './calloutImage'

const ENDPOINT_TEXT_PX = 13
// The endpoint layer wraps names at 12 em.
const ENDPOINT_WRAP_PX = 12 * ENDPOINT_TEXT_PX
const LINE_PX = 16
const ORIGIN_DOT_PX = 8
const PIN_HALF_WIDTH_PX = 10
const PIN_HEIGHT_PX = 32
// The label's offset from its pin in the endpoint layer: 1.1 em right for the origin, 1.2 em right and 0.9 em up for the destination.
const ORIGIN_LABEL_OFFSET_PX = 1.1 * ENDPOINT_TEXT_PX
const DESTINATION_LABEL_OFFSET_PX = 1.2 * ENDPOINT_TEXT_PX
const DESTINATION_LABEL_RISE_PX = 0.9 * ENDPOINT_TEXT_PX

export const ESTIMATED_LABEL = 'Estimated position'
const ESTIMATED_TEXT_PX = 12
// The label's offset from its marker in the truck layer: 1.1 em right.
const ESTIMATED_OFFSET_PX = 1.1 * ESTIMATED_TEXT_PX

export const CONTINENTAL_US: LngLatBoundsLike = [
  [-125, 24.5],
  [-66.9, 49.5],
]

/** The box around every route's geometry; the corridor bounds add a weather margin the camera should not frame. */
export function routesBounds(routes: Route[]): LngLatBoundsLike {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const route of routes) {
    for (const [lon, lat] of route.geometry.coordinates) {
      west = Math.min(west, lon)
      east = Math.max(east, lon)
      south = Math.min(south, lat)
      north = Math.max(north, lat)
    }
  }
  return [
    [west, south],
    [east, north],
  ]
}

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** Screen boxes of each endpoint's marker and its place name, given where the map projects the points. */
export function endpointBoxes(
  plan: PlanResponse,
  project: (lonLat: [number, number]) => { x: number; y: number },
): Box[] {
  const { origin, destination } = plan.inputs
  const labelSize = (label: string) => {
    const width = textWidth(shortPlace(label), 600, ENDPOINT_TEXT_PX)
    return { width: Math.min(width, ENDPOINT_WRAP_PX), height: Math.ceil(width / ENDPOINT_WRAP_PX) * LINE_PX }
  }
  // The truck starts on the origin, where its label reaches right of the marker.
  const estimatedReach = ESTIMATED_OFFSET_PX + textWidth(ESTIMATED_LABEL, 400, ESTIMATED_TEXT_PX)
  const from = project([origin.lon, origin.lat])
  const to = project([destination.lon, destination.lat])
  const originLabel = labelSize(origin.label)
  const destinationLabel = labelSize(destination.label)
  const labelLeft = to.x + DESTINATION_LABEL_OFFSET_PX
  const labelMiddle = to.y - DESTINATION_LABEL_RISE_PX
  return [
    {
      left: from.x - ORIGIN_DOT_PX,
      top: from.y - Math.max(ORIGIN_DOT_PX, originLabel.height / 2),
      right: Math.max(from.x + ORIGIN_LABEL_OFFSET_PX + originLabel.width, from.x + estimatedReach),
      bottom: from.y + Math.max(ORIGIN_DOT_PX, originLabel.height / 2),
    },
    {
      left: to.x - PIN_HALF_WIDTH_PX,
      top: Math.min(to.y - PIN_HEIGHT_PX, labelMiddle - destinationLabel.height / 2),
      right: labelLeft + destinationLabel.width,
      bottom: Math.max(to.y, labelMiddle + destinationLabel.height / 2),
    },
  ]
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
    map.easeTo({
      center: [lon, lat],
      zoom: Math.max(map.getZoom(), FOCUS_MIN_ZOOM),
      padding,
      duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600,
    })
  }
}
