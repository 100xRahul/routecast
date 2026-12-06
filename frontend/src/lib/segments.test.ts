import { describe, expect, it } from 'vitest'

import type { Position } from '../api/types'
import { cumulativeMiles } from './geo'
import { splitRouteByWindows } from './segments'

const line: Position[] = [
  [0, 0],
  [0.5, 0],
  [1, 0],
  [1.5, 0],
  [2, 0],
]
const TOTAL = 100

describe('splitRouteByWindows', () => {
  const windows = [
    { startMile: 0, endMile: 30 },
    { startMile: 30, endMile: 60 },
    { startMile: 60, endMile: 100 },
  ]
  const segments = splitRouteByWindows(line, windows, TOTAL)

  it('chains segments end to start without gaps and covers the whole line', () => {
    expect(segments).toHaveLength(3)
    expect(segments[0]?.coordinates[0]).toEqual(line[0])
    expect(segments[2]?.coordinates.at(-1)).toEqual(line[4])
    for (let i = 1; i < segments.length; i++) {
      expect(segments[i]?.coordinates[0]).toEqual(segments[i - 1]?.coordinates.at(-1))
    }
  })

  it('cuts at the interpolated position of each window boundary', () => {
    const cum = cumulativeMiles(line, TOTAL)
    expect(cum.at(-1)).toBeCloseTo(TOTAL)
    const [lon] = segments[0]?.coordinates.at(-1) ?? [NaN]
    expect(lon).toBeCloseTo(0.6, 5)
  })

  it('keeps interior vertices in the window that owns them', () => {
    expect(segments[0]?.coordinates).toHaveLength(3)
    expect(segments[1]?.coordinates.map(([lon]) => Number(lon.toFixed(2)))).toEqual([0.6, 1, 1.2])
  })
})
