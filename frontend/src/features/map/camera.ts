import type { Map as MapLibreMap, PaddingOptions } from 'maplibre-gl'

import type { PlanResponse, Position, Route } from '../../api/types'
import { shortPlace } from '../../lib/place'
import { textWidth } from './calloutImage'
import type { Extent } from './fitPadding'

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

export const CONTINENTAL_US: [Position, Position] = [
  [-125, 24.5],
  [-66.9, 49.5],
]

/** The box around every route's geometry; the corridor bounds add a weather margin the camera should not frame. */
export function routesBounds(routes: Route[]): [Position, Position] {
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

/** How far each endpoint's marker and its place name reach from the point, which does not change with zoom. */
export function endpointExtents(plan: PlanResponse): Extent[] {
  const { origin, destination } = plan.inputs
  const labelSize = (label: string) => {
    const width = textWidth(shortPlace(label), 600, ENDPOINT_TEXT_PX)
    return { width: Math.min(width, ENDPOINT_WRAP_PX), height: Math.ceil(width / ENDPOINT_WRAP_PX) * LINE_PX }
  }
  const originLabel = labelSize(origin.label)
  const destinationLabel = labelSize(destination.label)
  return [
    {
      position: [origin.lon, origin.lat],
      left: ORIGIN_DOT_PX,
      right: ORIGIN_LABEL_OFFSET_PX + originLabel.width,
      up: Math.max(ORIGIN_DOT_PX, originLabel.height / 2),
      down: Math.max(ORIGIN_DOT_PX, originLabel.height / 2),
    },
    {
      position: [destination.lon, destination.lat],
      left: PIN_HALF_WIDTH_PX,
      right: DESTINATION_LABEL_OFFSET_PX + destinationLabel.width,
      up: Math.max(PIN_HEIGHT_PX, DESTINATION_LABEL_RISE_PX + destinationLabel.height / 2),
      down: Math.max(0, destinationLabel.height / 2 - DESTINATION_LABEL_RISE_PX),
    },
  ]
}

/** Screen boxes of the endpoints' markers and names, given where the map projects the points. */
export function endpointBoxes(
  plan: PlanResponse,
  project: (position: Position) => { x: number; y: number },
): Box[] {
  return endpointExtents(plan).map(({ position, left, right, up, down }) => {
    const { x, y } = project(position)
    return { left: x - left, top: y - up, right: x + right, bottom: y + down }
  })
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
