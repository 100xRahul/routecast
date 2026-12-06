import type { FeatureCollection } from 'geojson'
import type {
  DataDrivenPropertyValueSpecification,
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
} from 'maplibre-gl'

import type { Theme } from '../../lib/theme'
import { LIFT_PX } from './callouts'
import { ESTIMATED_LABEL } from './camera'
import { glyphSize, markerLayer } from './glyphs'
import { ICON } from './icons'
import { MAP_COLORS } from './mapTheme'

export const SRC = {
  routes: 'routes',
  riskSegments: 'risk-segments',
  checkpoints: 'checkpoints',
  hot: 'checkpoints-hot',
  selected: 'checkpoint-selected',
  restStops: 'rest-stops',
  endpoints: 'endpoints',
  callouts: 'callouts',
  truck: 'truck',
} as const

export const LAYER = {
  routesHit: 'routes-hit',
  calloutLabels: 'callouts',
  checkpointMarkers: ['checkpoints-low', 'checkpoints-moderate', 'checkpoints-high', 'hot-points'],
  checkpointHover: ['checkpoints-hover', 'hot-hover'],
  clusters: 'hot-clusters',
  stops: 'rest-stops',
  truck: 'truck',
} as const

const empty: FeatureCollection = { type: 'FeatureCollection', features: [] }
const state = (key: string): ExpressionSpecification => ['boolean', ['feature-state', key], false]
const zoomSize = (low: number, high: number): DataDrivenPropertyValueSpecification<number> => [
  'interpolate',
  ['linear'],
  ['zoom'],
  4,
  low,
  12,
  high,
]
const FONT_REGULAR = ['Noto Sans Regular']
const FONT_BOLD = ['Noto Sans Bold']
const CLUSTER_RADIUS_PX = 28
const SELECTION_RING_PX = 12
const HOT_NO_TRAVEL = 4
const CLUSTER_MAX_ZOOM = 11

function addSources(map: MapLibreMap) {
  for (const id of Object.values(SRC)) {
    const cluster =
      id === SRC.hot
        ? {
            cluster: true,
            clusterRadius: CLUSTER_RADIUS_PX,
            clusterMaxZoom: CLUSTER_MAX_ZOOM,
            clusterProperties: { worst: ['max', ['get', 'level_index']] },
          }
        : {}
    map.addSource(id, { type: 'geojson', data: empty, promoteId: 'id', ...cluster })
  }
}

