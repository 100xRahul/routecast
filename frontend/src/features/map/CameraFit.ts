import type { LngLatBoundsLike, Map as MapLibreMap, PaddingOptions } from 'maplibre-gl'

import type { PlanResponse } from '../../api/types'
import { type Box, endpointBoxes, estimatedLabelRoom } from './camera'

const FIT_MAX_ZOOM = 12
const MIN_WINDOW_PX = 120
const CORRECTION_MS = 400
// Layout changes arrive in steps (answer measured, sheet snapped, dock sized); one fit follows the last of them.
const SETTLE_MS = 120
const MAX_CORRECTIONS = 3

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Fits the camera to bounds inside the part of the map the panel, sheet and dock leave visible. The fit waits for
 * the layout to settle, then checks where the endpoint name boxes landed and widens the padding until they fit.
 */
export class CameraFit {
  padding: PaddingOptions = { top: 56, right: 24, bottom: 24, left: 24 }
  private target: { bounds: LngLatBoundsLike } | null = null
  private extra: Box = { left: 0, top: 0, right: 0, bottom: 0 }
  private corrections = 0
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly map: MapLibreMap,
    private readonly plan: () => PlanResponse | null,
    private readonly onFit: () => void,
  ) {
    map.on('movestart', this.onMoveStart)
    map.on('moveend', this.onMoveEnd)
  }

  request(bounds: LngLatBoundsLike, duration: number): void {
    this.target = { bounds }
    this.extra = { left: 0, top: 0, right: 0, bottom: 0 }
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
    if (!plan || !this.target || this.corrections >= MAX_CORRECTIONS) {
      return
    }
    const { clientWidth: width, clientHeight: height } = this.map.getCanvas()
    const { left = 0, top = 0, bottom = 0 } = this.padding
    const right = this.rightInset()
    const over: Box = { left: 0, top: 0, right: 0, bottom: 0 }
    for (const box of endpointBoxes(plan, ([lon, lat]) => this.map.project([lon, lat]))) {
      over.left = Math.max(over.left, left + this.extra.left - box.left)
      over.top = Math.max(over.top, top + this.extra.top - box.top)
      over.right = Math.max(over.right, box.right - (width - right))
      over.bottom = Math.max(over.bottom, box.bottom - (height - bottom - this.extra.bottom))
    }
    if (Math.max(over.left, over.top, over.right, over.bottom) < 1) {
      return
    }
    this.corrections += 1
    this.extra = {
      left: this.extra.left + Math.ceil(over.left),
      top: this.extra.top + Math.ceil(over.top),
      right: right + Math.ceil(over.right) - (this.padding.right ?? 0),
      bottom: this.extra.bottom + Math.ceil(over.bottom),
    }
    this.apply(this.target.bounds, CORRECTION_MS)
  }

  private rightInset(): number {
    return Math.max((this.padding.right ?? 0) + this.extra.right, estimatedLabelRoom())
  }

  /** Padding that leaves no visible area makes MapLibre compute a NaN camera, so keep a minimum window. */
  private apply(bounds: LngLatBoundsLike, duration: number): void {
    this.map.resize()
    const { clientWidth: width, clientHeight: height } = this.map.getCanvas()
    const left = (this.padding.left ?? 0) + this.extra.left
    const right = this.rightInset()
    const top = (this.padding.top ?? 0) + this.extra.top
    const bottom = (this.padding.bottom ?? 0) + this.extra.bottom
    this.onFit()
    this.map.fitBounds(bounds, {
      padding: {
        top,
        right,
        left: Math.max(0, Math.min(left, width - right - MIN_WINDOW_PX)),
        bottom: Math.max(0, Math.min(bottom, height - top - MIN_WINDOW_PX)),
      },
      duration: reducedMotion() ? 0 : duration,
      maxZoom: FIT_MAX_ZOOM,
    })
  }
}
