import type { RiskLevel, Route } from '../../api/types'
import { FRAME_COUNT, frameTimeMs, hoursSinceStart } from '../../lib/frames'
import { formatWeekday, localDay } from '../../lib/time'

export const SPAN_HOURS = FRAME_COUNT - 1
const MAJOR_EVERY_HOURS = 6
const MIDNIGHT_CLEARANCE_HOURS = 3

export interface AxisLabel {
  hour: number
  text: string
}

/** Elapsed-hour majors and a weekday at each local midnight; a major that would touch a day name yields. */
export function axisLabels(startUtc: string, timeZone: string): AxisLabel[] {
  const day = (hour: number) => localDay(new Date(frameTimeMs(startUtc, hour)).toISOString(), timeZone)
  const midnights: AxisLabel[] = []
  for (let hour = 1; hour <= SPAN_HOURS; hour++) {
    if (day(hour) !== day(hour - 1)) {
      midnights.push({ hour, text: formatWeekday(frameTimeMs(startUtc, hour), timeZone) })
    }
  }
  const majors: AxisLabel[] = []
  for (let hour = 0; hour <= SPAN_HOURS; hour += MAJOR_EVERY_HOURS) {
    if (!midnights.some((m) => Math.abs(m.hour - hour) < MIDNIGHT_CLEARANCE_HOURS)) {
      majors.push({ hour, text: `+${hour.toString()} h` })
    }
  }
  return [...majors, ...midnights].sort((a, b) => a.hour - b.hour)
}

export interface TrackMarks {
  departure: number | null
  arrival: number | null
  rests: { from: number; to: number }[]
  checkpoints: { index: number; hour: number; level: RiskLevel }[]
}

const inSpan = (hour: number) => hour >= 0 && hour <= SPAN_HOURS

/** Where the selected route's own times fall on the 48-hour track; nothing outside it is extrapolated. */
export function trackMarks(route: Route, startUtc: string): TrackMarks {
  const hourOf = (iso: string) => hoursSinceStart(startUtc, Date.parse(iso))
  const departure = hourOf(route.departure_utc)
  const arrival = hourOf(route.arrival_utc)
  return {
    departure: inSpan(departure) ? departure : null,
    arrival: inSpan(arrival) ? arrival : null,
    rests: route.rest_stops
      .map((stop) => ({
        from: Math.max(0, hourOf(stop.start_utc)),
        to: Math.min(SPAN_HOURS, hourOf(stop.end_utc)),
      }))
      .filter((rest) => rest.from < rest.to),
    checkpoints: route.checkpoints
      .map((cp) => ({ index: cp.index, hour: hourOf(cp.eta_utc), level: cp.risk.level }))
      .filter((cp) => inSpan(cp.hour)),
  }
}
