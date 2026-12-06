import {
  type CalendarDateTime,
  fromAbsolute,
  now,
  parseDateTime,
  toZoned,
  type ZonedDateTime,
} from '@internationalized/date'

const pad = (n: number) => String(n).padStart(2, '0')

export type DepartureValue = CalendarDateTime | ZonedDateTime

/** The form keeps naive wall-clock text; the picker shows it in the origin's zone once known. */
export function toDepartureValue(local: string, timeZone: string | undefined): DepartureValue | null {
  try {
    const naive = parseDateTime(local)
    return timeZone ? toZoned(naive, timeZone) : naive
  } catch {
    return null
  }
}

export function toLocalText(value: DepartureValue): string {
  return `${value.year.toString()}-${pad(value.month)}-${pad(value.day)}T${pad(value.hour)}:${pad(value.minute)}`
}

/** The API accepts a departure from 1 hour ago to 7 days ahead. */
export function departureWindow(timeZone: string): { min: ZonedDateTime; max: ZonedDateTime } {
  const current = now(timeZone)
  return { min: current.subtract({ hours: 1 }), max: current.add({ days: 7 }) }
}

/** The current time at the origin as wall-clock text, rounded up to a whole minute. */
export function currentLocalText(timeZone: string, addHours = 0): string {
  const current = now(timeZone)
  const rounded = current.second > 0 || current.millisecond > 0 ? current.add({ minutes: 1 }) : current
  return toLocalText(rounded.add({ hours: addHours }))
}

/** Wall-clock text for an instant in the origin's zone, the shape the departure field keeps. */
export const localTextOf = (utcMs: number, timeZone: string): string =>
  toLocalText(fromAbsolute(utcMs, timeZone))
