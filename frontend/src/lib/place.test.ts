import { describe, expect, it } from 'vitest'

import { shortPlace } from './place'

describe('shortPlace', () => {
  it.each([
    ['Dallas, Texas, United States', 'Dallas, TX'],
    ['1600 Main Street, Dallas, Texas, United States', '1600 Main Street, Dallas, TX'],
    ['Salt Lake City, Utah 84120, United States', 'Salt Lake City, UT'],
    ['Denver, Colorado 80218-1234, United States', 'Denver, CO'],
    ['Salt Lake City, Utah, 84120, United States', 'Salt Lake City, UT'],
    [
      '2100 South 4501 West, Salt Lake City, Utah 84120, United States',
      '2100 South 4501 West, Salt Lake City, UT',
    ],
    [
      "Love's Travel Stop, 1234 Main Street, Dallas, Texas 75201, United States",
      '1234 Main Street, Dallas, TX',
    ],
    ['Somewhere, Narnia 12345, United States', 'Somewhere, Narnia'],
    ['Washington, District of Columbia, United States', 'Washington, DC'],
    ['Denver', 'Denver'],
    ['Somewhere, Narnia, United States', 'Somewhere, Narnia'],
  ])('%s', (label, expected) => {
    expect(shortPlace(label)).toBe(expected)
  })
})
