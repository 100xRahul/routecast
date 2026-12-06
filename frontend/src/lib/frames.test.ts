import { describe, expect, it } from 'vitest'

import type { Checkpoint, RestStop, Route } from '../api/types'
import { frameTimeMs, hoursSinceStart, levelAtTime, mileAtTime } from './frames'

const T0 = Date.parse('2026-12-07T12:00:00Z')
const H = 3_600_000
const iso = (hours: number) => new Date(T0 + hours * H).toISOString()

function cp(index: number, mile: number, etaHours: number, level: 'low' | 'severe'): Checkpoint {
  return {
    index,
    mile,
    window_start_mile: mile - 50,
    window_end_mile: mile + 50,
    eta_utc: iso(etaHours),
    risk: { level },
  } as Checkpoint
}

// 100 miles per 2 h, with a 1 h break at mile 100 between hour 2 and hour 3.
const route = {
  checkpoints: [cp(0, 0, 0, 'low'), cp(1, 100, 2, 'low'), cp(2, 200, 5, 'severe')],
  rest_stops: [{ mile: 100, start_utc: iso(2), end_utc: iso(3) } as RestStop],
} as Route

describe('frame time mapping', () => {
  it('maps frames to instants and instants back to fractional hours', () => {
    expect(frameTimeMs(iso(0), 6)).toBe(T0 + 6 * H)
    expect(hoursSinceStart(iso(0), T0 + 90 * 60_000)).toBe(1.5)
    expect(hoursSinceStart(iso(0), T0 - 15 * 60_000)).toBe(-0.25)
  })
})

describe('mileAtTime', () => {
  it.each([
    ['before departure', -1, 0],
    ['mid first leg', 1, 50],
    ['during the break', 2.5, 100],
    ['mid second leg', 4, 150],
    ['after arrival', 9, 200],
  ])('%s', (_name, hours, mile) => {
    expect(mileAtTime(route, T0 + hours * H)).toBeCloseTo(mile)
  })
})

describe('levelAtTime', () => {
  it('returns the level of the window the truck is in', () => {
    expect(levelAtTime(route, T0 + 1 * H)).toBe('low')
    expect(levelAtTime(route, T0 + 4.5 * H)).toBe('severe')
    expect(levelAtTime(route, T0 + 30 * H)).toBe('severe')
  })
})
