import { describe, expect, it } from 'vitest'

import type { Route } from '../../api/types'
import { axisLabels, type Run, shapedRuns, SPAN_HOURS, trackMarks } from './axis'

describe('axisLabels', () => {
  it('puts a weekday at each local midnight', () => {
    // 2026-12-07 18:00 UTC is 12:00 CST, so local midnight is 12 h in and the next at 36 h.
    const labels = axisLabels('2026-12-07T18:00:00Z', 'America/Chicago', 650)
    expect(labels.filter((l) => !l.text.startsWith('+')).map((l) => [l.hour, l.text])).toEqual([
      [12, 'Tue'],
      [36, 'Wed'],
    ])
  })

  it('never lets labels touch or leave the track, at any width, text size or departure hour', () => {
    for (const trackPx of [200, 262, 290, 340, 650, 900]) {
      for (const remPx of [16, 24, 32]) {
        for (let hour = 0; hour < 24; hour++) {
          const start = `2026-12-07T${hour.toString().padStart(2, '0')}:00:00Z`
          const labels = axisLabels(start, 'America/Denver', trackPx, remPx)
          for (const [i, label] of labels.entries()) {
            expect(label.left).toBeGreaterThanOrEqual(0)
            expect(label.left + label.width).toBeLessThanOrEqual(trackPx)
            const next = labels[i + 1]
            if (next) {
              expect(next.left).toBeGreaterThan(label.left + label.width)
            }
          }
        }
      }
    }
  })

  it('thins the majors to +0 h, +24 h and +48 h beside the weekdays at twice the text size', () => {
    const labels = axisLabels('2026-12-07T18:00:00Z', 'America/Chicago', 420, 32)
    expect(labels.map((l) => l.text)).toEqual(['+0 h', 'Tue', '+24 h', 'Wed', '+48 h'])
  })

  it('keeps both ends of the track, and the weekdays that fit, when room is short', () => {
    const labels = axisLabels('2026-12-07T18:00:00Z', 'America/Chicago', 262)
    expect(labels.map((l) => l.text)).toEqual(
      expect.arrayContaining(['Tue', 'Wed', '+0 h', `+${SPAN_HOURS.toString()} h`]),
    )
  })

  it('always labels the end of the track, as End where +48 h cannot sit beside +0 h', () => {
    for (const trackPx of [120, 150, 262, 650]) {
      for (const remPx of [16, 32]) {
        const labels = axisLabels('2026-12-07T18:00:00Z', 'America/Chicago', trackPx, remPx)
        expect(labels[0]?.text).toBe('+0 h')
        expect(['+48 h', 'End']).toContain(labels.at(-1)?.text)
      }
    }
    expect(axisLabels('2026-12-07T18:00:00Z', 'America/Chicago', 120, 32).at(-1)?.text).toBe('End')
  })

  it('gives the end of the track the place a weekday would have taken', () => {
    // Midnight falls at +48 h exactly when the forecast starts at local midnight plus a day.
    const labels = axisLabels('2026-12-07T07:00:00Z', 'America/Denver', 262)
    expect(labels.at(-1)?.hour).toBe(SPAN_HOURS)
    expect(labels.at(-1)?.text).toBe('+48 h')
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
    { index: 0, eta_utc: '2026-12-07T12:20:00Z', risk: { level: 'low', level_index: 0 } },
    { index: 1, eta_utc: '2026-12-07T13:00:00Z', risk: { level: 'low', level_index: 0 } },
    { index: 2, eta_utc: '2026-12-07T14:00:00Z', risk: { level: 'severe', level_index: 3 } },
    { index: 3, eta_utc: '2026-12-07T15:00:00Z', risk: { level: 'low', level_index: 0 } },
    { index: 4, eta_utc: '2026-12-10T12:20:00Z', risk: { level: 'severe', level_index: 3 } },
  ],
} as unknown as Route

describe('trackMarks', () => {
  const marks = trackMarks(route, '2026-12-07T12:00:00Z')

  it('keeps the departure between frames, since frame 0 is the floored hour', () => {
    expect(marks.departure).toBeCloseTo(1 / 3)
  })

  it('leaves out everything past the end of the forecast', () => {
    expect(marks.arrival).toBeNull()
    expect(marks.rests).toHaveLength(1)
    expect(marks.runs.reduce((sum, run) => sum + run.count, 0)).toBe(4)
  })

  it('makes one run per stretch of one level and never joins runs of different levels', () => {
    expect(marks.runs.map((run) => [run.level, run.count])).toEqual([
      ['low', 2],
      ['severe', 1],
      ['low', 1],
    ])
    expect(marks.runs[0]?.startHour).toBeCloseTo(1 / 3)
    expect(marks.runs[0]?.endHour).toBeCloseTo(1)
  })
})

function run(levelIndex: number, startHour: number): Run {
  const levels = ['low', 'moderate', 'high', 'severe', 'no_travel'] as const
  return { level: levels[levelIndex] ?? 'low', levelIndex, startHour, endHour: startHour, count: 1 }
}

describe('shapedRuns', () => {
  it('shapes only High and worse runs', () => {
    expect(shapedRuns([run(0, 1), run(1, 2), run(2, 10)], 650).map((r) => r.levelIndex)).toEqual([2])
  })

  it('thins crowded shapes but keeps the first Severe or worse over a High beside it', () => {
    // 16 px of 290 is about 2.6 h, so the High at 5 h and the Severe at 6 h compete.
    const kept = shapedRuns([run(2, 5), run(3, 6), run(2, 7), run(4, 20)], 290)
    expect(kept.map((r) => r.startHour)).toEqual([6, 20])
  })

  it('keeps the first Severe even when a No Travel run sits beside it', () => {
    const kept = shapedRuns([run(3, 6), run(4, 7)], 290)
    expect(kept.map((r) => r.levelIndex)).toEqual([3])
  })
})
