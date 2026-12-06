import type { FeatureCollection } from 'geojson'
import { type Map as MapLibreMap, type MapMouseEvent, Popup } from 'maplibre-gl'

import type { HeatmapResponse, PlanResponse, Route } from '../../api/types'
import type { Theme } from '../../lib/theme'
import { interpolateTrack } from '../../lib/track'
import { playback } from '../heatmap/playback'
import { type HeatmapModeConfig } from '../heatmap/ramps'
import {
  checkpointsCollection,
  emptyCollection,
  endpointsCollection,
  restStopsCollection,
  riskSegmentsCollection,
  routesCollection,
  trucksCollection,
} from './geojson'
import { HeatmapOverlay } from './HeatmapOverlay'
import { addMapIcons } from './icons'
import { addMapLayers, LAYER, setGeoJson, SRC } from './layers'
import { checkpointPopupContent } from './popup'

export interface MapHandlers {
  onSelectRoute: (routeId: string) => void
  onHoverRoute: (routeId: string | null) => void
  onHoverCheckpoint: (index: number | null) => void
}

const HOUR_MS = 3_600_000
const FOCUS_MIN_ZOOM = 9

export class MapController {
  private plan: PlanResponse | null = null
  private selectedId: string | null = null
  private hoverRouteIndex: number | null = null
  private hoverCheckpoint: number | null = null
  private overlay: HeatmapOverlay
  private readonly tooltip = new Popup({
    closeButton: false,
    closeOnClick: false,
    offset: 12,
    className: 'rc-tooltip',
  })
  private readonly pinned = new Popup({
    closeButton: true,
    closeOnClick: false,
    offset: 12,
    maxWidth: '320px',
  })
  private readonly unsubscribe: () => void

  constructor(
    private readonly map: MapLibreMap,
    private readonly handlers: MapHandlers,
    private theme: Theme,
  ) {
    addMapIcons(map, theme)
    addMapLayers(map, theme)
    this.overlay = new HeatmapOverlay(map)
    this.bindEvents()
    this.unsubscribe = playback.subscribe(() => {
      this.onHour(playback.hour)
    })
  }

  private get route(): Route | null {
    return this.plan?.routes.find((r) => r.id === this.selectedId) ?? null
  }

  private setSource(id: string, data: FeatureCollection): void {
    setGeoJson(this.map, id, data)
  }

