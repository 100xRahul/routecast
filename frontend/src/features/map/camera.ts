import type { Map as MapLibreMap, PaddingOptions } from 'maplibre-gl'

import type { PlanResponse, Position, Route } from '../../api/types'
import { shortPlace } from '../../lib/place'
import { type Box } from './boxes'
import { type Extent, type Reach } from './fitPadding'
import { textWidth } from './textWidth'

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

interface Endpoint {
  position: Position
  pin: Reach
  /** Where the place name is drawn, from the point; a negative side is room kept between the point and the name. */
  name: Reach
}

function endpointGeometry(plan: PlanResponse): Endpoint[] {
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
      pin: { left: ORIGIN_DOT_PX, right: ORIGIN_DOT_PX, up: ORIGIN_DOT_PX, down: ORIGIN_DOT_PX },
      name: {
        left: -ORIGIN_LABEL_OFFSET_PX,
        right: ORIGIN_LABEL_OFFSET_PX + originLabel.width,
        up: originLabel.height / 2,
        down: originLabel.height / 2,
      },
    },
    {
      position: [destination.lon, destination.lat],
      pin: { left: PIN_HALF_WIDTH_PX, right: PIN_HALF_WIDTH_PX, up: PIN_HEIGHT_PX, down: 0 },
      name: {
        left: -DESTINATION_LABEL_OFFSET_PX,
        right: DESTINATION_LABEL_OFFSET_PX + destinationLabel.width,
        up: DESTINATION_LABEL_RISE_PX + destinationLabel.height / 2,
        down: destinationLabel.height / 2 - DESTINATION_LABEL_RISE_PX,
      },
    },
  ]
}

/** How far each endpoint's marker, and the marker with its place name, reach from the point; neither changes with zoom. */
export function endpointExtents(plan: PlanResponse): Extent[] {
  return endpointGeometry(plan).map(({ position, pin, name }) => ({
    position,
    pin,
    named: {
      left: Math.max(pin.left, name.left),
      right: Math.max(pin.right, name.right),
      up: Math.max(pin.up, name.up),
      down: Math.max(pin.down, name.down),
    },
  }))
}

const reachBox = ({ x, y }: { x: number; y: number }, reach: Reach): Box => ({
  left: x - reach.left,
  right: x + reach.right,
  top: y - reach.up,
  bottom: y + reach.down,
})

/** Screen boxes of the endpoints' markers and of their place names, given where the map projects the points. */
export function endpointBoxes(
  plan: PlanResponse,
  project: (position: Position) => { x: number; y: number },
): { pins: Box[]; names: Box[] } {
  const geometry = endpointGeometry(plan)
  return {
    pins: geometry.map(({ position, pin }) => reachBox(project(position), pin)),
    names: geometry.map(({ position, name }) => reachBox(project(position), name)),
  }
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
