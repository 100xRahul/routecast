import type { FeatureCollection } from 'geojson'
import type { ExpressionSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl'

import type { Theme } from '../../lib/theme'
import { MAP_COLORS } from './mapTheme'

export const SRC = {
  routes: 'routes',
  riskSegments: 'risk-segments',
  checkpoints: 'checkpoints',
  restStops: 'rest-stops',
  endpoints: 'endpoints',
  trucks: 'trucks',
} as const

export const LAYER = {
  routesHit: 'routes-hit',
  checkpoints: 'checkpoints',
} as const

const empty: FeatureCollection = { type: 'FeatureCollection', features: [] }
const state = (key: string): ExpressionSpecification => ['boolean', ['feature-state', key], false]
const zoomScaled = (low: number, high: number): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['zoom'],
  4,
  low,
  12,
  high,
]

const levelColor: ExpressionSpecification = ['get', 'color']

export function addMapLayers(map: MapLibreMap, theme: Theme): void {
  const colors = MAP_COLORS[theme]
  for (const id of Object.values(SRC)) {
    map.addSource(id, { type: 'geojson', data: empty, promoteId: 'id' })
  }
  const line = { 'line-cap': 'round', 'line-join': 'round' } as const

  map.addLayer({
    id: 'routes-casing',
    type: 'line',
    source: SRC.routes,
    layout: line,
    paint: {
      'line-color': colors.alternateCasing,
      'line-width': ['case', state('hover'), 9, 7],
      'line-opacity': ['case', state('selected'), 0, 0.9],
    },
  })
  map.addLayer({
    id: 'routes-line',
    type: 'line',
    source: SRC.routes,
    layout: line,
    paint: {
      'line-color': ['case', state('hover'), colors.alternateHover, colors.alternate],
      'line-width': ['case', state('hover'), 5, 4],
      'line-opacity': ['case', state('selected'), 0, 1],
    },
  })
  map.addLayer({
    id: LAYER.routesHit,
    type: 'line',
    source: SRC.routes,
    layout: line,
    paint: { 'line-color': '#000000', 'line-width': 16, 'line-opacity': 0 },
  })
  map.addLayer({
    id: 'risk-outline',
    type: 'line',
    source: SRC.riskSegments,
    layout: line,
    paint: { 'line-color': colors.routeCasing, 'line-width': 9, 'line-opacity': 0.9 },
  })
  map.addLayer({
    id: 'risk-casing',
    type: 'line',
    source: SRC.riskSegments,
    layout: line,
    paint: { 'line-color': colors.markerStroke, 'line-width': 7 },
  })
  map.addLayer({
    id: 'risk-line',
    type: 'line',
    source: SRC.riskSegments,
    layout: { 'line-cap': 'butt', 'line-join': 'round' },
    paint: { 'line-color': levelColor, 'line-width': 5 },
  })
  map.addLayer({
    id: LAYER.checkpoints,
    type: 'circle',
    source: SRC.checkpoints,
    paint: {
      'circle-color': levelColor,
      'circle-radius': [
        'interpolate',
        ['linear'],
        ['zoom'],
        4,
        ['case', state('hover'), 8, 3.5],
        12,
        ['case', state('hover'), 10, 6.5],
      ],
      'circle-stroke-color': '#FFFFFF',
      'circle-stroke-width': ['case', state('hover'), 3, 2],
    },
  })
  map.addLayer({
    id: 'rest-stops',
    type: 'symbol',
    source: SRC.restStops,
    layout: { 'icon-image': ['get', 'icon'], 'icon-size': zoomScaled(0.8, 1.1), 'icon-allow-overlap': true },
  })
  map.addLayer({
    id: 'endpoints',
    type: 'symbol',
    source: SRC.endpoints,
    layout: { 'icon-image': ['get', 'icon'], 'icon-size': 1, 'icon-allow-overlap': true },
  })
  map.addLayer({
    id: 'trucks-other',
    type: 'circle',
    source: SRC.trucks,
    filter: ['==', ['get', 'selected'], 0],
    paint: {
      'circle-color': colors.alternate,
      'circle-radius': 6,
      'circle-stroke-color': '#FFFFFF',
      'circle-stroke-width': 2,
    },
  })
  map.addLayer({
    id: 'trucks-selected',
    type: 'symbol',
    source: SRC.trucks,
    filter: ['==', ['get', 'selected'], 1],
    layout: { 'icon-image': 'truck', 'icon-size': 1.1, 'icon-allow-overlap': true },
  })
}

export function setGeoJson(map: MapLibreMap, sourceId: string, data: FeatureCollection): void {
  const source = map.getSource<GeoJSONSource>(sourceId)
  if (!source) {
    throw new Error(`Map source ${sourceId} is not registered`)
  }
  source.setData(data)
}