  private bindEvents(): void {
    const { map } = this
    map.on('mousemove', LAYER.checkpoints, (event) => {
      const index = event.features?.[0]?.properties.index as number | undefined
      if (index !== undefined) {
        this.handlers.onHoverCheckpoint(index)
      }
    })
    map.on('mouseleave', LAYER.checkpoints, () => {
      this.handlers.onHoverCheckpoint(null)
    })
    map.on('click', LAYER.checkpoints, (event) => {
      const index = event.features?.[0]?.properties.index as number | undefined
      if (index !== undefined) {
        this.pin(index)
      }
    })
    map.on('mouseenter', LAYER.routesHit, () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mousemove', LAYER.routesHit, (event) => {
      this.handlers.onHoverRoute((event.features?.[0]?.properties.route_id as string | undefined) ?? null)
    })
    map.on('mouseleave', LAYER.routesHit, () => {
      map.getCanvas().style.cursor = ''
      this.handlers.onHoverRoute(null)
    })
    map.on('click', LAYER.routesHit, (event: MapMouseEvent) => {
      if (map.queryRenderedFeatures(event.point, { layers: [LAYER.checkpoints] }).length) {
        return
      }
      const routeId = map.queryRenderedFeatures(event.point, { layers: [LAYER.routesHit] })[0]?.properties
        .route_id as string | undefined
      if (routeId) {
        this.handlers.onSelectRoute(routeId)
      }
    })
  }

  /** A basemap swap drops every custom source and layer, so rebuild them from current state. */
  restyle(theme: Theme, heatmap: HeatmapResponse | null, mode: HeatmapModeConfig, visible: boolean): void {
    this.theme = theme
    this.overlay.dispose()
    addMapIcons(this.map, theme)
    addMapLayers(this.map, theme)
    this.overlay = new HeatmapOverlay(this.map)
    this.pushPlanSources()
    this.overlay.setData(heatmap, mode, visible)
    this.onHour(playback.hour)
  }

  private pushPlanSources(): void {
    const { plan } = this
    this.setSource(SRC.routes, plan ? routesCollection(plan.routes) : emptyCollection())
    this.applySelection()
    this.setSource(
      SRC.endpoints,
      plan
        ? endpointsCollection(
            [plan.inputs.origin.lon, plan.inputs.origin.lat],
            [plan.inputs.destination.lon, plan.inputs.destination.lat],
          )
        : emptyCollection(),
    )
  }

  setPlan(plan: PlanResponse | null, selectedId: string | null): void {
    this.plan = plan
    this.selectedId = selectedId
    this.tooltip.remove()
    this.pinned.remove()
    this.hoverCheckpoint = null
    this.pushPlanSources()
    if (plan) {
      this.map.resize()
      const { west, south, east, north } = plan.corridor.bounds
      this.map.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        { padding: 56, duration: 900, maxZoom: 12 },
      )
    }
    this.onHour(playback.hour)
  }

  setSelected(routeId: string | null): void {
    if (routeId === this.selectedId) {
      return
    }
    this.selectedId = routeId
    this.tooltip.remove()
    this.pinned.remove()
    this.applySelection()
    this.onHour(playback.hour)
  }

  private applySelection(): void {
    const route = this.route
    this.plan?.routes.forEach((r, id) => {
      this.map.setFeatureState({ source: SRC.routes, id }, { selected: r.id === this.selectedId })
    })
    this.setSource(SRC.riskSegments, route ? riskSegmentsCollection(route, this.theme) : emptyCollection())
    this.setSource(SRC.checkpoints, route ? checkpointsCollection(route, this.theme) : emptyCollection())
    this.setSource(SRC.restStops, route ? restStopsCollection(route) : emptyCollection())
  }

  setHoverRoute(routeId: string | null): void {
    if (this.hoverRouteIndex !== null) {
      this.map.setFeatureState({ source: SRC.routes, id: this.hoverRouteIndex }, { hover: false })
    }
    const index = this.plan?.routes.findIndex((r) => r.id === routeId) ?? -1
    this.hoverRouteIndex = index >= 0 ? index : null
    if (this.hoverRouteIndex !== null) {
      this.map.setFeatureState({ source: SRC.routes, id: this.hoverRouteIndex }, { hover: true })
    }
  }

  setHoverCheckpoint(index: number | null): void {
    if (index === this.hoverCheckpoint) {
      return
    }
    if (this.hoverCheckpoint !== null) {
      this.map.setFeatureState({ source: SRC.checkpoints, id: this.hoverCheckpoint }, { hover: false })
    }
    this.hoverCheckpoint = index
    const checkpoint = index === null ? undefined : this.route?.checkpoints[index]
    if (index === null || !checkpoint || !this.route) {
      this.tooltip.remove()
      return
    }
    this.map.setFeatureState({ source: SRC.checkpoints, id: index }, { hover: true })
    this.tooltip
      .setLngLat([checkpoint.lon, checkpoint.lat])
      .setDOMContent(checkpointPopupContent(checkpoint, this.route.name))
      .addTo(this.map)
  }

  private pin(index: number): void {
    const route = this.route
    const checkpoint = route?.checkpoints[index]
    if (!route || !checkpoint) {
      return
    }
    this.tooltip.remove()
    this.pinned
      .setLngLat([checkpoint.lon, checkpoint.lat])
      .setDOMContent(checkpointPopupContent(checkpoint, route.name))
      .addTo(this.map)
  }

  focusCheckpoint(index: number): void {
    const checkpoint = this.route?.checkpoints[index]
    if (!checkpoint) {
      return
    }
    this.map.flyTo({
      center: [checkpoint.lon, checkpoint.lat],
      zoom: Math.max(this.map.getZoom(), FOCUS_MIN_ZOOM),
      duration: 900,
      essential: true,
    })
    this.pin(index)
  }

  setHeatmap(heatmap: HeatmapResponse | null, mode: HeatmapModeConfig, visible: boolean): void {
    this.overlay.setData(heatmap, mode, visible)
  }

  setHeatmapVisible(visible: boolean): void {
    this.overlay.setVisible(visible)
  }

  private onHour(hour: number): void {
    this.overlay.showFrame(hour)
    const plan = this.plan
    if (!plan) {
      return
    }
    const tMs = Date.parse(plan.heatmap_start_utc) + hour * HOUR_MS
    const positions = plan.routes.map((route) => ({
      routeId: route.id,
      position: interpolateTrack(
        route.track,
        Date.parse(route.departure_utc),
        Date.parse(route.arrival_utc),
        tMs,
      ),
      selected: route.id === this.selectedId,
    }))
    this.setSource(SRC.trucks, trucksCollection(positions))
  }

  dispose(): void {
    this.unsubscribe()
    this.overlay.dispose()
    this.tooltip.remove()
    this.pinned.remove()
  }
}