function addRouteLines(map: MapLibreMap, theme: Theme) {
  const colors = MAP_COLORS[theme]
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const
  const coarse = window.matchMedia('(pointer: coarse)').matches
  map.addLayer({
    id: 'routes-hover',
    type: 'line',
    source: SRC.routes,
    layout: round,
    paint: {
      'line-color': colors.marker,
      'line-width': 12,
      'line-opacity': ['case', state('hover'), 0.18, 0],
    },
  })
  map.addLayer({
    id: 'alt-casing',
    type: 'line',
    source: SRC.riskSegments,
    filter: ['==', ['get', 'selected'], 0],
    layout: round,
    paint: { 'line-color': colors.alternateCasing, 'line-width': 5, 'line-opacity': 0.65 },
  })
  map.addLayer({
    id: 'alt-line',
    type: 'line',
    source: SRC.riskSegments,
    filter: ['==', ['get', 'selected'], 0],
    layout: { 'line-cap': 'butt', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.65 },
  })
  map.addLayer({
    id: LAYER.routesHit,
    type: 'line',
    source: SRC.routes,
    layout: round,
    paint: { 'line-color': '#000000', 'line-width': coarse ? 32 : 24, 'line-opacity': 0 },
  })
  map.addLayer({
    id: 'sel-casing',
    type: 'line',
    source: SRC.riskSegments,
    filter: ['==', ['get', 'selected'], 1],
    layout: round,
    paint: { 'line-color': colors.routeCasing, 'line-width': 8.5 },
  })
  map.addLayer({
    id: 'sel-line',
    type: 'line',
    source: SRC.riskSegments,
    filter: ['all', ['==', ['get', 'selected'], 1], ['==', ['get', 'no_travel'], 0]],
    layout: { 'line-cap': 'butt', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': 6 },
  })
  map.addLayer({
    id: 'sel-line-no-travel',
    type: 'line',
    source: SRC.riskSegments,
    filter: ['all', ['==', ['get', 'selected'], 1], ['==', ['get', 'no_travel'], 1]],
    layout: { 'line-cap': 'butt', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': 6, 'line-dasharray': [1.6, 1] },
  })
}

function addCheckpointLayers(map: MapLibreMap, theme: Theme) {
  const colors = MAP_COLORS[theme]
  for (const [id, source] of [
    ['checkpoints-hover', SRC.checkpoints],
    ['hot-hover', SRC.hot],
  ] as const) {
    map.addLayer({
      id,
      type: 'circle',
      source,
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-radius': 16,
        'circle-color': colors.marker,
        'circle-opacity': ['case', state('hover'), 0.22, 0],
      },
    })
  }
  // Thin Low first and Moderate next at low zoom; High and worse are never hidden.
  map.addLayer(markerLayer('checkpoints-low', SRC.checkpoints, ['==', ['get', 'level_index'], 0], 8))
  map.addLayer(markerLayer('checkpoints-moderate', SRC.checkpoints, ['==', ['get', 'level_index'], 1], 6))
  map.addLayer(markerLayer('checkpoints-high', SRC.checkpoints, ['==', ['get', 'level_index'], 2]))
  // A cluster is the shape and colour of its worst member, so Severe and No Travel stay readable when they crowd.
  map.addLayer({
    id: LAYER.clusters,
    type: 'symbol',
    source: SRC.hot,
    filter: ['has', 'point_count'],
    layout: {
      'icon-image': ['match', ['get', 'worst'], HOT_NO_TRAVEL, ICON.risk('no_travel'), ICON.risk('severe')],
      'icon-size': glyphSize(LAYER.clusters),
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  })
  map.addLayer({
    id: 'hot-cluster-count',
    type: 'symbol',
    source: SRC.hot,
    filter: ['has', 'point_count'],
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      'text-font': FONT_BOLD,
      'text-size': 11,
      'text-anchor': 'bottom-left',
      'text-offset': [0.5, -0.3],
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: { 'text-color': colors.label, 'text-halo-color': colors.labelHalo, 'text-halo-width': 2 },
  })
  map.addLayer(markerLayer('hot-points', SRC.hot, ['!', ['has', 'point_count']]))
  // The ring is its own point source: a checkpoint inside a cluster has no feature of its own to style.
  map.addLayer({
    id: 'checkpoint-selected-casing',
    type: 'circle',
    source: SRC.selected,
    paint: {
      'circle-radius': SELECTION_RING_PX,
      'circle-color': 'rgba(0,0,0,0)',
      'circle-stroke-color': colors.markerStroke,
      'circle-stroke-width': 5,
    },
  })
  map.addLayer({
    id: 'checkpoint-selected',
    type: 'circle',
    source: SRC.selected,
    paint: {
      'circle-radius': SELECTION_RING_PX,
      'circle-color': 'rgba(0,0,0,0)',
      'circle-stroke-color': colors.marker,
      'circle-stroke-width': 2.5,
    },
  })
}

function addSymbols(map: MapLibreMap, theme: Theme) {
  const colors = MAP_COLORS[theme]
  const halo = { 'text-color': colors.label, 'text-halo-color': colors.labelHalo, 'text-halo-width': 2 }
  map.addLayer({
    id: LAYER.stops,
    type: 'symbol',
    source: SRC.restStops,
    layout: {
      'icon-image': ICON.stop,
      'icon-size': zoomSize(0.65, 0.85),
      'icon-allow-overlap': true,
      'text-field': ['get', 'badge'],
      'text-font': FONT_BOLD,
      'text-size': 12,
      'text-anchor': 'top',
      'text-offset': [0, 0.9],
      'text-optional': true,
    },
    paint: halo,
  })
  map.addLayer({
    id: 'endpoints',
    type: 'symbol',
    source: SRC.endpoints,
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': 0.9,
      'icon-anchor': ['get', 'anchor'],
      'icon-allow-overlap': true,
      'text-field': ['get', 'name'],
      'text-font': FONT_BOLD,
      'text-size': 13,
      'text-anchor': 'left',
      'text-offset': ['match', ['get', 'side'], 'origin', ['literal', [1.1, 0]], ['literal', [1.2, -0.9]]],
      'text-max-width': 12,
      'text-optional': true,
    },
    paint: halo,
  })
  // Above the endpoints so its label is placed first: at frame 0 the truck sits on the origin and the place name yields.
  map.addLayer({
    id: LAYER.truck,
    type: 'symbol',
    source: SRC.truck,
    layout: {
      'icon-image': ICON.chevron,
      'icon-size': 0.8,
      'icon-rotate': ['get', 'bearing'],
      'icon-rotation-alignment': 'map',
      'icon-allow-overlap': true,
      'text-field': ESTIMATED_LABEL,
      'text-font': FONT_REGULAR,
      'text-size': 12,
      'text-anchor': 'left',
      'text-offset': [1.1, 0],
      'text-allow-overlap': true,
    },
    paint: halo,
  })
  map.addLayer({
    id: LAYER.calloutLabels,
    type: 'symbol',
    source: SRC.callouts,
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-anchor': ['get', 'anchor'],
      'icon-offset': [
        'match',
        ['get', 'anchor'],
        'bottom',
        ['literal', [0, -LIFT_PX]],
        'top',
        ['literal', [0, LIFT_PX]],
        'left',
        ['literal', [LIFT_PX, 0]],
        ['literal', [-LIFT_PX, 0]],
      ],
      'icon-padding': 4,
      'symbol-sort-key': ['get', 'sort_key'],
    },
  })
}

export function addMapLayers(map: MapLibreMap, theme: Theme): void {
  addSources(map)
  addRouteLines(map, theme)
  addCheckpointLayers(map, theme)
  addSymbols(map, theme)
}

export function setGeoJson(map: MapLibreMap, sourceId: string, data: FeatureCollection): void {
  const source = map.getSource<GeoJSONSource>(sourceId)
  if (!source) {
    throw new Error(`Map source ${sourceId} is not registered`)
  }
  source.setData(data)
}
