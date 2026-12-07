import { describe, expect, it } from 'vitest'

import type { Box } from './boxes'
import { type CalloutBox, chooseSide, labelBoxes, SIDES } from './labelSide'

const SIZE = { width: 100, height: 16 }
const AREA: Box = { left: 0, top: 0, right: 400, bottom: 300 }
const centre = { x: 200, y: 150 }
const choose = (at = centre, avoid: Box[] = [], callouts: CalloutBox[] = [], area = AREA, size = SIZE) =>
  chooseSide(at, size, area, avoid, callouts)
const callout = (box: Box, routeId = 'B', selected = false): CalloutBox => ({ routeId, selected, box })

describe('chooseSide', () => {
  it('takes the right side when it is free', () => {
    expect(choose().side).toBe('right')
  })

  it('moves on to the next side when the first touches something', () => {
    expect(choose(centre, [labelBoxes(centre, SIZE).right]).side).toBe('left')
  })

  it('never lets the label leave the visible area', () => {
    const atEdge = { x: 390, y: 150 }
    const box = labelBoxes(atEdge, SIZE)[choose(atEdge).side]
    expect(box.right).toBeLessThanOrEqual(AREA.right)
    expect(box.left).toBeGreaterThanOrEqual(AREA.left)
  })

  it('counts a label a fraction of a pixel past the edge as inside', () => {
    const nearTop = { x: 200, y: 31 - 0.02 }
    const boxes = labelBoxes(nearTop, SIZE)
    expect(boxes.above.top).toBeCloseTo(-0.02)
    expect(choose(nearTop, [boxes.right, boxes.left, boxes.below]).side).toBe('above')
  })

  it('hangs the label off the chevron beside a corner instead of dropping it', () => {
    const corner = { x: 12, y: 12 }
    const box = labelBoxes(corner, SIZE)[choose(corner).side]
    expect(box.left).toBeGreaterThanOrEqual(AREA.left)
    expect(box.top).toBeGreaterThanOrEqual(AREA.top)
  })

  it('is as tall and wide as the text it holds, so a larger text size moves it clear', () => {
    const roomy = { width: 200, height: 32 }
    const boxes = labelBoxes(centre, roomy)
    expect(boxes.right.bottom - boxes.right.top).toBe(32)
    expect(boxes.above.bottom).toBe(centre.y - 15)
    const wall: Box = { left: centre.x + 15 + 100, top: 0, right: 400, bottom: 300 }
    expect(choose(centre, [wall], [], AREA, SIZE).side).toBe('right')
    expect(choose(centre, [wall], [], AREA, roomy).side).not.toBe('right')
  })

  describe('with route callouts', () => {
    const boxes = labelBoxes(centre, SIZE)

    it('does not hide a callout while a side is clear of everything', () => {
      const { side, hides } = choose(centre, [], [callout(boxes.right)])
      expect(side).toBe('left')
      expect(hides.size).toBe(0)
    })

    it('covers a callout, and hides it, only when every inside side touches something', () => {
      const all = SIDES.map((s, i) => callout(boxes[s], `R${i.toString()}`))
      const { side, hides } = choose(centre, [], all)
      expect(side).toBe('right')
      expect([...hides]).toEqual(['R0'])
    })

    it('prefers a side that covers only unselected callouts', () => {
      const blocking = [
        callout(boxes.right, 'A', true),
        callout(boxes.left, 'C', false),
        ...(['below', 'above', 'belowStart', 'aboveStart', 'belowEnd', 'aboveEnd'] as const).map((s, i) =>
          callout(boxes[s], `S${i.toString()}`, true),
        ),
      ]
      const { side, hides } = choose(centre, [], blocking)
      expect(side).toBe('left')
      expect([...hides]).toEqual(['C'])
    })

    it('keeps off place names and glyphs even when that means covering a callout', () => {
      const { side, hides } = choose(centre, [boxes.right, boxes.left], [callout(boxes.below)])
      expect(side).not.toBe('below')
      expect(hides.has('B')).toBe(side === 'belowStart' || side === 'belowEnd')
    })
  })

  it('takes the inside side that covers the least when every one touches something', () => {
    const boxes = labelBoxes(centre, SIZE)
    const avoid: Box[] = [boxes.right, boxes.left, boxes.above, { ...boxes.below, right: centre.x }]
    expect(choose(centre, avoid).side).toBe('belowStart')
  })

  it('leaves the area least when no side is inside it at all', () => {
    const tiny: Box = { left: 195, top: 140, right: 205, bottom: 160 }
    expect(SIDES).toContain(choose(centre, [], [], tiny).side)
  })
})
