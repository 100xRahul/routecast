import type { RiskLevel, Route } from '../../api/types'
import { FRAME_COUNT, frameTimeMs, hoursSinceStart } from '../../lib/frames'
import { formatWeekday, localDay } from '../../lib/time'

export const SPAN_HOURS = FRAME_COUNT - 1
const MAJOR_EVERY_HOURS = 6
const SEVERE_INDEX = 3
const HIGH_INDEX = 2
// Plex Sans at 0.75 rem with tabular figures averages just under 7 px a character at 16 px to the rem, and
// grows with the text size; labels need a little air.
const LABEL_CHAR_REM = 0.4375
const LABEL_AIR_PX = 8
/** Majors by how much they matter after the ends: every 24 h, then every 12 h, then every 6 h. */
const MAJOR_PRIORITY_HOURS = [24, 12, 6]
/** Shapes are 12 px wide; this leaves a clear gap between two of them. */
const SHAPE_GAP_PX = 16

export interface AxisLabel {
  hour: number
  text: string
  /** Left edge in px from the start of the track, clamped so the label never leaves it. */
  left: number
  width: number
}

interface Candidate {
  hour: number
  text: string
}

/** The coarsest step that `hour` is a multiple of, so +24 h outranks +12 h and +12 h outranks +6 h. */
const majorRank = (hour: number) => MAJOR_PRIORITY_HOURS.findIndex((step) => hour % step === 0)

/**
 * Elapsed-hour majors and a weekday at each local midnight, placed on a track `trackPx` wide with text
 * `remPx` to the rem. The ends come first, +0 h and then the forecast's end ("+48 h", or "End" where only
 * that fits), so the track never stops unlabelled; then the weekdays, then the other majors from the
 * coarsest step down, so a track that is short for its text thins towards +24 h. A label that would touch
 * one already placed, or leave the track, is dropped. Edge labels slide inwards instead of clipping.
 */
export function axisLabels(startUtc: string, timeZone: string, trackPx: number, remPx = 16): AxisLabel[] {
  const day = (hour: number) => localDay(new Date(frameTimeMs(startUtc, hour)).toISOString(), timeZone)
  const midnights: Candidate[] = []
  for (let hour = 1; hour <= SPAN_HOURS; hour++) {
    if (day(hour) !== day(hour - 1)) {
      midnights.push({ hour, text: formatWeekday(frameTimeMs(startUtc, hour), timeZone) })
    }
  }
  const inner: Candidate[] = []
  for (let hour = MAJOR_EVERY_HOURS; hour < SPAN_HOURS; hour += MAJOR_EVERY_HOURS) {
    inner.push({ hour, text: `+${hour.toString()} h` })
  }
  inner.sort((a, b) => majorRank(a.hour) - majorRank(b.hour) || a.hour - b.hour)

  const placed: AxisLabel[] = []
  const place = (candidate: Candidate) => {
    const width = candidate.text.length * LABEL_CHAR_REM * remPx
    if (width > trackPx) {
      return false
    }
    const centre = (candidate.hour / SPAN_HOURS) * trackPx
    const left = Math.min(Math.max(centre - width / 2, 0), trackPx - width)
    const clear = placed.every(
      (other) => left >= other.left + other.width + LABEL_AIR_PX || other.left >= left + width + LABEL_AIR_PX,
    )
    if (clear) {
      placed.push({ ...candidate, left, width })
    }
    return clear
  }
  place({ hour: 0, text: '+0 h' })
  if (!place({ hour: SPAN_HOURS, text: `+${SPAN_HOURS.toString()} h` })) {
    place({ hour: SPAN_HOURS, text: 'End' })
  }
  for (const candidate of [...midnights, ...inner]) {
    place(candidate)
  }
  return placed.sort((a, b) => a.hour - b.hour)
}

/** Consecutive checkpoints of one level. Runs of different levels are never joined. */
export interface Run {
  level: RiskLevel
  levelIndex: number
  startHour: number
  endHour: number
  count: number
}

export interface TrackMarks {
  departure: number | null
  arrival: number | null
  rests: { from: number; to: number }[]
  runs: Run[]
}

const inSpan = (hour: number) => hour >= 0 && hour <= SPAN_HOURS

/** Where the selected route's own times fall on the 48-hour track; nothing outside it is extrapolated. */
export function trackMarks(route: Route, startUtc: string): TrackMarks {
  const hourOf = (iso: string) => hoursSinceStart(startUtc, Date.parse(iso))
  const departure = hourOf(route.departure_utc)
  const arrival = hourOf(route.arrival_utc)
  const runs: Run[] = []
  for (const cp of route.checkpoints) {
    const hour = hourOf(cp.eta_utc)
    if (!inSpan(hour)) {
      continue
    }
    const last = runs[runs.length - 1]
    if (last?.level === cp.risk.level) {
      last.endHour = hour
      last.count += 1
    } else {
      runs.push({
        level: cp.risk.level,
        levelIndex: cp.risk.level_index,
        startHour: hour,
        endHour: hour,
        count: 1,
      })
    }
  }
  return {
    departure: inSpan(departure) ? departure : null,
    arrival: inSpan(arrival) ? arrival : null,
    rests: route.rest_stops
      .map((stop) => ({
        from: Math.max(0, hourOf(stop.start_utc)),
        to: Math.min(SPAN_HOURS, hourOf(stop.end_utc)),
      }))
      .filter((rest) => rest.from < rest.to),
    runs,
  }
}

/**
 * The runs that carry a shape at their start: High and worse, thinned so shapes keep clear of each
 * other on a `trackPx`-wide track. The first Severe or worse run is kept before any other, then the
 * worse level wins, so thinning can never remove the first hard hazard.
 */
export function shapedRuns(runs: readonly Run[], trackPx: number): Run[] {
  const minGapHours = (SHAPE_GAP_PX / trackPx) * SPAN_HOURS
  const hot = runs.filter((run) => run.levelIndex >= HIGH_INDEX)
  const firstSevere = hot.find((run) => run.levelIndex >= SEVERE_INDEX)
  const byPriority = [...hot].sort(
    (a, b) =>
      Number(b === firstSevere) - Number(a === firstSevere) ||
      b.levelIndex - a.levelIndex ||
      a.startHour - b.startHour,
  )
  const kept: Run[] = []
  for (const run of byPriority) {
    if (kept.every((other) => Math.abs(other.startHour - run.startHour) >= minGapHours)) {
      kept.push(run)
    }
  }
  return kept.sort((a, b) => a.startHour - b.startHour)
}
