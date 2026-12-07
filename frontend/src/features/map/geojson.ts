import type { Feature, FeatureCollection as Collection, GeoJsonProperties } from 'geojson'

import type { PlanResponse, Position, Route } from '../../api/types'
import { shortPlace } from '../../lib/place'
import { riskColor } from '../../lib/risk'
import { splitRouteByWindows } from '../../lib/segments'
import type { Theme } from '../../lib/theme'
import { calloutImageName } from './calloutImage'
import type { Callout } from './callouts'
import { ICON } from './icons'

const collection = (features: Feature[]): Collection => ({ type: 'FeatureCollection', features })

export const emptyCollection = (): Collection => collection([])
const point = (id: number, coordinates: Position, properties: GeoJsonProperties): Feature => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates },
  properties: { id, ...properties },
})

const SEVERE_INDEX = 3
const SEGMENT_ID_STRIDE = 1000

export function routesCollection(routes: readonly Route[]): Collection {
  return collection(
    routes.map((route, id) => ({
      type: 'Feature',
      geometry: route.geometry,
      properties: { id, route_id: route.id },
    })),
  )
}

/** Every route coloured by risk per checkpoint window; only the selected route draws at full weight. */
export function riskSegmentsCollection(
  routes: readonly Route[],
  selectedId: string | null,
  theme: Theme,
): Collection {
  return collection(
    routes.flatMap((route, routeIndex) => {
      const windows = route.checkpoints.map((cp) => ({
        startMile: cp.window_start_mile,
        endMile: cp.window_end_mile,
      }))
      return splitRouteByWindows(route.geometry.coordinates, windows, route.distance_miles).map(
        (segment): Feature => {
          const level = route.checkpoints[segment.windowIndex]?.risk.level ?? 'low'
          return {
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: segment.coordinates },
            properties: {
              id: routeIndex * SEGMENT_ID_STRIDE + segment.windowIndex,
              route_id: route.id,
              selected: route.id === selectedId ? 1 : 0,
              color: riskColor(level, theme),
              no_travel: level === 'no_travel' ? 1 : 0,
            },
          }
        },
      )
    }),
  )
}

/** Low through High, drawn as single markers; Severe and No Travel go to a clustered source. */
export function checkpointsCollections(route: Route): { calm: Collection; hot: Collection } {
  const hot: Feature[] = []
  const calm: Feature[] = []
  for (const cp of route.checkpoints) {
    const { level, level_index } = cp.risk
    const feature = point(cp.index, [cp.lon, cp.lat], {
      icon: ICON.risk(level),
      index: cp.index,
      level_index,
      is_hot: level_index >= SEVERE_INDEX ? 1 : 0,
    })
    ;(level_index >= SEVERE_INDEX ? hot : calm).push(feature)
  }
  return { calm: collection(calm), hot: collection(hot) }
}

/** One point, so the selection ring shows whether or not the checkpoint is inside a cluster. */
export function selectedCheckpointCollection(route: Route | null, index: number | null): Collection {
  const checkpoint = route && index !== null ? route.checkpoints[index] : undefined
  return collection(checkpoint ? [point(0, [checkpoint.lon, checkpoint.lat], {})] : [])
}

export function restStopsCollection(route: Route): Collection {
  return collection(
    route.rest_stops.map((stop, index) =>
      point(index, [stop.lon, stop.lat], { index, badge: stop.type === 'rest' ? '10h' : '30m' }),
    ),
  )
}

/** The two pins; a name whose entry in `named` is false is left off, because it would not fit in the visible map. */
export function endpointsCollection(plan: PlanResponse, named: readonly boolean[]): Collection {
  const { origin, destination } = plan.inputs
  return collection([
    point(0, [origin.lon, origin.lat], {
      icon: ICON.origin,
      name: named[0] ? shortPlace(origin.label) : '',
      anchor: 'center',
      side: 'origin',
    }),
    point(1, [destination.lon, destination.lat], {
      icon: ICON.destination,
      name: named[1] ? shortPlace(destination.label) : '',
      anchor: 'bottom',
      side: 'destination',
    }),
  ])
}

export function calloutsCollection(callouts: readonly Callout[], theme: Theme): Collection {
  return collection(
    callouts.map((callout, id) =>
      point(id, callout.position, {
        route_id: callout.routeId,
        sort_key: callout.sortKey,
        anchor: callout.anchor,
        icon: calloutImageName(callout, theme),
      }),
    ),
  )
}
