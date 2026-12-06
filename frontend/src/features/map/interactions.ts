import {
  type GeoJSONSource,
  type LngLat,
  LngLatBounds,
  type Map as MapLibreMap,
  type MapGeoJSONFeature,
  type MapMouseEvent,
  type PaddingOptions,
  Popup,
  type PopupOptions,
} from 'maplibre-gl'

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
}

export interface CellView {
  /** The frame on screen as a local time with its zone, or null without a plan. */
  frameLabel: () => string | null
  /** What the panel and the dock cover, so a popup opens inside the visible map. */
  covered: () => PaddingOptions
}

const HIT_PAD_PX = 12
const POPUP_OFFSET_PX = 8
// Worst case for the cell text, used only to choose which side of the point the popup opens on.
const POPUP_SIZE_PX = { width: 220, height: 64 }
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
  let popup: Popup | null = null
  let popupAt: LngLat | null = null

  /** Opens toward the free side of the point, away from the panel on the left and the dock below. */
  const anchorFor = (at: LngLat): PopupOptions['anchor'] => {
    const { x, y } = map.project(at)
    const { clientWidth: width, clientHeight: height } = map.getCanvas()
    const { left = 0, right = 0, bottom = 0 } = cell.covered()
    const above = y + POPUP_OFFSET_PX + POPUP_SIZE_PX.height > height - bottom
    const half = POPUP_SIZE_PX.width / 2
    let side = ''
    if (x - half < left) {
      side = '-left'
    } else if (x + half > width - right) {
      side = '-right'
    }
    return `${above ? 'bottom' : 'top'}${side}` as PopupOptions['anchor']
  }

  const fill = (content: HTMLElement, text: string) => {
    const value = document.createElement('div')
    value.className = 'font-semibold text-ink'
    value.textContent = text
    const time = document.createElement('div')
    time.className = 'text-caption text-ink-2 tabular-nums'
    time.textContent = cell.frameLabel() ?? ''
    content.replaceChildren(value, time)
  }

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
    popupAt = null
  }

  const refreshPopup = () => {
    if (!popup || !popupAt) {
      return
    }
    const text = overlay().visible ? overlay().textAt(popupAt.lng, popupAt.lat) : null
    if (text === null) {
      clearPopup()
      return
    }
    const content = document.createElement('div')
    fill(content, text)
    popup.setDOMContent(content)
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
      const content = document.createElement('div')
      fill(content, text)
      popupAt = event.lngLat
      popup = new Popup({ closeButton: false, offset: POPUP_OFFSET_PX, anchor: anchorFor(event.lngLat) })
        .setLngLat(event.lngLat)
        .setDOMContent(content)
        .addTo(map)
    }
  })

  return { clearPopup, refreshPopup }
}
