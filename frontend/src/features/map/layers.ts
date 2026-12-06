import type { FeatureCollection } from 'geojson'
import type {
  DataDrivenPropertyValueSpecification,
  GeoJSONSource,
  LayerSpecification,
  Map as MapLibreMap,
  StyleSpecification,
} from 'maplibre-gl'

import type { Theme } from '../../lib/theme'
import { LIFT_PX } from './callouts'
import { ESTIMATED_LABEL } from './camera'
import { addCheckpointLayers, hoverState } from './checkpointLayers'
import { ICON } from './icons'
import { LAYER, SRC } from './layerIds'
import { MAP_COLORS } from './mapTheme'

const empty: FeatureCollection = { type: 'FeatureCollection', features: [] }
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
      'line-opacity': ['case', hoverState, 0.18, 0],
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
  // Topmost, so its label is placed first: the place name at the origin and any route callout that would cover it yield.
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
}

function addThemedLayers(map: MapLibreMap, theme: Theme): void {
  addRouteLines(map, theme)
  addCheckpointLayers(map, theme)
  addSymbols(map, theme)
}

export function addMapLayers(map: MapLibreMap, theme: Theme): void {
  addSources(map)
  addThemedLayers(map, theme)
}

const OWN_SOURCES: ReadonlySet<string> = new Set(Object.values(SRC))

const isOwnLayer = (layer: LayerSpecification): boolean => 'source' in layer && OWN_SOURCES.has(layer.source)

/**
 * For `setStyle`'s `transformStyle`: the incoming basemap plus our sources and layers exactly as
 * they are now, so the style swap never removes them and nothing has to be rebuilt from scratch.
 */
export function carryOverlay(
  previous: StyleSpecification | undefined,
  next: StyleSpecification,
): StyleSpecification {
  if (!previous) {
    return next
  }
  const sources = Object.entries(previous.sources).filter(([id]) => OWN_SOURCES.has(id))
  return {
    ...next,
    sources: { ...next.sources, ...Object.fromEntries(sources) },
    layers: [...next.layers, ...previous.layers.filter(isOwnLayer)],
  }
}

/** Layer colours are baked into the specs, so a theme change replaces the layers; the sources stay. */
export function retheme(map: MapLibreMap, theme: Theme): void {
  for (const layer of map.getStyle().layers.filter(isOwnLayer)) {
    map.removeLayer(layer.id)
  }
  addThemedLayers(map, theme)
}

export function setGeoJson(map: MapLibreMap, sourceId: string, data: FeatureCollection): void {
  const source = map.getSource<GeoJSONSource>(sourceId)
  if (!source) {
    throw new Error(`Map source ${sourceId} is not registered`)
  }
  source.setData(data)
}
