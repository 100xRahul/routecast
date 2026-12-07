import { describe, expect, it } from 'vitest'

import { formatDuration, formatDurationGap } from './format'

describe('formatDuration', () => {
  it.each([
    [23 * 3600 + 49 * 60 + 29, '23 h 49 m'],
    [23 * 3600 + 49 * 60 + 30, '23 h 50 m'],
    [7 * 3600 + 57 * 60 + 31, '7 h 58 m'],
    [8 * 3600 + 30, '8 h 01 m'],
    [42 * 60, '42 m'],
  ])('shows %i s as %s', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text)
  })
})

describe('formatDurationGap', () => {
  it('is the difference of the shown durations, whatever the seconds', () => {
    // Chicago to Albany: 24 h 23 m 40 s and 23 h 50 m 20 s show as 24 h 24 m and 23 h 50 m, 34 min apart.
    const slower = 24 * 3600 + 23 * 60 + 40
    const faster = 23 * 3600 + 50 * 60 + 20
    expect(slower - faster).toBe(33 * 60 + 20)
    expect(formatDurationGap(slower, faster)).toBe('34 min')
  })

  it('writes hours and minutes in the API wording', () => {
    expect(formatDurationGap(3900, 0)).toBe('1 h 5 min')
    expect(formatDurationGap(7200, 0)).toBe('2 h')
    expect(formatDurationGap(3180, 0)).toBe('53 min')
  })

  it('does not call durations that show alike a minute apart', () => {
    expect(formatDurationGap(36020, 36010)).toBe('under 1 min')
  })
})
