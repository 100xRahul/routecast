import type { Map as MapLibreMap } from 'maplibre-gl'

import type { PlanResponse, Route } from '../../api/types'
import type { Theme } from '../../lib/theme'
import { type Box, grow } from './boxes'
import { type Callout, calloutBox, calloutsStillFit, type ScreenView } from './calloutBoxes'
import { CalloutMarkers, calloutSize } from './CalloutMarkers'
import { calloutAnchors } from './callouts'
import { chooseNameSides, endpointBoxes, type NameSide } from './camera'
import { emptyCollection, endpointsCollection } from './geojson'
import { glyphBoxes, routeEvidenceBoxes } from './glyphBoxes'
import type { MapHandlers } from './interactions'
import { SRC } from './layerIds'
import { setGeoJson } from './layers'
import type { Placement } from './PositionMarker'
import type { VisibleMap } from './VisibleMap'

// MapLibre puts an HTML marker on a whole pixel, up to this far from where the callout was worked out.
const MARKER_ROUNDING_PX = 1
// Air a callout keeps from the evidence it must not hide: a stop's badge and a glyph are drawn a pixel or two past
// the box worked out for them.
const EVIDENCE_AIR_PX = 2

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
  /** The side of its pin where each endpoint's place name is drawn now, or null where it is not. */
  private named: readonly (NameSide | null)[] = []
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

  /** The estimated-position label is drawn over these routes' callouts: they stay chosen but are not drawn. */
  hideCallouts(routeIds: ReadonlySet<string>): void {
    this.callouts.hide(routeIds)
  }

  /** A place name is drawn on the first side of its pin where all of it fits in the visible map; the pin always is. */
  pushEndpoints(force = false): void {
    const { plan } = this.subject()
    const named = plan ? this.nameSides(plan) : []
    if (!force && named.length === this.named.length && named.every((side, i) => side === this.named[i])) {
      return
    }
    this.named = named
    setGeoJson(this.map, SRC.endpoints, plan ? endpointsCollection(plan, named) : emptyCollection())
  }

  /** Another route is selected, so the callouts shown are for the wrong one. */
  reselect(): void {
    this.setCallouts([])
    this.showCallouts(true)
  }

  /**
   * The callouts, chosen against the camera as it is now. The ones shown are kept while they still fit; `force`
   * chooses again, because the routes moved under them. With no visible map at all (the full sheet) there is
   * nothing to choose against, so the last choice stays on its routes for the camera move out of that state.
   */
  showCallouts(force: boolean): void {
    const { plan, selectedId } = this.subject()
    if (!plan) {
      return
    }
    const view = this.screenView()
    if (view.area.right <= view.area.left || view.area.bottom <= view.area.top) {
      return
    }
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
        ...glyphBoxes(this.map),
        ...this.visible.controls(),
      ],
      callouts: this.shown.map((callout) => ({
        routeId: callout.routeId,
        selected: callout.selected,
        box: grow(calloutBox(view, callout), MARKER_ROUNDING_PX),
      })),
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

  /** The boxes of the names drawn now. */
  private drawn(names: readonly Record<NameSide, Box>[]): Box[] {
    return names.flatMap((sides, i) => {
      const side = this.named[i]
      return side ? [sides[side]] : []
    })
  }

  private nameSides(plan: PlanResponse): (NameSide | null)[] {
    const { pins, names } = endpointBoxes(plan, (position) => this.map.project(position))
    return chooseNameSides(names, pins, this.visible.area(), this.visible.controls())
  }

  private screenView(): ScreenView {
    const { plan, route } = this.subject()
    const endpoints = plan ? endpointBoxes(plan, (position) => this.map.project(position)) : null
    const evidence = [
      ...(endpoints?.pins ?? []),
      ...glyphBoxes(this.map, true),
      ...routeEvidenceBoxes(this.map, route),
    ].map((box) => grow(box, EVIDENCE_AIR_PX))
    return {
      project: ([lon, lat]) => this.map.project([lon, lat]),
      size: calloutSize,
      area: this.visible.area(),
      blocked: [...this.visible.controls(), ...(endpoints ? this.drawn(endpoints.names) : []), ...evidence],
    }
  }
}
