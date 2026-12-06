import type { Feature, FeatureCollection as Collection, GeoJsonProperties } from 'geojson'

import type { Position, Route } from '../../api/types'
import { riskColor } from '../../lib/risk'
import { splitRouteByWindows } from '../../lib/segments'
import type { Theme } from '../../lib/theme'

const collection = (features: Feature[]): Collection => ({ type: 'FeatureCollection', features })

export const emptyCollection = (): Collection => collection([])
const point = (id: number, coordinates: Position, properties: GeoJsonProperties): Feature => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates },
  properties: { id, ...properties },
})

export function routesCollection(routes: readonly Route[]): Collection {
  return collection(
    routes.map((route, id) => ({
      type: 'Feature',
      geometry: route.geometry,
      properties: { id, route_id: route.id },
    })),
  )
}

export function riskSegmentsCollection(route: Route, theme: Theme): Collection {
  const windows = route.checkpoints.map((cp) => ({
    startMile: cp.window_start_mile,
    endMile: cp.window_end_mile,
  }))
  return collection(
    splitRouteByWindows(route.geometry.coordinates, windows, route.distance_miles).map((segment) => {
      const level = route.checkpoints[segment.windowIndex]?.risk.level ?? 'low'
      return {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: segment.coordinates },
        properties: { id: segment.windowIndex, color: riskColor(level, theme) },
      }
    }),
  )
}

export function checkpointsCollection(route: Route, theme: Theme): Collection {
  return collection(
    route.checkpoints.map((cp) =>
      point(cp.index, [cp.lon, cp.lat], { color: riskColor(cp.risk.level, theme), index: cp.index }),
    ),
  )
}

export function restStopsCollection(route: Route): Collection {
  return collection(
    route.rest_stops.map((stop, index) =>
      point(index, [stop.lon, stop.lat], { icon: stop.type === 'rest' ? 'rest-night' : 'rest-break', index }),
    ),
  )
}

export function endpointsCollection(origin: Position, destination: Position): Collection {
  return collection([
    point(0, origin, { icon: 'pin-origin' }),
    point(1, destination, { icon: 'pin-destination' }),
  ])
}

export function trucksCollection(
  positions: readonly { routeId: string; position: Position; selected: boolean }[],
): Collection {
  return collection(
    positions.map((truck, id) =>
      point(id, truck.position, { route_id: truck.routeId, selected: truck.selected ? 1 : 0 }),
    ),
  )
}
