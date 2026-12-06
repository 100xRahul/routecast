import { describe, expect, it } from 'vitest'

import type { RouteTrack } from '../api/types'
import { interpolateTrack } from './track'

const track: RouteTrack = {
  step_s: 600,
  points: [
    [0, 0],
    [10, 0],
    [20, 0],
  ],
}
const DEPARTURE = 1_000_000
const ARRIVAL = DEPARTURE + 900_000

describe('interpolateTrack', () => {
  it.each([
    ['before departure', DEPARTURE - 5000, 0],
    ['at departure', DEPARTURE, 0],
    ['mid first step', DEPARTURE + 300_000, 5],
    ['on a sample', DEPARTURE + 600_000, 10],
    ['mid short final step', DEPARTURE + 750_000, 15],
    ['at arrival', ARRIVAL, 20],
    ['after arrival', ARRIVAL + 3_600_000, 20],
  ])('%s', (_name, t, expectedLon) => {
    expect(interpolateTrack(track, DEPARTURE, ARRIVAL, t)[0]).toBeCloseTo(expectedLon)
  })
})
