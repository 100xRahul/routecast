import { describe, expect, it } from 'vitest'

import type { Position, Route } from '../../api/types'
import { type Anchor, calloutAnchors, type ScreenView } from './callouts'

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

  describe('with a screen view', () => {
    const view: ScreenView = {
      project: ([lon, lat]) => ({ x: (lon + 100) * 100, y: 500 - (lat - 40) * 20 }),
      pins: [],
      markers: [],
      size: () => ({ width: 160, height: 40, margin: 8 }),
      area: { left: 0, top: 0, right: 400, bottom: 600 },
      blocked: [],
    }
    /** The label's rectangle `inset` px inside its image, which is 160×40 with the face 8 px in. */
    const boxOf = (anchor: Anchor, position: Position, inset: number) => {
      const { x, y } = view.project(position)
      const [w, h, gap] = [160 - 2 * inset, 40 - 2 * inset, 2 + inset]
      switch (anchor) {
        case 'bottom':
          return { left: x - w / 2, right: x + w / 2, top: y - gap - h, bottom: y - gap }
        case 'top':
          return { left: x - w / 2, right: x + w / 2, top: y + gap, bottom: y + gap + h }
        case 'left':
          return { left: x + gap, right: x + gap + w, top: y - h / 2, bottom: y + h / 2 }
        case 'right':
          return { left: x - gap - w, right: x - gap, top: y - h / 2, bottom: y + h / 2 }
      }
    }

    it('keeps labels that would overlap on screen apart and inside the visible area', () => {
      const anchors = calloutAnchors([route('A', 1, straight(40)), route('B', 2, straight(40.5))], 'A', view)
      const boxes = anchors.map((a) => boxOf(a.anchor, a.position, 0))
      expect(boxes.every((b) => b.left >= 0 && b.right <= 400 && b.top >= 0 && b.bottom <= 600)).toBe(true)
      const [first, second] = boxes
      const apart =
        first &&
        second &&
        (first.right <= second.left ||
          second.right <= first.left ||
          first.bottom <= second.top ||
          second.bottom <= first.top)
      expect(apart).toBe(true)
    })

    it('drops a label that has no place inside the visible area instead of clipping it', () => {
      const narrow: ScreenView = { ...view, area: { left: 0, top: 0, right: 120, bottom: 600 } }
      expect(calloutAnchors([route('A', 1, straight(40))], 'A', narrow)).toEqual([])
    })

    it('does not put a label under a map control', () => {
      const controlled: ScreenView = {
        ...view,
        blocked: [{ left: 0, top: 0, right: 400, bottom: 500 }],
        area: { left: 0, top: 0, right: 400, bottom: 600 },
      }
      for (const anchor of calloutAnchors([route('A', 1, straight(40))], 'A', controlled)) {
        const { y } = view.project(anchor.position)
        expect(anchor.anchor === 'top' ? y : y - 40).toBeGreaterThanOrEqual(500 - 40)
      }
    })

    it('does not sit on its own route, whichever way the route runs', () => {
      const diagonal: Position[] = Array.from({ length: 41 }, (_, i) => [-100 + i * 0.1, 40 + i * 0.5])
      const [anchor] = calloutAnchors([route('A', 1, diagonal)], 'A', view)
      expect(anchor).toBeDefined()
      const face = boxOf(anchor?.anchor ?? 'bottom', anchor?.position ?? [0, 0], 8)
      const covered = diagonal.filter((position) => {
        const { x, y } = view.project(position)
        return x >= face.left && x <= face.right && y >= face.top && y <= face.bottom
      })
      expect(covered).toHaveLength(0)
    })
  })
})
