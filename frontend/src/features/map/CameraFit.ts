import type { Map as MapLibreMap, PaddingOptions } from 'maplibre-gl'

import type { Position } from '../../api/types'
import type { Box } from './boxes'
import { type Extent, labelPadding } from './fitPadding'
import type { VisibleMap } from './VisibleMap'

const FIT_MAX_ZOOM = 12
// MapLibre's world is 512 px wide at zoom 0, so this is the scale of the deepest fit.
const MAX_SCALE = 512 * 2 ** FIT_MAX_ZOOM
// A window must stay positive or MapLibre computes a NaN camera; any larger minimum would push the routes under what covers the map.
const MIN_WINDOW_PX = 24
// Under this much visible map (the sheet at its full snap) there is nothing to frame the routes in: the camera stays
// where it is, so the map the sheet uncovers is the one it covered.
const MIN_FIT_ROOM_PX = 96
// Layout changes arrive in steps (answer measured, sheet snapped, dock sized); one fit follows the last of them.
const SETTLE_MS = 120
// The fit's own margin around the covered area: a side that moved by no more leaves the framed routes where they were
// visible, so a dock that gains or loses a line while the timeline moves does not move the map.
const TOLERANCE_PX = 16

/** Tags the `moveend` of a fit, so what is laid out against the camera is chosen again for it. */
const FITTED = { fitted: true }
/** Tags the `moveend` of the resize a fit starts with: the camera it ends on is about to change, so nothing is laid out. */
const SIZING = { sizing: true }

export const endsFit = (event: object): boolean => 'fitted' in event
export const sizesForFit = (event: object): boolean => 'sizing' in event

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface Request {
  bounds: [Position, Position]
  extents: Extent[]
}

/**
 * Fits the camera to bounds inside the part of the map the panel, sheet and dock leave visible, in one
 * `fitBounds`. The pins' names stand outside the route points that `fitBounds` frames, so each side's padding
 * also grows by the part of a name that reaches past the bounds on that side.
 */
export class CameraFit {
  padding: PaddingOptions = { top: 56, right: 24, bottom: 24, left: 24 }
  /** The padding the camera was last fitted under. */
  private fitted: PaddingOptions = this.padding
  private last: Request | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  /** A fit's camera move is under way. An interrupted fit still ends with its own `moveend`. */
  private running = false
  /** The latest request found too little visible map to fit in, so the next layout that has room fits it. */
  private deferred = false

  constructor(
    private readonly map: MapLibreMap,
    private readonly visible: VisibleMap,
  ) {}

  request(bounds: Request['bounds'], extents: Extent[], duration: number): void {
    this.last = { bounds, extents }
    clearTimeout(this.timer)
    if (duration === 0) {
      this.apply(this.last, 0)
      return
    }
    this.timer = setTimeout(() => {
      this.timer = undefined
      this.apply({ bounds, extents }, duration)
    }, SETTLE_MS)
  }

  /** Whether a fit is waiting to start or moving the camera, so the camera is not where the labels should be judged. */
  get fitting(): boolean {
    return this.timer !== undefined || this.running
  }

  /** The `moveend` of a fit arrived. */
  ended(): void {
    this.running = false
  }

  /** Fits the most recent request again, for a layout that changed under it. */
  refit(duration: number): void {
    if (this.last) {
      this.request(this.last.bounds, this.last.extents, duration)
    }
  }

  /** Whether the padding moved far enough from the one the camera was fitted under, or a fit is owed, to need a fit. */
  setPadding(padding: PaddingOptions): boolean {
    this.padding = padding
    return (
      this.deferred ||
      (Object.keys(padding) as (keyof PaddingOptions)[]).some(
        (side) => Math.abs((padding[side] ?? 0) - (this.fitted[side] ?? 0)) > TOLERANCE_PX,
      )
    )
  }

  dispose(): void {
    clearTimeout(this.timer)
  }

  /** The window the routes are framed in: the visible map inside the padding, never smaller than the minimum. */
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

  private apply({ bounds, extents }: Request, duration: number): void {
    this.deferred = this.visible.room() < MIN_FIT_ROOM_PX
    if (this.deferred) {
      return
    }
    this.fitted = this.padding
    this.map.resize(SIZING)
    const { clientWidth: width, clientHeight: height } = this.map.getCanvas()
    const window = this.window()
    const names = labelPadding(
      bounds,
      extents,
      { width: window.right - window.left, height: window.bottom - window.top },
      MAX_SCALE,
    )
    this.map.fitBounds(
      bounds,
      {
        padding: {
          top: window.top + names.top,
          right: width - window.right + names.right,
          left: window.left + names.left,
          bottom: height - window.bottom + names.bottom,
        },
        duration: reducedMotion() ? 0 : duration,
        maxZoom: FIT_MAX_ZOOM,
      },
      FITTED,
    )
    this.running = this.map.isMoving()
  }
}
