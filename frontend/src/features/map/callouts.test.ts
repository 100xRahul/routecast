import { describe, expect, it } from 'vitest'

import type { Position, Route } from '../../api/types'
import { type Box, intersects, isInside } from './boxes'
import { type Callout, calloutBox, calloutsStillFit, type ScreenView } from './calloutBoxes'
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
    expect(anchors[0]).toMatchObject({ headline: 'Severe 12.0 mi', detail: '1 h 00 m, Recommended' })
    expect(anchors[1]?.detail).toBe('1 h 00 m')
  })

  it('lists the selected route first and the rest by rank', () => {
    const order = (selected: string) =>
      calloutAnchors([route('A', 1, straight(40)), route('B', 2, straight(41))], selected).map(
        (c) => c.routeId,
      )
    expect(order('A')).toEqual(['A', 'B'])
    expect(order('B')).toEqual(['B', 'A'])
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
      size: () => ({ width: 144, height: 24 }),
      area: { left: 0, top: 0, right: 400, bottom: 600 },
      blocked: [],
    }
    const boxesOf = (anchors: Callout[], on: ScreenView = view) => anchors.map((a) => calloutBox(on, a))

    it('keeps labels that would overlap on screen apart and inside the visible area', () => {
      const anchors = calloutAnchors([route('A', 1, straight(40)), route('B', 2, straight(40.5))], 'A', view)
      expect(anchors).toHaveLength(2)
      const [first, second] = boxesOf(anchors)
      expect(boxesOf(anchors).every((box) => isInside(box, view.area))).toBe(true)
      expect(first && second && !intersects(first, second)).toBe(true)
    })

    it('drops a label that has no place inside the visible area instead of clipping it', () => {
      const narrow: ScreenView = { ...view, area: { left: 0, top: 0, right: 120, bottom: 600 } }
      expect(calloutAnchors([route('A', 1, straight(40))], 'A', narrow)).toEqual([])
    })

    it('keeps a label off a map control and a place name', () => {
      const covered: Box[] = [
        { left: 0, top: 0, right: 400, bottom: 500 },
        { left: 0, top: 500, right: 200, bottom: 600 },
      ]
      const blocked: ScreenView = { ...view, blocked: covered }
      const anchors = calloutAnchors([route('A', 1, straight(40))], 'A', blocked)
      expect(anchors.length).toBeGreaterThan(0)
      for (const box of boxesOf(anchors, blocked)) {
        expect(covered.some((other) => intersects(box, other))).toBe(false)
      }
    })

    describe('priority', () => {
      // The two-line label, 90 px, does not fit between these edges; the one-line form does.
      const short: ScreenView = {
        ...view,
        size: ({ detail }) => ({ width: 144, height: detail === null ? 24 : 90 }),
        area: { left: 0, top: 460, right: 400, bottom: 545 },
      }

      it('gives the selected route its compact one-line form when the full label has no place', () => {
        const [first] = calloutAnchors([route('A', 1, straight(40))], 'A', short)
        expect(first).toMatchObject({
          routeId: 'A',
          headline: 'Severe 12.0 mi',
          detail: null,
          selected: true,
        })
      })

      it('draws nothing when even the compact form has no place', () => {
        const tiny: ScreenView = { ...short, area: { left: 0, top: 480, right: 400, bottom: 500 } }
        expect(calloutAnchors([route('A', 1, straight(40))], 'A', tiny)).toEqual([])
      })

      it('never draws a lower-priority label while the selected route has none', () => {
        const offscreen = route('B', 2, straight(30))
        expect(calloutAnchors([route('A', 1, straight(40)), offscreen], 'B', view)).toEqual([])
      })

      it('shows the selected label before the others when only one fits', () => {
        const anchors = calloutAnchors(
          [route('A', 1, straight(40)), route('B', 2, straight(40.1))],
          'B',
          short,
        )
        expect(anchors.map((c) => c.routeId)).toEqual(['B'])
      })
    })

    it('does not sit on its own route, whichever way the route runs', () => {
      const diagonal: Position[] = Array.from({ length: 41 }, (_, i) => [-100 + i * 0.1, 40 + i * 0.5])
      const anchors = calloutAnchors([route('A', 1, diagonal)], 'A', view)
      const face = boxesOf(anchors)[0]
      expect(face).toBeDefined()
      const covered = diagonal.filter((position) => {
        const { x, y } = view.project(position)
        return face && x >= face.left && x <= face.right && y >= face.top && y <= face.bottom
      })
      expect(covered).toHaveLength(0)
    })

    describe('calloutsStillFit', () => {
      const anchors = calloutAnchors([route('A', 1, straight(40)), route('B', 2, straight(40.5))], 'A', view)

      it('holds while the labels stay whole inside the area and clear of one another', () => {
        expect(calloutsStillFit(anchors, view)).toBe(true)
      })

      it('fails when the visible area moves over a label', () => {
        const [first] = boxesOf(anchors)
        const under = { left: (first?.left ?? 0) + 20, top: 0, right: 400, bottom: 600 }
        expect(calloutsStillFit(anchors, { ...view, area: under })).toBe(false)
      })

      it('fails when a place name now sits under a label', () => {
        const [first] = boxesOf(anchors)
        expect(first).toBeDefined()
        expect(calloutsStillFit(anchors, { ...view, blocked: first ? [first] : [] })).toBe(false)
      })
    })
  })
})
