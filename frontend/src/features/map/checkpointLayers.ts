import type { ExpressionSpecification, Map as MapLibreMap } from 'maplibre-gl'

import type { Theme } from '../../lib/theme'
import { glyphSize, markerLayer } from './glyphs'
import { ICON } from './icons'
import { LAYER, SRC } from './layerIds'
import { MAP_COLORS } from './mapTheme'

const FONT_BOLD = ['Noto Sans Bold']
const SELECTION_RING_PX = 12
const HOT_NO_TRAVEL = 4
const MIN_COUNTED_CLUSTER = 3
export const hoverState: ExpressionSpecification = ['boolean', ['feature-state', 'hover'], false]

export function addCheckpointLayers(map: MapLibreMap, theme: Theme) {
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
        'circle-opacity': ['case', hoverState, 0.22, 0],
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
    // Two members read as the shape beside a "2" that adds noise; a count is shown from three.
    filter: ['all', ['has', 'point_count'], ['>=', ['get', 'point_count'], MIN_COUNTED_CLUSTER]],
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      'text-font': FONT_BOLD,
      'text-size': 12,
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
