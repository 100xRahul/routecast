import { describe, expect, it } from 'vitest'

import type { HeatmapGrid, HeatmapLayer } from '../../api/types'
import { paintFrame } from './paint'
import { type Ramp, sampleRamp } from './ramps'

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
const ramp: Ramp = {
  min: 0,
  max: 4,
  unit: 'score',
  stops: [
    { value: 0, rgb: [10, 20, 30], alpha: 0 },
    { value: 4, rgb: [200, 100, 50], alpha: 0.8 },
  ],
}

const pixel = (rgba: Uint8ClampedArray, x: number) => [...rgba.slice(x * 4, x * 4 + 4)]

describe('paintFrame', () => {
  it('paints one pixel per grid cell with transparent non-corridor cells', () => {
    const frame = paintFrame(grid, risk, 0, ramp, 1)
    expect(frame.width).toBe(3)
    expect(pixel(frame.rgba, 0)[3]).toBe(0)
    expect(pixel(frame.rgba, 1)).toEqual([0, 0, 0, 0])
    expect(pixel(frame.rgba, 2)).toEqual([200, 100, 50, Math.round(0.8 * 255)])
  })

  it('upscales smoothly: edges fade out while colour stays the ramp colour', () => {
    const frame = paintFrame(grid, risk, 0, ramp, 4)
    expect(frame.width).toBe(12)
    const alphas = Array.from({ length: 12 }, (_, x) => pixel(frame.rgba, x)[3] ?? 0)
    expect(alphas.at(-1)).toBeGreaterThan(alphas.at(-5) ?? 0)
    expect(alphas.some((a) => a > 0 && a < 0.8 * 255)).toBe(true)
    expect(pixel(frame.rgba, 11).slice(0, 3)).toEqual([200, 100, 50])
  })
})

describe('sampleRamp', () => {
  it('clamps below the first and above the last stop', () => {
    expect(sampleRamp(ramp, -3)[3]).toBe(0)
    expect(sampleRamp(ramp, 9)).toEqual([200, 100, 50, 0.8])
  })

  it('interpolates colour and alpha between stops', () => {
    expect(sampleRamp(ramp, 2)).toEqual([105, 60, 40, 0.4])
  })
})
