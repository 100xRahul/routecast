import { getDtf, zoneAbbr } from './tz'

const intFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

export function formatInt(n: number): string {
  return intFmt.format(n)
}

export function formatMiles(n: number, digits = 1): string {
  return `${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })} mi`
}

/** `47575` → `13 h 13 min`; `2520` → `42 min`. Rounded to the nearest minute. */
export function formatDuration(seconds: number): string {
  const totalMin = Math.max(0, Math.round(seconds / 60))
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) return `${m} min`
  return `${h} h ${String(m).padStart(2, '0')} min`
}

type PartType = Intl.DateTimeFormatPartTypes

function partsOf(utcMs: number, timeZone: string, options: Intl.DateTimeFormatOptions) {
  const parts = getDtf(timeZone, options).formatToParts(new Date(utcMs))
  const get = (t: PartType) => parts.find((p) => p.type === t)?.value ?? ''
  return get
}

const TIME_OPTS: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', hour12: true }

function clock(utcMs: number, tz: string): string {
  const get = partsOf(utcMs, tz, TIME_OPTS)
  return `${get('hour')}:${get('minute')} ${get('dayPeriod')}`
}

/** `6:00 AM CST` */
export function formatTimeZone(iso: string, timeZone: string): string {
  const ms = Date.parse(iso)
  return `${clock(ms, timeZone)} ${zoneAbbr(ms, timeZone)}`
}

/** `Mon, Dec 7 · 6:00 AM CST` */
export function formatDateTimeZone(iso: string, timeZone: string): string {
  const ms = Date.parse(iso)
  const get = partsOf(ms, timeZone, { weekday: 'short', month: 'short', day: 'numeric' })
  return `${get('weekday')}, ${get('month')} ${get('day')} · ${clock(ms, timeZone)} ${zoneAbbr(ms, timeZone)}`
}

/** `Tue 2:00 PM CST` */
export function formatSliderTime(iso: string, timeZone: string): string {
  const ms = Date.parse(iso)
  const get = partsOf(ms, timeZone, { weekday: 'short' })
  return `${get('weekday')} ${clock(ms, timeZone)} ${zoneAbbr(ms, timeZone)}`
}

/** Next full hour from `now`, as a `datetime-local` value (`YYYY-MM-DDTHH:00`, browser-local). */
export function nextFullHourLocal(now: Date = new Date()): string {
  const d = new Date(now)
  d.setMinutes(0, 0, 0)
  d.setHours(d.getHours() + 1)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:00`
}

/** `America/Chicago (CST)` for a naive local departure string in that zone. */
export function describeZone(timeZone: string, utcMs: number): string {
  return `${timeZone} (${zoneAbbr(utcMs, timeZone)})`
}

export function formatNumber(n: number, digits: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}
