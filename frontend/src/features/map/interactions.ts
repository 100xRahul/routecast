import {
  type GeoJSONSource,
  LngLatBounds,
  type Map as MapLibreMap,
  type MapGeoJSONFeature,
  type MapMouseEvent,
  Popup,
} from 'maplibre-gl'

import type { HeatmapOverlay } from './HeatmapOverlay'
import { LAYER, SRC } from './layers'

export interface MapHandlers {
  onSelectRoute: (routeId: string) => void
  onHoverRoute: (routeId: string | null) => void
  onHoverCheckpoint: (index: number | null) => void
  onInspectCheckpoint: (index: number) => void
  onInspectStop: (index: number) => void
}

export interface Interactions {
  clearPopup: () => void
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
): Interactions {
  let popup: Popup | null = null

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

  const clearPopup = () => {
    popup?.remove()
    popup = null
  }

  map.on('mousemove', (event) => {
    const marker = hits(event, LAYER.checkpointMarkers)[0]
    const callout = hits(event, [LAYER.calloutLabels], 0)[0]
    const line = hits(event, [LAYER.routesHit], 0)[0]
    const stop = hits(event, [LAYER.stops])[0]
    map.getCanvas().style.cursor = marker || callout || line || stop ? 'pointer' : ''
    handlers.onHoverCheckpoint(indexOf(marker))
    handlers.onHoverRoute(routeIdOf(callout) ?? routeIdOf(line))
  })

  map.on('click', (event) => {
    clearPopup()
    const callout = hits(event, [LAYER.calloutLabels], 0)[0]
    if (callout) {
      handlers.onSelectRoute(callout.properties.route_id as string)
      return
    }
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
    const cells = overlay()
    const text = cells.visible ? cells.textAt(event.lngLat.lng, event.lngLat.lat) : null
    if (text) {
      popup = new Popup({ closeButton: false, offset: 8 }).setLngLat(event.lngLat).setText(text).addTo(map)
    }
  })

  return { clearPopup }
}
