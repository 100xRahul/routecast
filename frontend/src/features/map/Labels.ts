import type { Map as MapLibreMap } from 'maplibre-gl'

import type { PlanResponse, Route } from '../../api/types'
import type { Theme } from '../../lib/theme'
import { grow, intersects, isInside } from './boxes'
import { CalloutMarkers, calloutSize } from './CalloutMarkers'
import { type Callout, calloutAnchors, calloutBox, calloutsStillFit, type ScreenView } from './callouts'
import { endpointBoxes, endpointPositions, hazardPositions } from './camera'
import { emptyCollection, endpointsCollection } from './geojson'
import { glyphBoxes } from './glyphBoxes'
import type { MapHandlers } from './interactions'
import { SRC } from './layerIds'
import { setGeoJson } from './layers'
import type { Placement } from './PositionMarker'
import type { VisibleMap } from './VisibleMap'

// MapLibre puts an HTML marker on a whole pixel, up to this far from where the callout was worked out.
const MARKER_ROUNDING_PX = 1

interface Subject {
  plan: PlanResponse | null
  route: Route | null
  selectedId: string | null
}

/**
 * Everything drawn as text over the map whose place depends on the camera and on what covers the map: the
 * endpoints' place names, the route callouts and, from what they leave, the estimated-position label's room.
 * It is looked at again after each move that ends and each change of the covered area; what it chooses is
 * swapped in within that task, never later.
 */
export class Labels {
  private readonly callouts: CalloutMarkers
  private shown: Callout[] = []
  /** Whether each endpoint's place name is drawn now. */
  private named: readonly boolean[] = []
  private placement: Placement | null = null

  constructor(
    private readonly map: MapLibreMap,
    private readonly visible: VisibleMap,
    private readonly subject: () => Subject,
    theme: Theme,
    handlers: Pick<MapHandlers, 'onSelectRoute' | 'onHoverRoute'>,
  ) {
    this.callouts = new CalloutMarkers(map, theme, handlers)
  }

  setTheme(theme: Theme): void {
    this.callouts.setTheme(theme)
  }

  /** The area or what is drawn changed, so the label's room is worked out again when it is next needed. */
  invalidate(): void {
    this.placement = null
  }

  clearCallouts(): void {
    this.setCallouts([])
  }

  /** A place name is drawn only where all of it fits in the visible map, clear of the controls; the pin always is. */
  pushEndpoints(force = false): void {
    const { plan } = this.subject()
    const named = plan ? this.fittingNames(plan) : []
    if (!force && named.length === this.named.length && named.every((drawn, i) => drawn === this.named[i])) {
      return
    }
    this.named = named
    setGeoJson(this.map, SRC.endpoints, plan ? endpointsCollection(plan, named) : emptyCollection())
  }

  /**
   * One callout per route, chosen against the camera as it is now. The ones shown are kept while they still fit;
   * `force` chooses again, because the routes moved under them or the selection changed.
   */
  showCallouts(force: boolean): void {
    const { plan, selectedId } = this.subject()
    if (!plan) {
      return
    }
    const view = this.screenView()
    if (!force && this.shown.length > 0 && calloutsStillFit(this.shown, view)) {
      return
    }
    this.setCallouts(calloutAnchors(plan.routes, selectedId, view))
  }

  /** What the marker's label avoids; it changes with the camera and the layout, not with the hour, so it is kept. */
  readonly markerPlacement = (): Placement => {
    if (this.placement) {
      return this.placement
    }
    const { plan } = this.subject()
    const view = this.screenView()
    const endpoints = plan ? endpointBoxes(plan, (position) => this.map.project(position)) : null
    this.placement = {
      area: view.area,
      avoid: [
        ...(endpoints ? [...endpoints.pins, ...this.drawn(endpoints.names)] : []),
        ...this.shown.map((callout) => grow(calloutBox(view, callout), MARKER_ROUNDING_PX)),
        ...glyphBoxes(this.map),
        ...this.visible.controls(),
      ],
    }
    return this.placement
  }

  dispose(): void {
    this.callouts.dispose()
  }

  private setCallouts(callouts: Callout[]): void {
    this.shown = callouts
    this.placement = null
    this.callouts.set(callouts)
  }

  private drawn<T>(names: readonly T[]): T[] {
    return names.filter((_, i) => this.named[i])
  }

  private fittingNames(plan: PlanResponse): boolean[] {
    const area = this.visible.area()
    const controls = this.visible.controls()
    return endpointBoxes(plan, (position) => this.map.project(position)).names.map(
      (box) => isInside(box, area) && !controls.some((control) => intersects(box, control)),
    )
  }

  private screenView(): ScreenView {
    const { plan, route } = this.subject()
    const names = plan ? this.drawn(endpointBoxes(plan, (position) => this.map.project(position)).names) : []
    return {
      project: ([lon, lat]) => this.map.project([lon, lat]),
      pins: endpointPositions(plan),
      markers: hazardPositions(route),
      size: calloutSize,
      area: this.visible.area(),
      blocked: [...this.visible.controls(), ...names],
    }
  }
}
