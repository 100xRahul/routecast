import type { LabelledPoint, PlanRequest } from '../../api/types'
import { haversineMiles } from '../../lib/geo'
import { zonedLocalToUtcMs } from '../../lib/tz'

export interface Place extends LabelledPoint {
  timezone?: string
}

export type IntervalMiles = PlanRequest['interval_miles']

export interface TripFormValues {
  origin: Place | null
  destination: Place | null
  departureLocal: string
  loadWeightLb: number | null
  intervalMiles: IntervalMiles
  applyHos: boolean
}

type FieldName = 'origin' | 'destination' | 'departure_local' | 'load_weight_lb' | 'interval_miles'
export type FieldErrors = Partial<Record<FieldName, string>>

export const MAX_LOAD_LB = 80_000
const MIN_SEPARATION_MILES = 1
const HOUR_MS = 3_600_000
const MAX_DEPARTURE_AHEAD_MS = 7 * 24 * HOUR_MS

function validateDeparture(values: TripFormValues, nowMs: number): string | undefined {
  if (!values.departureLocal) {
    return 'Enter a departure date and time.'
  }
  const zone = values.origin?.timezone
  if (!zone) {
    return undefined
  }
  const departureMs = zonedLocalToUtcMs(values.departureLocal, zone)
  if (departureMs === null) {
    return 'Enter a valid departure date and time.'
  }
  if (departureMs < nowMs - HOUR_MS) {
    return 'Departure cannot be more than 1 hour in the past.'
  }
  if (departureMs > nowMs + MAX_DEPARTURE_AHEAD_MS) {
    return 'Departure must be within the next 7 days.'
  }
  return undefined
}

function validateEndpoints({ origin, destination }: TripFormValues): FieldErrors {
  if (!origin || !destination) {
    return {
      ...(origin ? {} : { origin: 'Choose an origin from the suggestions.' }),
      ...(destination ? {} : { destination: 'Choose a destination from the suggestions.' }),
    }
  }
  const apart = haversineMiles([origin.lon, origin.lat], [destination.lon, destination.lat])
  return apart < MIN_SEPARATION_MILES
    ? { destination: 'Destination must be at least 1 mile from the origin.' }
    : {}
}

export function validateTrip(values: TripFormValues, nowMs: number): FieldErrors {
  const errors = validateEndpoints(values)
  const departure = validateDeparture(values, nowMs)
  if (departure) {
    errors.departure_local = departure
  }
  const load = values.loadWeightLb
  const range = `1 to ${MAX_LOAD_LB.toLocaleString('en-US')} lb`
  if (load === null) {
    errors.load_weight_lb = `Enter the cargo weight, ${range}.`
  } else if (load < 1 || load > MAX_LOAD_LB) {
    errors.load_weight_lb = `Enter a load between ${range.replace(' to ', ' and ')}.`
  }
  return errors
}

export function toPlanRequest(values: TripFormValues): PlanRequest | null {
  const { origin, destination, loadWeightLb } = values
  if (!origin || !destination || loadWeightLb === null) {
    return null
  }
  const point = ({ lat, lon, label }: Place): LabelledPoint => ({ lat, lon, label })
  return {
    origin: point(origin),
    destination: point(destination),
    departure_local: values.departureLocal,
    load_weight_lb: loadWeightLb,
    interval_miles: values.intervalMiles,
    apply_hos: values.applyHos,
  }
}

const FIELD_NAMES: readonly FieldName[] = [
  'origin',
  'destination',
  'departure_local',
  'load_weight_lb',
  'interval_miles',
]

export function serverFieldErrors(details: Record<string, string[] | number> | undefined): FieldErrors {
  const errors: FieldErrors = {}
  for (const field of FIELD_NAMES) {
    const messages = details?.[field]
    if (Array.isArray(messages) && messages.length) {
      errors[field] = messages.join(' ')
    }
  }
  return errors
}
