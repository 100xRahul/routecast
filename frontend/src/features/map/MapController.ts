import type { FeatureCollection } from 'geojson'
import { type LngLatBoundsLike, type Map as MapLibreMap, type PaddingOptions } from 'maplibre-gl'

import type { HeatmapResponse, PlanResponse, Route } from '../../api/types'
import { frameTimeMs } from '../../lib/frames'
import { shortPlace } from '../../lib/place'
import type { Theme } from '../../lib/theme'
import { formatWeekdayClock } from '../../lib/time'
import { bearingAt, interpolateTrack } from '../../lib/track'
import { playback } from '../heatmap/playback'
import { type HeatmapModeConfig } from '../heatmap/ramps'
import { calloutSize, ensureCalloutImage } from './calloutImage'
import { calloutAnchors, type ScreenView } from './callouts'
import {
  CONTINENTAL_US,
  endpointLabelRoom,
  endpointPositions,
  hazardPositions,
  revealPoint,
  routeBounds,
} from './camera'
import {
  calloutsCollection,
  checkpointsCollections,
  emptyCollection,
  endpointsCollection,
  restStopsCollection,
  riskSegmentsCollection,
  routesCollection,
  selectedCheckpointCollection,
  truckCollection,
} from './geojson'
import { watchGlyphSizes } from './glyphs'
import { HeatmapOverlay } from './HeatmapOverlay'
import { addMapIcons } from './icons'
import { bindInteractions, type Interactions, type MapHandlers } from './interactions'
import { SRC } from './layerIds'
import { addMapLayers, retheme, setGeoJson } from './layers'

const FIT_MAX_ZOOM = 12
const FIRST_FIT_MS = 900
const REFIT_MS = 400
const HOT_INDEX = 3
const MIN_WINDOW_PX = 120
// Labels may reach this far past the padded window, which is meant for pins and their names.
const CALLOUT_EDGE_PX = 12

export class MapController {
  private plan: PlanResponse | null = null
  private selectedId: string | null = null
  private hoverRouteIndex: number | null = null
  private hoverCheckpoint: { source: string; id: number } | null = null
  private selectedCheckpoint: number | null = null
  private padding: PaddingOptions = { top: 56, right: 24, bottom: 24, left: 24 }
  private lastBearing = 0
  private placed = false
  private calloutsStale = false
  private overlay: HeatmapOverlay
  private readonly interactions: Interactions
  private readonly unsubscribe: () => void
  private readonly stopGlyphWatch: () => void

  constructor(
    private readonly map: MapLibreMap,
    handlers: MapHandlers,
    private theme: Theme,
  ) {
    addMapIcons(map, theme)
    addMapLayers(map, theme)
    this.overlay = new HeatmapOverlay(map)
    this.interactions = bindInteractions(map, handlers, () => this.overlay, {
      frameLabel: () => this.frameLabel(),
      covered: () => this.padding,
    })
    this.unsubscribe = playback.subscribe(() => {
      this.onHour(playback.hour)
    })
    map.on('moveend', this.onMoveEnd)
    this.stopGlyphWatch = watchGlyphSizes(map)
  }

  /** Labels are placed against the camera, so a refit that just ended can move the best spot. */
  private readonly onMoveEnd = (): void => {
    if (this.calloutsStale) {
      this.calloutsStale = false
      this.setSource(SRC.callouts, this.calloutsFor(this.plan))
    }
  }

  private screenView(): ScreenView {
    const { clientWidth: width, clientHeight: height } = this.map.getCanvas()
    const { left = 0, top = 0, bottom = 0 } = this.padding
    return {
      project: ([lon, lat]) => this.map.project([lon, lat]),
      pins: endpointPositions(this.plan),
      markers: hazardPositions(this.route),
      size: calloutSize,
      area: { left: left - CALLOUT_EDGE_PX, top, right: width - CALLOUT_EDGE_PX, bottom: height - bottom },
    }
  }

  private get route(): Route | null {
    return this.plan?.routes.find((r) => r.id === this.selectedId) ?? null
  }

  private setSource(id: string, data: FeatureCollection): void {
    setGeoJson(this.map, id, data)
  }

  private frameLabel(): string | null {
    const { plan } = this
    return plan
      ? formatWeekdayClock(
          new Date(frameTimeMs(plan.heatmap_start_utc, playback.hour)).toISOString(),
          plan.inputs.origin.timezone,
        )
      : null
  }

  /**
   * Runs inside the `style.load` of a theme swap, in the same task as the swap, so no frame is
   * drawn between the new basemap and our layers: they were carried over by `carryOverlay`, and
   * here they take the new theme's colours and the heatmap layer goes back under the labels.
   */
  restyle(theme: Theme, heatmap: HeatmapResponse | null, mode: HeatmapModeConfig, visible: boolean): void {
    this.theme = theme
    addMapIcons(this.map, theme)
    retheme(this.map, theme)
    this.overlay.attach()
    this.overlay.setData(heatmap, mode, visible)
    this.hoverCheckpoint = null
    this.pushPlanSources()
    this.onHour(playback.hour)
  }

  private pushPlanSources(): void {
    const { plan } = this
    this.setSource(SRC.routes, plan ? routesCollection(plan.routes) : emptyCollection())
    this.setSource(
      SRC.endpoints,
      plan
        ? endpointsCollection(
            {
              position: [plan.inputs.origin.lon, plan.inputs.origin.lat],
              name: shortPlace(plan.inputs.origin.label),
            },
            {
              position: [plan.inputs.destination.lon, plan.inputs.destination.lat],
              name: shortPlace(plan.inputs.destination.label),
            },
          )
        : emptyCollection(),
    )
    this.applySelection()
  }

