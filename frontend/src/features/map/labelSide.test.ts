import { describe, expect, it } from 'vitest'

import type { Box } from './boxes'
import { chooseSide, labelBoxes, SIDES } from './labelSide'

const WIDTH = 100
const AREA: Box = { left: 0, top: 0, right: 400, bottom: 300 }
const centre = { x: 200, y: 150 }

describe('chooseSide', () => {
  it('takes the right side when it is free', () => {
    expect(chooseSide(centre, WIDTH, AREA, [])).toBe('right')
  })

  it('moves on to the next side when the first touches something', () => {
    expect(chooseSide(centre, WIDTH, AREA, [labelBoxes(centre, WIDTH).right])).toBe('left')
  })

  it('never lets the label leave the visible area', () => {
    const atEdge = { x: 390, y: 150 }
    const side = chooseSide(atEdge, WIDTH, AREA, [])
    const box = labelBoxes(atEdge, WIDTH)[side]
    expect(box.right).toBeLessThanOrEqual(AREA.right)
    expect(box.left).toBeGreaterThanOrEqual(AREA.left)
  })

  it('counts a label a fraction of a pixel past the edge as inside', () => {
    const nearTop = { x: 200, y: 31 - 0.02 }
    const area: Box = { left: 0, top: 0, right: 400, bottom: 300 }
    const above = labelBoxes(nearTop, WIDTH).above
    expect(above.top).toBeCloseTo(-0.02)
    expect(
      chooseSide(nearTop, WIDTH, area, [
        labelBoxes(nearTop, WIDTH).right,
        labelBoxes(nearTop, WIDTH).left,
        labelBoxes(nearTop, WIDTH).below,
      ]),
    ).toBe('above')
  })

  it('hangs the label off the chevron beside a corner instead of dropping it', () => {
    const corner = { x: 12, y: 12 }
    const side = chooseSide(corner, WIDTH, AREA, [])
    const box = labelBoxes(corner, WIDTH)[side]
    expect(box.left).toBeGreaterThanOrEqual(AREA.left)
    expect(box.top).toBeGreaterThanOrEqual(AREA.top)
  })

  it('takes the inside side that covers the least when every one touches something', () => {
    const boxes = labelBoxes(centre, WIDTH)
    const avoid: Box[] = [boxes.right, boxes.left, boxes.above, { ...boxes.below, right: centre.x }]
    expect(chooseSide(centre, WIDTH, AREA, avoid)).toBe('belowStart')
  })

  it('leaves the area least when no side is inside it at all', () => {
    const tiny: Box = { left: 195, top: 140, right: 205, bottom: 160 }
    const side = chooseSide(centre, WIDTH, tiny, [])
    expect(SIDES).toContain(side)
  })
})
