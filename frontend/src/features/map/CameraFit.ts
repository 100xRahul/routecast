import {
  LngLatBounds,
  type LngLatBoundsLike,
  type Map as MapLibreMap,
  type PaddingOptions,
} from 'maplibre-gl'

import type { PlanResponse } from '../../api/types'
import { type Box, endpointBoxes } from './camera'

const FIT_MAX_ZOOM = 12
const MIN_WINDOW_PX = 120
const CORRECTION_MS = 400
// Layout changes arrive in steps (answer measured, sheet snapped, dock sized); one fit follows the last of them.
const SETTLE_MS = 120
const MAX_CORRECTIONS = 3
// How far the routes and their names may be from filling the padded window or from its centre, as a share of it.
const TOLERANCE = 0.015

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Fits the camera to bounds inside the part of the map the panel, sheet and dock leave visible. The fit waits for
 * the layout to settle, then measures the routes together with the endpoint names and refits to that box until it
 * fills the window, because the names stand outside the route points that `fitBounds` frames.
 */
export class CameraFit {
  padding: PaddingOptions = { top: 56, right: 24, bottom: 24, left: 24 }
  private target: LngLatBounds | null = null
  private last: LngLatBoundsLike | null = null
  private corrections = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private resizing = false

  constructor(
    private readonly map: MapLibreMap,
    private readonly plan: () => PlanResponse | null,
    private readonly onFit: () => void,
  ) {
    map.on('movestart', this.onMoveStart)
    map.on('moveend', this.onMoveEnd)
  }

  request(bounds: LngLatBoundsLike, duration: number): void {
    this.target = LngLatBounds.convert(bounds)
    this.last = bounds
    this.corrections = 0
    clearTimeout(this.timer)
    if (duration === 0) {
      this.apply(bounds, 0)
      return
    }
    this.timer = setTimeout(() => {
      this.apply(bounds, duration)
    }, SETTLE_MS)
  }

  /** Fits the most recent request again, for a layout that changed under it. */
  refit(duration: number): void {
    if (this.last) {
      this.request(this.last, duration)
    }
  }

  /** Whether the padding differs from the one in use; the new one is kept either way. */
  setPadding(padding: PaddingOptions): boolean {
    const same = (Object.keys(padding) as (keyof PaddingOptions)[]).every(
      (side) => padding[side] === this.padding[side],
    )
    this.padding = padding
    return !same
  }

  dispose(): void {
    clearTimeout(this.timer)
    this.map.off('movestart', this.onMoveStart)
    this.map.off('moveend', this.onMoveEnd)
  }

  /** A drag or zoom by the user ends any pending correction, so it never pulls the map back. */
  private readonly onMoveStart = (event: { originalEvent?: unknown }): void => {
    if (event.originalEvent) {
      this.target = null
    }
  }

  private readonly onMoveEnd = (): void => {
    const plan = this.plan()
    if (this.resizing || !plan || !this.target || this.corrections >= MAX_CORRECTIONS) {
      return
    }
    const window = this.window()
    const southWest = this.map.project(this.target.getSouthWest())
    const northEast = this.map.project(this.target.getNorthEast())
    const union: Box = { left: southWest.x, top: northEast.y, right: northEast.x, bottom: southWest.y }
    for (const box of endpointBoxes(plan, ([lon, lat]) => this.map.project([lon, lat]))) {
      union.left = Math.min(union.left, box.left)
      union.top = Math.min(union.top, box.top)
      union.right = Math.max(union.right, box.right)
      union.bottom = Math.max(union.bottom, box.bottom)
    }
    const windowWidth = window.right - window.left
    const windowHeight = window.bottom - window.top
    const fill = Math.max((union.right - union.left) / windowWidth, (union.bottom - union.top) / windowHeight)
    const off = Math.max(
      Math.abs(union.left + union.right - window.left - window.right) / (2 * windowWidth),
      Math.abs(union.top + union.bottom - window.top - window.bottom) / (2 * windowHeight),
    )
    if (Math.abs(fill - 1) < TOLERANCE && off < TOLERANCE) {
      return
    }
    this.corrections += 1
    this.apply(
      new LngLatBounds(
        this.map.unproject([union.left, union.bottom]),
        this.map.unproject([union.right, union.top]),
      ),
      CORRECTION_MS,
    )
  }

  /** Padding that leaves no visible area makes MapLibre compute a NaN camera, so keep a minimum window. */
  private window(): Box {
    const { clientWidth: width, clientHeight: height } = this.map.getCanvas()
    const { left = 0, right = 0, top = 0, bottom = 0 } = this.padding
    return {
      left: Math.max(0, Math.min(left, width - right - MIN_WINDOW_PX)),
      top,
      right: width - right,
      bottom: height - Math.max(0, Math.min(bottom, height - top - MIN_WINDOW_PX)),
    }
  }

  private apply(bounds: LngLatBoundsLike, duration: number): void {
    // `resize` ends in a `moveend` of its own, which is not the end of this fit and must not trigger a correction.
    this.resizing = true
    this.map.resize()
    this.resizing = false
    const { clientWidth: width, clientHeight: height } = this.map.getCanvas()
    const window = this.window()
    this.onFit()
    this.map.fitBounds(bounds, {
      padding: {
        top: window.top,
        right: width - window.right,
        left: window.left,
        bottom: height - window.bottom,
      },
      duration: reducedMotion() ? 0 : duration,
      maxZoom: FIT_MAX_ZOOM,
    })
  }
}
