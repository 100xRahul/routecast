import type { RiskLevel, Route } from '../api/types'
import { at } from './array'

const HOUR_MS = 3_600_000
export const FRAME_COUNT = 49

export const frameTimeMs = (startUtc: string, hour: number): number => Date.parse(startUtc) + hour * HOUR_MS

/** Fractional hours from frame 0; the departure sits between frames because frame 0 is the floored hour. */
export const hoursSinceStart = (startUtc: string, tMs: number): number =>
  (tMs - Date.parse(startUtc)) / HOUR_MS

interface Knot {
  t: number
  mile: number
}

/** Time to mile knots: every checkpoint ETA, plus both ends of each stop so the truck holds still. */
function knotsOf(route: Route): Knot[] {
  const knots: Knot[] = route.checkpoints.map((cp) => ({ t: Date.parse(cp.eta_utc), mile: cp.mile }))
  for (const stop of route.rest_stops) {
    knots.push(
      { t: Date.parse(stop.start_utc), mile: stop.mile },
      { t: Date.parse(stop.end_utc), mile: stop.mile },
    )
  }
  return knots.sort((a, b) => a.t - b.t || a.mile - b.mile)
}

export function mileAtTime(route: Route, tMs: number): number {
  const knots = knotsOf(route)
  const first = at(knots, 0)
  const last = at(knots, knots.length - 1)
  if (tMs <= first.t) {
    return first.mile
  }
  if (tMs >= last.t) {
    return last.mile
  }
  const i = knots.findIndex((knot) => knot.t > tMs)
  const a = at(knots, i - 1)
  const b = at(knots, i)
  return a.mile + ((b.mile - a.mile) * (tMs - a.t)) / (b.t - a.t)
}

/** The risk level of the checkpoint window the truck is in at a given time. */
export function levelAtTime(route: Route, tMs: number): RiskLevel {
  const mile = mileAtTime(route, tMs)
  const owner = route.checkpoints.find((cp) => mile >= cp.window_start_mile && mile < cp.window_end_mile)
  return (owner ?? at(route.checkpoints, route.checkpoints.length - 1)).risk.level
}
