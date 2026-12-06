import { describe, expect, it } from 'vitest'

import type { Route } from '../../api/types'
import { axisLabels, trackMarks } from './axis'

describe('axisLabels', () => {
  it('puts a weekday at each local midnight and drops the major beside it', () => {
    // 2026-12-07 18:00 UTC is 12:00 CST, so local midnight is 12 h in and the next at 36 h.
    const labels = axisLabels('2026-12-07T18:00:00Z', 'America/Chicago')
    expect(labels.filter((l) => !l.text.startsWith('+')).map((l) => [l.hour, l.text])).toEqual([
      [12, 'Tue'],
      [36, 'Wed'],
    ])
    expect(labels.filter((l) => l.text.startsWith('+')).map((l) => l.text)).toEqual([
      '+0 h',
      '+6 h',
      '+18 h',
      '+24 h',
      '+30 h',
      '+42 h',
      '+48 h',
    ])
  })
})

const route = {
  departure_utc: '2026-12-07T12:20:00Z',
  arrival_utc: '2026-12-10T12:20:00Z',
  rest_stops: [
    { start_utc: '2026-12-08T10:00:00Z', end_utc: '2026-12-08T11:00:00Z' },
    { start_utc: '2026-12-09T20:00:00Z', end_utc: '2026-12-09T23:00:00Z' },
  ],
  checkpoints: [
    { index: 0, eta_utc: '2026-12-07T12:20:00Z', risk: { level: 'low' } },
    { index: 1, eta_utc: '2026-12-10T12:20:00Z', risk: { level: 'severe' } },
  ],
} as unknown as Route

describe('trackMarks', () => {
  const marks = trackMarks(route, '2026-12-07T12:00:00Z')

  it('keeps the departure between frames, since frame 0 is the floored hour', () => {
    expect(marks.departure).toBeCloseTo(1 / 3)
  })

  it('leaves out everything past the end of the forecast', () => {
    expect(marks.arrival).toBeNull()
    expect(marks.checkpoints.map((c) => c.index)).toEqual([0])
    expect(marks.rests).toHaveLength(1)
  })
})
