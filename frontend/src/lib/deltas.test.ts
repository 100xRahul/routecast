import { describe, expect, it } from 'vitest'

import type { Route } from '../api/types'
import { routeDeltas } from './deltas'

const route = (high: number, severe: number, tripTimeS: number) =>
  ({
    trip_time_s: tripTimeS,
    risk_summary: { miles_by_level: { no_travel: 0, severe, high } },
  }) as Route

describe('routeDeltas', () => {
  it('lists differing exposure and trip time with signs', () => {
    expect(routeDeltas(route(38, 25, 52_000), route(38, 0, 47_680))).toEqual([
      '+25 mi Severe',
      '+1 h 12 m trip',
    ])
  })

  it('shows a better figure with a minus sign and skips equal ones', () => {
    expect(routeDeltas(route(10, 0, 47_680), route(38, 0, 47_680))).toEqual(['−28 mi High'])
  })
})
