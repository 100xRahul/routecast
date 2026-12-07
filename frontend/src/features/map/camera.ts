import type { Map as MapLibreMap, PaddingOptions } from 'maplibre-gl'

import type { PlanResponse, Position, Route } from '../../api/types'
import { shortPlace } from '../../lib/place'
import { type Box, intersects, isInside } from './boxes'
import { type Extent, type Reach } from './fitPadding'
import { drawnTextWidth } from './textWidth'

const ENDPOINT_TEXT_PX = 13
// The endpoint layer wraps names at 12 em.
const ENDPOINT_WRAP_PX = 12 * ENDPOINT_TEXT_PX
const LINE_PX = 16
const ORIGIN_DOT_PX = 8
const PIN_HALF_WIDTH_PX = 10
const PIN_HEIGHT_PX = 32

/** Where a place name sits against its pin; they are tried in this order. */
export type NameSide = 'right' | 'left' | 'below' | 'above'
export const NAME_SIDES: readonly NameSide[] = ['right', 'left', 'below', 'above']
type Role = 'origin' | 'destination'
type TextAnchor = 'left' | 'right' | 'top' | 'bottom'

const TEXT_ANCHOR: Record<NameSide, TextAnchor> = {
  right: 'left',
  left: 'right',
  below: 'top',
  above: 'bottom',
}
// The text's anchor edge from the pin's point, in em. The origin is a dot centred on its point; the destination is
// a pin rising 32 px from its point, whose name sits beside its head, under its tip or above its head.
const NAME_OFFSET_EM: Record<Role, Record<NameSide, [number, number]>> = {
  origin: { right: [1.1, 0], left: [-1.1, 0], below: [0, 0.9], above: [0, -0.9] },
  destination: { right: [1.2, -0.9], left: [-1.2, -0.9], below: [0, 0.4], above: [0, -2.6] },
}

/** What the endpoint layer needs to draw a name on a side. */
export function nameLayout(role: Role, side: NameSide): { anchor: TextAnchor; offset: [number, number] } {
  return { anchor: TEXT_ANCHOR[side], offset: NAME_OFFSET_EM[role][side] }
}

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
  role: Role
  position: Position
  pin: Reach
  /** The place name's size in px. */
  name: { width: number; height: number }
}

function endpointGeometry(plan: PlanResponse): Endpoint[] {
  const { origin, destination } = plan.inputs
  const labelSize = (label: string) => {
    const width = drawnTextWidth(shortPlace(label), ENDPOINT_TEXT_PX)
    return { width: Math.min(width, ENDPOINT_WRAP_PX), height: Math.ceil(width / ENDPOINT_WRAP_PX) * LINE_PX }
  }
  return [
    {
      role: 'origin',
      position: [origin.lon, origin.lat],
      pin: { left: ORIGIN_DOT_PX, right: ORIGIN_DOT_PX, up: ORIGIN_DOT_PX, down: ORIGIN_DOT_PX },
      name: labelSize(origin.label),
    },
    {
      role: 'destination',
      position: [destination.lon, destination.lat],
      pin: { left: PIN_HALF_WIDTH_PX, right: PIN_HALF_WIDTH_PX, up: PIN_HEIGHT_PX, down: 0 },
      name: labelSize(destination.label),
    },
  ]
}

/** The name's rectangle from its pin's point, as the endpoint layer lays it out for the side. */
function nameBox({ role, name }: Endpoint, side: NameSide): Box {
  const { anchor, offset } = nameLayout(role, side)
  const x = offset[0] * ENDPOINT_TEXT_PX
  const y = offset[1] * ENDPOINT_TEXT_PX
  switch (anchor) {
    case 'left':
      return { left: x, right: x + name.width, top: y - name.height / 2, bottom: y + name.height / 2 }
    case 'right':
      return { left: x - name.width, right: x, top: y - name.height / 2, bottom: y + name.height / 2 }
    case 'top':
      return { left: x - name.width / 2, right: x + name.width / 2, top: y, bottom: y + name.height }
    case 'bottom':
      return { left: x - name.width / 2, right: x + name.width / 2, top: y - name.height, bottom: y }
  }
}

/** How far each endpoint's marker, and the marker with its place name, reach from the point; neither changes with zoom. */
export function endpointExtents(plan: PlanResponse): Extent[] {
  return endpointGeometry(plan).map((endpoint) => {
    const { position, pin } = endpoint
    const name = nameBox(endpoint, 'right')
    return {
      position,
      pin,
      // A negative side is room kept between the point and the name.
      named: {
        left: Math.max(pin.left, -name.left),
        right: Math.max(pin.right, name.right),
        up: Math.max(pin.up, -name.top),
        down: Math.max(pin.down, name.bottom),
      },
    }
  })
}

const reachBox = ({ x, y }: { x: number; y: number }, reach: Reach): Box => ({
  left: x - reach.left,
  right: x + reach.right,
  top: y - reach.up,
  bottom: y + reach.down,
})

/** Screen boxes of the endpoints' markers and of their place name on each side, given where the map projects the points. */
export function endpointBoxes(
  plan: PlanResponse,
  project: (position: Position) => { x: number; y: number },
): { pins: Box[]; names: Record<NameSide, Box>[] } {
  const geometry = endpointGeometry(plan)
  return {
    pins: geometry.map(({ position, pin }) => reachBox(project(position), pin)),
    names: geometry.map((endpoint) => {
      const { x, y } = project(endpoint.position)
      const at = (side: NameSide): Box => {
        const box = nameBox(endpoint, side)
        return { left: x + box.left, right: x + box.right, top: y + box.top, bottom: y + box.bottom }
      }
      return { right: at('right'), left: at('left'), below: at('below'), above: at('above') }
    }),
  }
}

/**
 * The first side of each pin where its place name lies whole inside the visible map, clear of the controls, of
 * the other pin and of the other name; null where no side does, so the name is dropped and the pin stays.
 */
export function chooseNameSides(
  names: readonly Record<NameSide, Box>[],
  pins: readonly Box[],
  area: Box,
  controls: readonly Box[],
): (NameSide | null)[] {
  const taken: Box[] = []
  return names.map((sides, i) => {
    const blocked = [...controls, ...pins.filter((_, j) => j !== i), ...taken]
    const side = NAME_SIDES.find(
      (s) => isInside(sides[s], area) && !blocked.some((b) => intersects(sides[s], b)),
    )
    if (side) {
      taken.push(sides[side])
    }
    return side ?? null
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
