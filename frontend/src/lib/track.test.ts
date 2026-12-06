import { describe, expect, it } from 'vitest'

import type { RouteTrack } from '../api/types'
import { bearingAt } from './track'

const MIN = 60_000
const track: RouteTrack = {
  step_s: 600,
  points: [
    [-100, 40],
    [-100, 40.1],
    [-99.9, 40.1],
  ],
}
const dep = 0
const arr = 20 * MIN

describe('bearingAt', () => {
  it('points north on a northbound leg and east on an eastbound one', () => {
    expect(bearingAt(track, dep, arr, 2 * MIN)).toBeCloseTo(0, 0)
    expect(bearingAt(track, dep, arr, 12 * MIN)).toBeCloseTo(90, 0)
  })

  it('is null while parked at the destination', () => {
    expect(bearingAt(track, dep, arr, 40 * MIN)).toBeNull()
  })
})
