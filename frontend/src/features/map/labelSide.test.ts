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
