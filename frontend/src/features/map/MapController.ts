import type { FeatureCollection } from 'geojson'
import { type Map as MapLibreMap, type PaddingOptions } from 'maplibre-gl'

import type { HeatmapResponse, PlanResponse, Route } from '../../api/types'
import { frameTimeMs } from '../../lib/frames'
import type { Theme } from '../../lib/theme'
import { formatWeekdayClock } from '../../lib/time'
import { bearingAt, interpolateTrack } from '../../lib/track'
import { playback } from '../heatmap/playback'
import { type HeatmapModeConfig } from '../heatmap/ramps'
import type { CoveredArea } from '../shell/layout'
import { calloutSize, ensureCalloutImage } from './calloutImage'
import { calloutAnchors, type ScreenView } from './callouts'
import {
  CONTINENTAL_US,
  endpointBoxes,
  endpointExtents,
  endpointPositions,
  hazardPositions,
  revealPoint,
  routesBounds,
} from './camera'
import { CameraFit } from './CameraFit'
import {
  calloutsCollection,
  checkpointsCollections,
  emptyCollection,
  endpointsCollection,
  restStopsCollection,
  riskSegmentsCollection,
  routesCollection,
  selectedCheckpointCollection,
} from './geojson'
import { watchGlyphSizes } from './glyphs'
import { HeatmapOverlay } from './HeatmapOverlay'
import { addMapIcons } from './icons'
import { bindInteractions, type Interactions, type MapHandlers } from './interactions'
import { SRC } from './layerIds'
import { addMapLayers, retheme, setGeoJson } from './layers'
import { type Placement, PositionMarker } from './PositionMarker'
import { VisibleMap } from './VisibleMap'

const FIRST_FIT_MS = 900
const REFIT_MS = 400
const HOT_INDEX = 3

