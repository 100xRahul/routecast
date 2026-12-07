import { describe, expect, it, vi } from 'vitest'

import type { PlanResponse } from '../../api/types'
import type { Box } from './boxes'
import { chooseNameSides, endpointBoxes, type NameSide } from './camera'

// Text is measured on a canvas, which the unit tests do not have.
vi.mock('./textWidth', () => ({ drawnTextWidth: (text: string) => text.length * 7 }))

const box = (left: number, top: number, right: number, bottom: number): Box => ({ left, top, right, bottom })
const sides = (names: Partial<Record<NameSide, Box>>): Record<NameSide, Box> => ({
  right: box(1000, 1000, 1100, 1020),
  left: box(1000, 1000, 1100, 1020),
  below: box(1000, 1000, 1100, 1020),
  above: box(1000, 1000, 1100, 1020),
  ...names,
})
const area = box(0, 0, 400, 300)

describe('chooseNameSides', () => {
  it('takes the right side when the name fits there', () => {
    const name = sides({ right: box(120, 100, 220, 120) })
    expect(chooseNameSides([name], [box(100, 100, 110, 110)], area, [])).toEqual(['right'])
  })

  it('turns to the left, then below, then above, when the sides before it leave the visible map', () => {
    const left = sides({ right: box(350, 100, 450, 120), left: box(200, 100, 300, 120) })
    const below = sides({
      right: box(350, 100, 450, 120),
      left: box(-20, 100, 80, 120),
      below: box(300, 140, 400, 160),
    })
    const above = sides({ below: box(300, 290, 400, 310), above: box(300, 40, 400, 60) })
    expect(chooseNameSides([left], [], area, [])).toEqual(['left'])
    expect(chooseNameSides([below], [], area, [])).toEqual(['below'])
    expect(chooseNameSides([above], [], area, [])).toEqual(['above'])
  })

  it('drops a name that fits on no side, so its pin stands alone', () => {
    expect(chooseNameSides([sides({})], [], area, [])).toEqual([null])
  })

  it('keeps a name off a control, the other pin and the other name', () => {
    const one = sides({ right: box(120, 100, 220, 120), left: box(10, 100, 110, 120) })
    const other = sides({ right: box(150, 105, 250, 125), left: box(250, 200, 350, 220) })
    expect(chooseNameSides([one], [], area, [box(200, 90, 240, 130)])).toEqual(['left'])
    expect(chooseNameSides([one, other], [box(90, 90, 110, 130), box(300, 150, 310, 160)], area, [])).toEqual(
      ['right', 'left'],
    )
  })
})

describe('endpointBoxes', () => {
  const plan = {
    inputs: {
      origin: { lon: -111.9, lat: 40.7, label: 'Salt Lake City, Utah, United States' },
      destination: { lon: -105, lat: 39.7, label: 'Denver, Colorado, United States' },
    },
  } as unknown as PlanResponse
  const { pins, names } = endpointBoxes(plan, ([lon, lat]) => ({ x: lon * 10, y: -lat * 10 }))

  it('puts a name beside, under or over its pin without touching the pin', () => {
    names.forEach((on, i) => {
      const pin = pins[i]
      for (const side of ['right', 'left', 'below', 'above'] as const) {
        const name = on[side]
        const apart =
          !pin ||
          name.left >= pin.right ||
          name.right <= pin.left ||
          name.top >= pin.bottom ||
          name.bottom <= pin.top
        expect(apart, `${i.toString()} ${side}`).toBe(true)
      }
    })
  })

  it('mirrors the sides of a name about its pin', () => {
    const [origin] = names
    const pin = pins[0]
    expect(origin && pin && origin.right.left - pin.left > 0 && origin.left.right - pin.right < 0).toBe(true)
  })
})
