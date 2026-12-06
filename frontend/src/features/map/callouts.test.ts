import { describe, expect, it } from 'vitest'

import type { Position, Route } from '../../api/types'
import { calloutAnchors } from './callouts'

function route(id: string, rank: number, coordinates: Position[]): Route {
  return {
    id,
    rank,
    is_recommended: rank === 1,
    trip_time_s: 3600,
    distance_miles: 100,
    geometry: { type: 'LineString', coordinates },
    risk_summary: { max_level: 'severe', miles_by_level: { severe: 12 } },
  } as unknown as Route
}

const straight = (lat: number): Position[] => Array.from({ length: 41 }, (_, i) => [-100 + i * 0.1, lat])

describe('calloutAnchors', () => {
  it('writes the worst exposure, trip time and the recommendation, once per route', () => {
    const anchors = calloutAnchors([route('A', 1, straight(40)), route('B', 2, straight(41))], 'A')
    expect(anchors.map((c) => c.routeId)).toEqual(['A', 'B'])
    expect(anchors[0]).toMatchObject({ headline: 'Severe 12 mi', detail: '1 h 00 m, Recommended' })
    expect(anchors[1]?.detail).toBe('1 h 00 m')
  })

  it('ranks the selected route and better ranks ahead of the rest', () => {
    const keys = (selected: string) =>
      Object.fromEntries(
        calloutAnchors([route('A', 1, straight(40)), route('B', 2, straight(41))], selected).map((c) => [
          c.routeId,
          c.sortKey,
        ]),
      )
    expect(keys('A').A).toBeLessThan(keys('A').B ?? 0)
    expect(keys('B').B).toBeLessThan(keys('B').A ?? 0)
  })

  it('prefers spots far from the other routes', () => {
    const near = straight(40)
    const diverging = near.map(([lon, lat], i): Position => [lon, lat + (i / 40) * 2])
    const anchors = calloutAnchors([route('A', 1, near), route('B', 2, diverging)], 'A').filter(
      (c) => c.routeId === 'B',
    )
    expect(anchors[0]?.position[1]).toBeGreaterThan(41)
  })

  it('keeps labels of near-parallel routes apart', () => {
    const [a, b] = calloutAnchors([route('A', 1, straight(40)), route('B', 2, straight(40.2))], 'A')
    expect(Math.abs((a?.position[0] ?? 0) - (b?.position[0] ?? 0))).toBeGreaterThan(0.5)
  })
})
