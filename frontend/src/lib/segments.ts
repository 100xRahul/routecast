import type { Position } from '../api/types'
import { at } from './array'
import { cumulativeMiles } from './geo'

export interface MileWindow {
  startMile: number
  endMile: number
}

export interface RouteSegment {
  windowIndex: number
  coordinates: Position[]
}

function segmentIndexAt(cumulative: readonly number[], mile: number): number {
  let lo = 0
  let hi = cumulative.length - 2
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (at(cumulative, mid) <= mile) {
      lo = mid
    } else {
      hi = mid - 1
    }
  }
  return Math.max(0, lo)
}

function pointAt(coords: readonly Position[], cumulative: readonly number[], mile: number): Position {
  const last = coords.length - 1
  if (mile <= 0) {
    return at(coords, 0)
  }
  if (mile >= at(cumulative, last)) {
    return at(coords, last)
  }
  const i = segmentIndexAt(cumulative, mile)
  const [lon0, lat0] = at(coords, i)
  const [lon1, lat1] = at(coords, i + 1)
  const span = at(cumulative, i + 1) - at(cumulative, i)
  const f = span > 0 ? (mile - at(cumulative, i)) / span : 0
  return [lon0 + (lon1 - lon0) * f, lat0 + (lat1 - lat0) * f]
}

// Adjacent segments share their boundary point, so the drawn route has no gaps.
export function splitRouteByWindows(
  coords: readonly Position[],
  windows: readonly MileWindow[],
  totalMiles: number,
): RouteSegment[] {
  if (coords.length < 2) {
    return []
  }
  const cumulative = cumulativeMiles(coords, totalMiles)
  return windows.map((window, windowIndex) => {
    const start = Math.min(Math.max(window.startMile, 0), totalMiles)
    const end = Math.min(Math.max(window.endMile, start), totalMiles)
    const line = [pointAt(coords, cumulative, start)]
    for (let i = segmentIndexAt(cumulative, start) + 1; i < coords.length && at(cumulative, i) < end; i++) {
      if (at(cumulative, i) > start) {
        line.push(at(coords, i))
      }
    }
    line.push(pointAt(coords, cumulative, end))
    return { windowIndex, coordinates: line }
  })
}
