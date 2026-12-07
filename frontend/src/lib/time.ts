import { getDtf, zoneAbbr, zoneOffsetMs } from './tz'

const MINUTE_MS = 60_000
const DAY_MS = 86_400_000

/** Clock times show the nearest minute, as durations do, so a departure plus a shown duration is the shown arrival. */
function toMinute(utcMs: number): number {
  return Math.round(utcMs / MINUTE_MS) * MINUTE_MS
}

const minuteOf = (iso: string): number => toMinute(Date.parse(iso))

type Part = (type: Intl.DateTimeFormatPartTypes) => string

function parts(utcMs: number, timeZone: string, options: Intl.DateTimeFormatOptions): Part {
  const list = getDtf(timeZone, options).formatToParts(new Date(toMinute(utcMs)))
  return (type) => list.find((p) => p.type === type)?.value ?? ''
}

/** `6:00 AM`, without the zone. */
export function formatTimeOfDay(utcMs: number, timeZone: string): string {
  const get = parts(utcMs, timeZone, { hour: 'numeric', minute: '2-digit', hour12: true })
  return `${get('hour')}:${get('minute')} ${get('dayPeriod')}`
}

function weekday(utcMs: number, timeZone: string): string {
  return parts(utcMs, timeZone, { weekday: 'short' })('weekday')
}

/** Calendar day number in the zone, so day differences ignore the time of day. */
function dayNumber(utcMs: number, timeZone: string): number {
  const shown = toMinute(utcMs)
  return Math.floor((shown + zoneOffsetMs(shown, timeZone)) / DAY_MS)
}

/** `UTC−6`, `UTC+5:30`. Uses a true minus sign. */
export function formatUtcOffset(timeZone: string, utcMs: number): string {
  const minutes = Math.round(zoneOffsetMs(utcMs, timeZone) / MINUTE_MS)
  const sign = minutes < 0 ? '−' : '+'
  const abs = Math.abs(minutes)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  return `UTC${sign}${h.toString()}${m ? `:${m.toString().padStart(2, '0')}` : ''}`
}

/** `Central Time, CST` */
export function formatZoneName(timeZone: string, utcMs: number): string {
  const name = parts(utcMs, timeZone, { timeZoneName: 'longGeneric' })('timeZoneName')
  return `${name}, ${zoneAbbr(utcMs, timeZone)}`
}

interface ZoneOption {
  /** False inside a view whose first timestamp already established this zone. */
  withZone?: boolean
}

const showZone = ({ withZone = true }: ZoneOption) => withZone

/** `6:00 AM CST` */
export function formatClock(iso: string, timeZone: string, options: ZoneOption = {}): string {
  const ms = minuteOf(iso)
  const zone = showZone(options) ? ` ${zoneAbbr(ms, timeZone)}` : ''
  return `${formatTimeOfDay(ms, timeZone)}${zone}`
}

function relativeDay(gap: number): string | undefined {
  if (gap === 0) {
    return 'Today'
  }
  return gap === 1 ? 'Tomorrow' : undefined
}

interface WhenOptions extends ZoneOption {
  nowMs?: number
  withOffset?: boolean
}

/** `Today 6:00 AM CST`, `Tomorrow 9:20 AM MST` or `Tue 9:20 AM MST`, optionally with `(UTC−7)`. */
export function formatWhen(iso: string, timeZone: string, options: WhenOptions = {}): string {
  const ms = minuteOf(iso)
  const gap = dayNumber(ms, timeZone) - dayNumber(options.nowMs ?? Date.now(), timeZone)
  const day = relativeDay(gap) ?? weekday(ms, timeZone)
  const offset = options.withOffset ? ` (${formatUtcOffset(timeZone, ms)})` : ''
  return `${day} ${formatClock(iso, timeZone, options)}${offset}`
}

/** `Tue` */
export const formatWeekday = (utcMs: number, timeZone: string): string => weekday(utcMs, timeZone)

/** `Tue 2:00 PM CST`, always with the weekday. */
export function formatWeekdayClock(iso: string, timeZone: string, options: ZoneOption = {}): string {
  return `${weekday(minuteOf(iso), timeZone)} ${formatClock(iso, timeZone, options)}`
}

/** `9:20–10:05 AM CST`; crosses AM/PM or midnight only when it has to. */
export function formatTimeRange(
  startIso: string,
  endIso: string,
  timeZone: string,
  options: ZoneOption = {},
): string {
  const start = minuteOf(startIso)
  const end = minuteOf(endIso)
  const abbr = showZone(options) ? ` ${zoneAbbr(end, timeZone)}` : ''
  if (dayNumber(start, timeZone) !== dayNumber(end, timeZone)) {
    return `${weekday(start, timeZone)} ${formatTimeOfDay(start, timeZone)} to ${weekday(end, timeZone)} ${formatTimeOfDay(end, timeZone)}${abbr}`
  }
  const a = formatTimeOfDay(start, timeZone)
  const b = formatTimeOfDay(end, timeZone)
  const samePeriod = a.slice(-2) === b.slice(-2)
  return `${samePeriod ? a.slice(0, -3) : a}–${b}${abbr}`
}

/** `Mon Dec 7, 6:00 AM CST`: the full date for places that compare two plans. */
export function formatFullWhen(iso: string, timeZone: string, options: ZoneOption = {}): string {
  const ms = minuteOf(iso)
  const get = parts(ms, timeZone, { month: 'short', day: 'numeric' })
  return `${weekday(ms, timeZone)} ${get('month')} ${get('day')}, ${formatClock(iso, timeZone, options)}`
}

/** `Tuesday, Dec 8`: the day header when an itinerary crosses local midnight. */
export function formatDayHeader(iso: string, timeZone: string): string {
  const get = parts(minuteOf(iso), timeZone, { weekday: 'long', month: 'short', day: 'numeric' })
  return `${get('weekday')}, ${get('month')} ${get('day')}`
}

/** Local calendar day key, to see where the date changes. */
export const localDay = (iso: string, timeZone: string): number => dayNumber(minuteOf(iso), timeZone)

/** The ETAs of a stretch's first and last checkpoint; each end keeps its own zone when they differ. */
export function formatEtaRange(
  startIso: string,
  startZone: string,
  endIso: string,
  endZone: string,
  referenceZone?: string,
): string {
  // Cross-zone ranges keep both abbreviations; in one zone, the first timestamp of the view can carry it for the rest.
  const zoneOption = { withZone: referenceZone !== startZone }
  if (startIso === endIso) {
    return formatClock(startIso, startZone, zoneOption)
  }
  if (startZone === endZone) {
    return formatTimeRange(startIso, endIso, startZone, zoneOption)
  }
  return `${formatClock(startIso, startZone)} to ${formatClock(endIso, endZone)}`
}
