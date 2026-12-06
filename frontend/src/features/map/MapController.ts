import type { FeatureCollection } from 'geojson'
import type { LngLatBoundsLike, Map as MapLibreMap, MapMouseEvent, PaddingOptions } from 'maplibre-gl'

import type { HeatmapResponse, PlanResponse, Route } from '../../api/types'
import { frameTimeMs } from '../../lib/frames'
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

export interface MapHandlers {
  onSelectRoute: (routeId: string) => void
  onHoverRoute: (routeId: string | null) => void
  onHoverCheckpoint: (index: number | null) => void
  onInspectCheckpoint: (index: number) => void
  onInspectStop: (index: number) => void
}

const FOCUS_MIN_ZOOM = 9
const FIT_MAX_ZOOM = 12
const FIRST_FIT_MS = 900
const REFIT_MS = 400

function routeBounds(route: Route): LngLatBoundsLike {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const [lon, lat] of route.geometry.coordinates) {
    west = Math.min(west, lon)
    east = Math.max(east, lon)
    south = Math.min(south, lat)
    north = Math.max(north, lat)
  }
  return [
    [west, south],
    [east, north],
  ]
}

export class MapController {
  private plan: PlanResponse | null = null
  private selectedId: string | null = null
  private hoverRouteIndex: number | null = null
  private hoverCheckpoint: number | null = null
  private padding: PaddingOptions = { top: 56, right: 24, bottom: 24, left: 24 }
  private overlay: HeatmapOverlay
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
        this.handlers.onInspectCheckpoint(index)
      }
    })
    map.on('click', 'rest-stops', (event) => {
      const index = event.features?.[0]?.properties.index as number | undefined
      if (index !== undefined) {
        this.handlers.onInspectStop(index)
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
    this.hoverCheckpoint = null
    this.pushPlanSources()
    if (plan) {
      this.map.resize()
      const { west, south, east, north } = plan.corridor.bounds
      this.fit(
        [
          [west, south],
          [east, north],
        ],
        FIRST_FIT_MS,
      )
    }
    this.onHour(playback.hour)
  }

  private fit(bounds: LngLatBoundsLike, duration: number): void {
    this.map.fitBounds(bounds, { padding: this.padding, duration, maxZoom: FIT_MAX_ZOOM })
  }

  /** Called when the UI covering the map changes; refits the selected route without touching selection. */
  setPadding(padding: PaddingOptions): void {
    const same = (Object.keys(padding) as (keyof PaddingOptions)[]).every(
      (side) => padding[side] === this.padding[side],
    )
    this.padding = padding
    const route = this.route
    if (!same && route) {
      this.fit(routeBounds(route), REFIT_MS)
    }
  }

  setSelected(routeId: string | null): void {
    if (routeId === this.selectedId) {
      return
    }
    this.selectedId = routeId
    this.applySelection()
    const route = this.route
    if (route) {
      this.fit(routeBounds(route), REFIT_MS)
    }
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
    if (index !== null) {
      this.map.setFeatureState({ source: SRC.checkpoints, id: index }, { hover: true })
    }
  }

  /** Pans to a point only when it is off screen, so clicking a marker never moves the map. */
  reveal(lon: number, lat: number): void {
    if (this.map.getBounds().contains([lon, lat])) {
      return
    }
    this.map.flyTo({
      center: [lon, lat],
      zoom: Math.max(this.map.getZoom(), FOCUS_MIN_ZOOM),
      duration: 800,
      essential: true,
    })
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
    const tMs = frameTimeMs(plan.heatmap_start_utc, hour)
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
  }
}
