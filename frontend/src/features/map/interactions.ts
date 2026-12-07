import {
  type GeoJSONSource,
  LngLatBounds,
  type Map as MapLibreMap,
  type MapGeoJSONFeature,
  type MapMouseEvent,
} from 'maplibre-gl'

import { CellCursor } from './CellCursor'
import { CellReadout, type CellView } from './CellReadout'
import type { HeatmapOverlay } from './HeatmapOverlay'
import { LAYER, SRC } from './layerIds'

export interface MapHandlers {
  onSelectRoute: (routeId: string) => void
  onHoverRoute: (routeId: string | null) => void
  onHoverCheckpoint: (index: number | null) => void
  onInspectCheckpoint: (index: number) => void
  onInspectStop: (index: number) => void
}

export interface Interactions {
  clearPopup: () => void
  /** Re-reads the open cell popup for the frame and layer now on screen; closes it if nothing is there. */
  refreshPopup: () => void
  /** The visible map's centre or what can be inspected changed, so the keyboard's crosshair is placed again. */
  placeCrosshair: () => void
  dispose: () => void
}

const HIT_PAD_PX = 12
const CLUSTER_MAX_ZOOM = 14
const CLUSTER_FIT_PAD_PX = 48

function routeIdOf(feature: MapGeoJSONFeature | undefined): string | null {
  return feature ? (feature.properties.route_id as string) : null
}

function indexOf(feature: MapGeoJSONFeature | undefined): number | null {
  return feature ? (feature.properties.index as number) : null
}

/** Priority on click: callouts, then markers and stops, then clusters, then route lines, then a heatmap cell. */
export function bindInteractions(
  map: MapLibreMap,
  handlers: MapHandlers,
  overlay: () => HeatmapOverlay,
  cell: CellView,
): Interactions {
  const readout = new CellReadout(map, overlay, cell)
  const cursor = new CellCursor(map, readout, cell.centre, () => overlay().visible)

  const hits = (event: MapMouseEvent, layers: readonly string[], pad = HIT_PAD_PX) => {
    const present = layers.filter((id) => map.getLayer(id))
    const { x, y } = event.point
    return map.queryRenderedFeatures(
      [
        [x - pad, y - pad],
        [x + pad, y + pad],
      ],
      { layers: present },
    )
  }

  map.on('mousemove', (event) => {
    const marker = hits(event, LAYER.checkpointMarkers)[0]
    const line = hits(event, [LAYER.routesHit], 0)[0]
    const stop = hits(event, [LAYER.stops])[0]
    map.getCanvas().style.cursor = marker || line || stop ? 'pointer' : ''
    handlers.onHoverCheckpoint(indexOf(marker))
    handlers.onHoverRoute(routeIdOf(line))
  })

  map.on('click', (event) => {
    readout.close()
    const marker = hits(event, LAYER.checkpointMarkers)[0]
    if (marker) {
      handlers.onInspectCheckpoint(marker.properties.index as number)
      return
    }
    const stop = hits(event, [LAYER.stops])[0]
    if (stop) {
      handlers.onInspectStop(stop.properties.index as number)
      return
    }
    const cluster = hits(event, [LAYER.clusters])[0]
    if (cluster) {
      const source = map.getSource<GeoJSONSource>(SRC.hot)
      void source
        ?.getClusterLeaves(
          cluster.properties.cluster_id as number,
          cluster.properties.point_count as number,
          0,
        )
        .then((leaves) => {
          const bounds = new LngLatBounds()
          for (const leaf of leaves) {
            if (leaf.geometry.type === 'Point') {
              bounds.extend(leaf.geometry.coordinates as [number, number])
            }
          }
          // The map's own padding already keeps the view clear of the panel and the dock.
          map.fitBounds(bounds, { padding: CLUSTER_FIT_PAD_PX, maxZoom: CLUSTER_MAX_ZOOM, duration: 500 })
        })
      return
    }
    const line = hits(event, [LAYER.routesHit], 0)[0]
    if (line) {
      handlers.onSelectRoute(line.properties.route_id as string)
      return
    }
    readout.open(event.lngLat)
  })

  return {
    clearPopup: () => {
      readout.close()
    },
    refreshPopup: () => {
      readout.refresh()
    },
    placeCrosshair: () => {
      cursor.layout()
    },
    dispose: () => {
      readout.close()
      cursor.dispose()
    },
  }
}
