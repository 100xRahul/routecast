import { describe, expect, it } from 'vitest'

import type { PlanRequest } from '../api/types'
import { decodePlanRequest, encodePlanRequest } from './urlState'

const request: PlanRequest = {
  origin: { lat: 32.7767, lon: -96.797, label: 'Dallas, Texas, United States' },
  destination: { lat: 39.7392, lon: -104.9903, label: 'Denver & Co, Colorado' },
  departure_local: '2026-12-07T06:00',
  load_weight_lb: 42000,
  interval_miles: 25,
  apply_hos: false,
}

describe('trip URL codec', () => {
  it('round-trips a request with the origin zone', () => {
    expect(decodePlanRequest(`?${encodePlanRequest(request, 'America/Chicago')}`)).toEqual({
      request,
      originZone: 'America/Chicago',
    })
  })

  it('ignores a link without a zone, since its departure is a wall time no zone can place', () => {
    const withoutZone = encodePlanRequest(request, 'America/Chicago').replace(/&otz=[^&]*/, '')
    expect(withoutZone).not.toContain('otz')
    expect(decodePlanRequest(`?${withoutZone}`)).toBeNull()
  })

  it('ignores a link with an empty zone', () => {
    expect(decodePlanRequest(`?${encodePlanRequest(request, '')}`)).toBeNull()
  })

  it.each([
    ['empty', ''],
    ['missing destination', 'o=A&olat=1&olon=2&dep=2026-12-07T06:00&w=1&int=25&hos=1'],
    ['bad interval', encodePlanRequest(request, 'America/Chicago').replace('int=25', 'int=30')],
    [
      'bad departure',
      encodePlanRequest(request, 'America/Chicago').replace('2026-12-07T06%3A00', 'tomorrow'),
    ],
    [
      'latitude out of range',
      encodePlanRequest(request, 'America/Chicago').replace('olat=32.7767', 'olat=91'),
    ],
    ['unknown zone', encodePlanRequest(request, 'Mars/Olympus')],
    ['fractional weight', encodePlanRequest(request, 'America/Chicago').replace('w=42000', 'w=1.5')],
  ])('rejects %s', (_name, search) => {
    expect(decodePlanRequest(search)).toBeNull()
  })
})
