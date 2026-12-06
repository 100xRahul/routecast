import type { Route } from '../api/types'
import { formatDuration, milesText } from './format'
import { LEVEL_LABEL } from './risk'

const MIN_MILES = 0.5
const MIN_SECONDS = 30

const signed = (value: number) => (value < 0 ? '−' : '+')

/** How a route differs from the recommended one, as short labelled phrases; equal figures are left out. */
export function routeDeltas(route: Route, winner: Route): string[] {
  const out: string[] = []
  for (const level of ['no_travel', 'severe', 'high'] as const) {
    const diff = route.risk_summary.miles_by_level[level] - winner.risk_summary.miles_by_level[level]
    if (Math.abs(diff) >= MIN_MILES) {
      out.push(`${signed(diff)}${milesText(Math.abs(diff))} mi ${LEVEL_LABEL[level]}`)
    }
  }
  const seconds = route.trip_time_s - winner.trip_time_s
  if (Math.abs(seconds) >= MIN_SECONDS) {
    out.push(`${signed(seconds)}${formatDuration(Math.abs(seconds))} trip`)
  }
  return out
}
