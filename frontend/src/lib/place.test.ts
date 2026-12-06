import { describe, expect, it } from 'vitest'

import { shortPlace } from './place'

describe('shortPlace', () => {
  it.each([
    ['Dallas, Texas, United States', 'Dallas, TX'],
    ['1600 Main Street, Dallas, Texas, United States', 'Dallas, TX'],
    ['Washington, District of Columbia, United States', 'Washington, DC'],
    ['Denver', 'Denver'],
    ['Somewhere, Narnia, United States', 'Somewhere, Narnia'],
  ])('%s', (label, expected) => {
    expect(shortPlace(label)).toBe(expected)
  })
})
