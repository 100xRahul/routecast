import { describe, expect, it } from 'vitest'

import { formatDuration } from './format'
import {
  formatDayHeader,
  formatEtaRange,
  formatFullWhen,
  formatTimeRange,
  formatUtcOffset,
  formatWeekdayClock,
  formatWhen,
  formatZoneName,
  localDay,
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

describe('minute rounding', () => {
  it.each([
    ['2026-12-07T18:00:29Z', 'Mon 12:00 PM CST'],
    ['2026-12-07T18:00:30Z', 'Mon 12:01 PM CST'],
    ['2026-12-07T18:00:31Z', 'Mon 12:01 PM CST'],
    ['2026-12-07T18:59:30Z', 'Mon 1:00 PM CST'],
  ])('shows %s as %s, rounded to the nearest minute', (iso, expected) => {
    expect(formatWeekdayClock(iso, CHICAGO)).toBe(expected)
  })

  it('shows departure plus a shown duration as the shown arrival', () => {
    // 12:00 PM plus 7 h 57 m 50 s is 7 h 58 m shown, so 7:58 PM, not the truncated 7:57 PM.
    const departure = Date.parse('2026-12-08T19:00:00Z')
    const arrival = new Date(departure + (7 * 3600 + 57 * 60 + 50) * 1000).toISOString()
    expect(formatFullWhen(arrival, DENVER)).toBe('Tue Dec 8, 7:58 PM MST')
    expect(formatDuration(7 * 3600 + 57 * 60 + 50)).toBe('7 h 58 m')
  })

  it('moves the weekday and the day with a time that rounds up past midnight', () => {
    expect(formatWeekdayClock('2026-12-08T05:59:45Z', CHICAGO)).toBe('Tue 12:00 AM CST')
    expect(formatFullWhen('2026-12-08T05:59:45Z', CHICAGO)).toBe('Tue Dec 8, 12:00 AM CST')
    expect(formatDayHeader('2026-12-08T05:59:45Z', CHICAGO)).toBe('Tuesday, Dec 8')
    expect(localDay('2026-12-08T05:59:45Z', CHICAGO)).toBe(localDay('2026-12-08T06:00:00Z', CHICAGO))
  })

  it('rounds both ends of a range', () => {
    expect(formatTimeRange('2026-12-08T16:20:40Z', '2026-12-08T17:04:29Z', DENVER)).toBe('9:21–10:04 AM MST')
  })
})