  setPlan(plan: PlanResponse | null, selectedId: string | null): void {
    this.plan = plan
    this.selectedId = selectedId
    this.hoverCheckpoint = null
    this.interactions.clearPopup()
    this.pushPlanSources()
    if (!plan) {
      if (this.placed) {
        this.fit(CONTINENTAL_US, REFIT_MS)
      }
    } else {
      this.placed = true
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

  /** Padding that leaves no visible area makes MapLibre compute a NaN camera, so keep a minimum window. */
  private fit(bounds: LngLatBoundsLike, duration: number): void {
    this.map.resize()
    const { clientWidth: width, clientHeight: height } = this.map.getCanvas()
    const { top = 0, bottom = 0, left = 0 } = this.padding
    const right = Math.max(this.padding.right ?? 0, endpointLabelRoom(this.plan))
    const padding = {
      top,
      left,
      right,
      bottom: Math.max(0, Math.min(bottom, height - top - MIN_WINDOW_PX)),
    }
    padding.left = Math.max(0, Math.min(left, width - right - MIN_WINDOW_PX))
    this.calloutsStale = true
    this.map.fitBounds(bounds, { padding, duration, maxZoom: FIT_MAX_ZOOM })
  }

  /** Called when the UI covering the map changes; refits the selected route without touching selection. */
  setPadding(padding: PaddingOptions): void {
    const same = (Object.keys(padding) as (keyof PaddingOptions)[]).every(
      (side) => padding[side] === this.padding[side],
    )
    this.padding = padding
    const route = this.route
    if (!this.placed && !route) {
      this.placed = true
      this.fit(CONTINENTAL_US, 0)
    } else if (!same) {
      this.fit(route ? routeBounds(route) : CONTINENTAL_US, REFIT_MS)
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
    const { plan, route } = this
    this.hoverCheckpoint = null
    this.setSource(
      SRC.riskSegments,
      plan ? riskSegmentsCollection(plan.routes, this.selectedId, this.theme) : emptyCollection(),
    )
    const checkpoints = route
      ? checkpointsCollections(route)
      : { calm: emptyCollection(), hot: emptyCollection() }
    this.setSource(SRC.checkpoints, checkpoints.calm)
    this.setSource(SRC.hot, checkpoints.hot)
    this.setSource(SRC.restStops, route ? restStopsCollection(route) : emptyCollection())
    this.pushSelectedCheckpoint()
    this.setSource(SRC.callouts, this.calloutsFor(plan))
  }

  private pushSelectedCheckpoint(): void {
    this.setSource(SRC.selected, selectedCheckpointCollection(this.route, this.selectedCheckpoint))
  }

  setSelectedCheckpoint(index: number | null): void {
    this.selectedCheckpoint = index
    this.pushSelectedCheckpoint()
  }

  private calloutsFor(plan: PlanResponse | null): FeatureCollection {
    if (!plan) {
      return emptyCollection()
    }
    const view = this.screenView()
    const anchors = calloutAnchors(plan.routes, this.selectedId, view)
    for (const anchor of anchors) {
      ensureCalloutImage(this.map, anchor, this.theme)
    }
    return calloutsCollection(anchors, this.theme)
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
    const previous = this.hoverCheckpoint
    if (previous) {
      this.map.setFeatureState({ source: previous.source, id: previous.id }, { hover: false })
    }
    const checkpoint = index === null ? undefined : this.route?.checkpoints[index]
    if (!checkpoint || index === null) {
      this.hoverCheckpoint = null
      return
    }
    const source = checkpoint.risk.level_index >= HOT_INDEX ? SRC.hot : SRC.checkpoints
    this.hoverCheckpoint = { source, id: index }
    this.map.setFeatureState({ source, id: index }, { hover: true })
  }

  /** Pans to a point only when the padded view does not already show it, so a click never moves the map. */
  reveal(lon: number, lat: number): void {
    revealPoint(this.map, this.padding, lon, lat)
  }

  setHeatmap(heatmap: HeatmapResponse | null, mode: HeatmapModeConfig, visible: boolean): void {
    this.overlay.setData(heatmap, mode, visible)
    this.interactions.refreshPopup()
  }

  setHeatmapVisible(visible: boolean): void {
    this.overlay.setVisible(visible)
    this.interactions.refreshPopup()
  }

  private onHour(hour: number): void {
    this.overlay.showFrame(hour, playback.playing)
    this.interactions.refreshPopup()
    const { plan, route } = this
    if (!plan || !route) {
      this.setSource(SRC.truck, emptyCollection())
      return
    }
    const tMs = frameTimeMs(plan.heatmap_start_utc, hour)
    const departure = Date.parse(route.departure_utc)
    const arrival = Date.parse(route.arrival_utc)
    this.lastBearing = bearingAt(route.track, departure, arrival, tMs) ?? this.lastBearing
    this.setSource(
      SRC.truck,
      truckCollection(interpolateTrack(route.track, departure, arrival, tMs), this.lastBearing),
    )
  }

  dispose(): void {
    this.map.off('moveend', this.onMoveEnd)
    this.unsubscribe()
    this.stopGlyphWatch()
    this.overlay.dispose()
    this.interactions.clearPopup()
  }
}
