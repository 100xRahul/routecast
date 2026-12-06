import type { Position, RouteTrack } from '../api/types'
import { at } from './array'

// Point i is the truck at departure + i * step_s; the last point is the destination at arrival.
export function interpolateTrack(
  track: RouteTrack,
  departureMs: number,
  arrivalMs: number,
  tMs: number,
): Position {
  const { points } = track
  const last = points.length - 1
  if (last === 0 || tMs <= departureMs) {
    return at(points, 0)
  }
  if (tMs >= arrivalMs) {
    return at(points, last)
  }
  const stepMs = track.step_s * 1000
  const i = Math.min(last - 1, Math.floor((tMs - departureMs) / stepMs))
  const t0 = departureMs + i * stepMs
  const t1 = i + 1 === last ? arrivalMs : t0 + stepMs
  const f = Math.min(1, Math.max(0, (tMs - t0) / (t1 - t0)))
  const [lon0, lat0] = at(points, i)
  const [lon1, lat1] = at(points, i + 1)
  return [lon0 + (lon1 - lon0) * f, lat0 + (lat1 - lat0) * f]
}

const LOOK_MS = 60_000

function bearingBetween(from: Position, to: Position): number | null {
  const dx = (to[0] - from[0]) * Math.cos(((from[1] + to[1]) / 2) * (Math.PI / 180))
  const dy = to[1] - from[1]
  if (dx === 0 && dy === 0) {
    return null
  }
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360
}

/** Compass bearing of travel at a time, or null while the truck is not moving (a stop, or parked). */
export function bearingAt(
  track: RouteTrack,
  departureMs: number,
  arrivalMs: number,
  tMs: number,
): number | null {
  const here = interpolateTrack(track, departureMs, arrivalMs, tMs)
  const ahead = bearingBetween(here, interpolateTrack(track, departureMs, arrivalMs, tMs + LOOK_MS))
  return ahead ?? bearingBetween(interpolateTrack(track, departureMs, arrivalMs, tMs - LOOK_MS), here)
}
