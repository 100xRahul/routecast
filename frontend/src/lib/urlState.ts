import type { LabelledPoint, PlanRequest } from '../api/types'

const INTERVALS: readonly number[] = [10, 25, 50]
const LOCAL_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

function setPoint(params: URLSearchParams, prefix: 'o' | 'd', point: LabelledPoint) {
  params.set(prefix, point.label)
  params.set(`${prefix}lat`, String(point.lat))
  params.set(`${prefix}lon`, String(point.lon))
}

function getPoint(params: URLSearchParams, prefix: 'o' | 'd'): LabelledPoint | null {
  const label = params.get(prefix)
  const lat = params.get(`${prefix}lat`)
  const lon = params.get(`${prefix}lon`)
  if (!label || lat === null || lon === null) {
    return null
  }
  const point = { lat: Number(lat), lon: Number(lon), label }
  const valid = Math.abs(point.lat) <= 90 && Math.abs(point.lon) <= 180
  return valid ? point : null
}

/** A shared trip: the request, and the origin's IANA zone that its wall-clock departure is in. */
export interface TripLink {
  request: PlanRequest
  originZone: string
}

function isZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

export function encodePlanRequest(request: PlanRequest, originZone: string): string {
  const params = new URLSearchParams()
  setPoint(params, 'o', request.origin)
  setPoint(params, 'd', request.destination)
  params.set('dep', request.departure_local)
  params.set('w', String(request.load_weight_lb))
  params.set('int', String(request.interval_miles))
  params.set('hos', request.apply_hos ? '1' : '0')
  params.set('otz', originZone)
  return params.toString()
}

/** A link without a valid `otz` is malformed: its departure is a wall time that no zone can place. */
export function decodePlanRequest(search: string): TripLink | null {
  const params = new URLSearchParams(search)
  const origin = getPoint(params, 'o')
  const destination = getPoint(params, 'd')
  const departure = params.get('dep')
  const load = Number(params.get('w'))
  const interval = Number(params.get('int'))
  const hos = params.get('hos')
  const zone = params.get('otz')
  if (zone === null || !isZone(zone)) {
    return null
  }
  if (!origin || !destination || !departure || !LOCAL_DATETIME.test(departure)) {
    return null
  }
  if (!Number.isInteger(load) || load < 1 || !INTERVALS.includes(interval) || (hos !== '0' && hos !== '1')) {
    return null
  }
  return {
    request: {
      origin,
      destination,
      departure_local: departure,
      load_weight_lb: load,
      interval_miles: interval as PlanRequest['interval_miles'],
      apply_hos: hos === '1',
    },
    originZone: zone,
  }
}