export class MapController {
  private plan: PlanResponse | null = null
  private selectedId: string | null = null
  private hoverRouteIndex: number | null = null
  private hoverCheckpoint: { source: string; id: number } | null = null
  private selectedCheckpoint: number | null = null
  private placement: Placement | null = null
  private lastBearing = 0
  private placed = false
  private calloutsStale = false
  private overlay: HeatmapOverlay
  private readonly visible: VisibleMap
  private readonly marker: PositionMarker
  private readonly camera: CameraFit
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
    this.visible = new VisibleMap(map)
    this.marker = new PositionMarker(map, theme)
    this.camera = new CameraFit(map, () => {
      this.calloutsStale = true
    })
    this.interactions = bindInteractions(map, handlers, () => this.overlay, {
      frameLabel: () => this.frameLabel(),
      covered: () => this.camera.padding,
    })
    this.unsubscribe = playback.subscribe(() => {
      this.onHour(playback.hour)
    })
    map.on('moveend', this.onMoveEnd)
    this.stopGlyphWatch = watchGlyphSizes(map)
  }

  /** Labels are placed against the camera, so a refit that just ended can move the best spot. */
  private readonly onMoveEnd = (): void => {
    this.placement = null
    if (this.calloutsStale) {
      this.calloutsStale = false
      this.pushCallouts()
      this.pushEndpoints()
    }
    this.marker.refresh(this.markerPlacement)
    this.visible.syncControls()
  }

  /** What the marker's label avoids; it changes with the camera and the layout, not with the hour, so it is kept. */
  private readonly markerPlacement = (): Placement =>
    (this.placement ??= {
      area: this.visible.area(),
      avoid: [
        ...(this.plan ? endpointBoxes(this.plan, (position) => this.map.project(position)) : []),
        ...this.visible.controls(),
      ],
    })

  private screenView(): ScreenView {
    return {
      project: ([lon, lat]) => this.map.project([lon, lat]),
      pins: endpointPositions(this.plan),
      markers: hazardPositions(this.route),
      size: calloutSize,
      area: this.visible.area(),
      blocked: this.visible.controls(),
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
    this.marker.setTheme(theme)
    addMapIcons(this.map, theme)
    retheme(this.map, theme)
    this.overlay.reattach()
    this.overlay.setData(heatmap, mode, visible)
    this.hoverCheckpoint = null
    this.pushPlanSources()
    this.onHour(playback.hour)
  }

  private pushPlanSources(): void {
    const { plan } = this
    this.setSource(SRC.routes, plan ? routesCollection(plan.routes) : emptyCollection())
    this.pushEndpoints()
    this.applySelection()
  }

  /** A place name is drawn only where all of it fits in the visible map; the pin is always drawn. */
  private pushEndpoints(): void {
    const { plan } = this
    if (!plan) {
      this.setSource(SRC.endpoints, emptyCollection())
      return
    }
    const area = this.visible.area()
    const named = endpointBoxes(plan, (position) => this.map.project(position)).map(
      (box) =>
        box.left >= area.left && box.right <= area.right && box.top >= area.top && box.bottom <= area.bottom,
    )
    this.setSource(SRC.endpoints, endpointsCollection(plan, named))
  }

  setPlan(plan: PlanResponse | null, selectedId: string | null): void {
    this.plan = plan
    this.placement = null
    this.selectedId = selectedId
    this.hoverCheckpoint = null
    this.interactions.clearPopup()
    this.calloutsStale = plan !== null
    this.setSource(SRC.callouts, emptyCollection())
    this.pushPlanSources()
    if (!plan) {
      if (this.placed) {
        this.camera.request(CONTINENTAL_US, [], REFIT_MS)
      }
    } else {
      this.placed = true
      this.camera.request(routesBounds(plan.routes), endpointExtents(plan), FIRST_FIT_MS)
    }
    this.onHour(playback.hour)
  }

  /** Called when the UI covering the map changes; refits the last fit without touching selection. */
  setPadding(padding: PaddingOptions, covered: CoveredArea): void {
    this.visible.covered = covered
    this.placement = null
    this.visible.syncControls()
    const changed = this.camera.setPadding(padding)
    if (!this.placed && !this.route) {
      this.placed = true
      this.camera.request(CONTINENTAL_US, [], 0)
    } else if (changed) {
      this.camera.refit(REFIT_MS)
    }
  }

  setSelected(routeId: string | null): void {
    if (routeId === this.selectedId) {
      return
    }
    this.selectedId = routeId
    this.applySelection()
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
    this.pushCallouts()
  }

  /** Labels are searched against the camera, so while a fit is on its way they wait for its `moveend` instead of being computed twice. */
  private pushCallouts(): void {
    if (!this.calloutsStale) {
      this.setSource(SRC.callouts, this.calloutsFor())
    }
  }

  private pushSelectedCheckpoint(): void {
    this.setSource(SRC.selected, selectedCheckpointCollection(this.route, this.selectedCheckpoint))
  }

  setSelectedCheckpoint(index: number | null): void {
    this.selectedCheckpoint = index
    this.pushSelectedCheckpoint()
  }

  private calloutsFor(): FeatureCollection {
    const { plan } = this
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
    revealPoint(this.map, this.camera.padding, lon, lat)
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
      this.marker.clear()
      return
    }
    const tMs = frameTimeMs(plan.heatmap_start_utc, hour)
    const departure = Date.parse(route.departure_utc)
    const arrival = Date.parse(route.arrival_utc)
    this.lastBearing = bearingAt(route.track, departure, arrival, tMs) ?? this.lastBearing
    this.marker.set(
      interpolateTrack(route.track, departure, arrival, tMs),
      this.lastBearing,
      this.markerPlacement,
    )
  }

  dispose(): void {
    this.camera.dispose()
    this.map.off('moveend', this.onMoveEnd)
    this.unsubscribe()
    this.stopGlyphWatch()
    this.marker.dispose()
    this.overlay.dispose()
    this.interactions.clearPopup()
  }
}
