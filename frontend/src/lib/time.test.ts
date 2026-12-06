import { describe, expect, it } from 'vitest'

import {
  formatDayHeader,
  formatEtaRange,
  formatFullWhen,
  formatTimeRange,
  formatUtcOffset,
  formatWhen,
  formatZoneName,
} from './time'

const DENVER = 'America/Denver'
const CHICAGO = 'America/Chicago'

describe('zone labels', () => {
  it('names the zone and its abbreviation in winter and summer', () => {
    expect(formatZoneName(CHICAGO, Date.parse('2026-12-07T12:00:00Z'))).toBe('Central Time, CST')
    expect(formatZoneName(CHICAGO, Date.parse('2026-07-07T12:00:00Z'))).toBe('Central Time, CDT')
  })

  it.each([
    [CHICAGO, '2026-12-07T12:00:00Z', 'UTC−6'],
    [CHICAGO, '2026-07-07T12:00:00Z', 'UTC−5'],
    ['Asia/Kolkata', '2026-12-07T12:00:00Z', 'UTC+5:30'],
  ])('%s offset at %s', (zone, iso, expected) => {
    expect(formatUtcOffset(zone, Date.parse(iso))).toBe(expected)
  })
})

describe('formatWhen', () => {
  const now = Date.parse('2026-12-07T15:00:00Z')

  it('uses Today and Tomorrow by the calendar day in the zone, then the weekday', () => {
    expect(formatWhen('2026-12-07T18:00:00Z', CHICAGO, { nowMs: now })).toBe('Today 12:00 PM CST')
    expect(formatWhen('2026-12-08T16:20:00Z', DENVER, { nowMs: now })).toBe('Tomorrow 9:20 AM MST')
    expect(formatWhen('2026-12-09T16:20:00Z', DENVER, { nowMs: now })).toBe('Wed 9:20 AM MST')
  })

  it('takes the day from the destination zone, not the viewer', () => {
    expect(formatWhen('2026-12-08T04:30:00Z', CHICAGO, { nowMs: now })).toBe('Today 10:30 PM CST')
  })

  it('appends the UTC offset on request', () => {
    expect(formatWhen('2026-12-09T16:20:00Z', DENVER, { nowMs: now, withOffset: true })).toBe(
      'Wed 9:20 AM MST (UTC−7)',
    )
  })
})

describe('formatTimeRange', () => {
  it('shares the period and zone when both ends fall in the same half day', () => {
    expect(formatTimeRange('2026-12-08T16:20:00Z', '2026-12-08T17:05:00Z', DENVER)).toBe('9:20–10:05 AM MST')
  })

  it('keeps both periods when the range crosses noon', () => {
    expect(formatTimeRange('2026-12-08T18:40:00Z', '2026-12-08T19:25:00Z', DENVER)).toBe(
      '11:40 AM–12:25 PM MST',
    )
  })

  it('names both days when the range crosses midnight', () => {
    expect(formatTimeRange('2026-12-08T06:40:00Z', '2026-12-08T07:25:00Z', DENVER)).toBe(
      'Mon 11:40 PM to Tue 12:25 AM MST',
    )
  })
})

describe('full dates', () => {
  it('writes weekday, date, clock and zone in the origin zone', () => {
    expect(formatFullWhen('2026-12-07T12:00:00Z', CHICAGO)).toBe('Mon Dec 7, 6:00 AM CST')
    expect(formatDayHeader('2026-12-08T05:00:00Z', CHICAGO)).toBe('Monday, Dec 7')
  })
})

describe('formatEtaRange', () => {
  it('keeps both zone abbreviations when the stretch crosses a zone line', () => {
    expect(formatEtaRange('2026-12-08T15:20:00Z', CHICAGO, '2026-12-08T18:05:00Z', DENVER)).toBe(
      '9:20 AM CST to 11:05 AM MST',
    )
  })

  it('collapses to one range inside a zone', () => {
    expect(formatEtaRange('2026-12-08T15:20:00Z', CHICAGO, '2026-12-08T16:05:00Z', CHICAGO)).toBe(
      '9:20–10:05 AM CST',
    )
  })
})
