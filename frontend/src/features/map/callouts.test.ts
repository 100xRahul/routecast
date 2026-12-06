import { describe, expect, it } from 'vitest'

import type { Position, Route } from '../../api/types'
import { calloutAnchors, type ScreenView } from './callouts'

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
    expect(anchors[0]).toMatchObject({ headline: 'Severe 12.0 mi', detail: '1 h 00 m, Recommended' })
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

  it('keeps labels that would overlap on screen apart and inside the visible area', () => {
    const view: ScreenView = {
      project: ([lon, lat]) => ({ x: (lon + 100) * 100, y: 500 - (lat - 40) * 20 }),
      size: () => ({ width: 160, height: 40 }),
      area: { left: 0, top: 0, right: 400, bottom: 600 },
    }
    const anchors = calloutAnchors([route('A', 1, straight(40)), route('B', 2, straight(40.5))], 'A', view)
    const boxes = anchors.map((anchor) => {
      const { x, y } = view.project(anchor.position)
      return { left: x - 80, right: x + 80, top: y - 42, bottom: y - 2 }
    })
    expect(boxes.every((box) => box.left >= 0 && box.right <= 400)).toBe(true)
    const [first, second] = boxes
    expect(first && second && (first.right <= second.left || second.right <= first.left)).toBe(true)
  })
})
