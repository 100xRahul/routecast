import { describe, expect, it } from 'vitest'

import type { HeatmapGrid, HeatmapLayer } from '../../api/types'
import { paintFrame } from './paint'
import { HEATMAP_MODES, sampleRamp } from './ramps'

const grid: HeatmapGrid = {
  projection: 'EPSG:3857',
  bounds: { west: 0, south: 0, east: 3, north: 1 },
  cols: 3,
  rows: 1,
  cell_size_m: 1,
  lons: [0, 1, 2],
  lats: [0],
  cells: [0, 2],
}
const risk: HeatmapLayer = { scale: 10, unit: 'score', values: [[0, 40]] }
const riskMode = HEATMAP_MODES.find((mode) => mode.id === 'risk')

const pixel = (rgba: Uint8ClampedArray, x: number) => [...rgba.slice(x * 4, x * 4 + 4)]

describe('paintFrame', () => {
  const ramp = riskMode?.ramp
  if (!ramp) {
    throw new Error('risk ramp missing')
  }

  it('paints one pixel per grid cell with transparent non-corridor cells', () => {
    const frame = paintFrame(grid, risk, 0, ramp, 1)
    expect(frame.width).toBe(3)
    expect(pixel(frame.rgba, 0)[3]).toBe(0)
    expect(pixel(frame.rgba, 1)).toEqual([0, 0, 0, 0])
    expect(pixel(frame.rgba, 2)).toEqual([0x5b, 0x1a, 0x7a, Math.round(0.75 * 255)])
  })

  it('upscales smoothly: edges fade out while colour stays the ramp colour', () => {
    const frame = paintFrame(grid, risk, 0, ramp, 4)
    expect(frame.width).toBe(12)
    const alphas = Array.from({ length: 12 }, (_, x) => pixel(frame.rgba, x)[3] ?? 0)
    expect(alphas.at(-1)).toBeGreaterThan(alphas.at(-5) ?? 0)
    expect(alphas.some((a) => a > 0 && a < 0.75 * 255)).toBe(true)
    expect(pixel(frame.rgba, 11).slice(0, 3)).toEqual([0x5b, 0x1a, 0x7a])
  })
})

describe('sampleRamp', () => {
  it.each([
    ['risk 0 is transparent', 'risk', 0, 0],
    ['risk 4 caps at 0.75', 'risk', 4, 0.75],
    ['wind below 10 mph is transparent', 'wind', 9, 0],
    ['rain 0 is transparent', 'rain', 0, 0],
    ['snow 0 is transparent', 'snow', 0, 0],
  ])('%s', (_name, id, value, alpha) => {
    const mode = HEATMAP_MODES.find((candidate) => candidate.id === id)
    expect(mode && sampleRamp(mode.ramp, value)[3]).toBeCloseTo(alpha)
  })
})
