import { describe, expect, it } from 'vitest'

import type { HeatmapGrid, HeatmapLayer } from '../../api/types'
import { EDGE_PAD_CELLS, paddedBounds, paintFrame } from './paint'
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
  const factor = 6
  const frame = paintFrame(grid, risk, 0, ramp, factor)
  const centreRow = Math.floor(frame.height / 2)
  const alphaAt = (x: number) => pixel(frame.rgba, centreRow * frame.width + x)[3] ?? 0

  it('draws at several times the grid resolution, padded so the corridor can fade out', () => {
    expect(frame.width).toBe((grid.cols + 2 * EDGE_PAD_CELLS) * factor)
    expect(frame.height).toBe((grid.rows + 2 * EDGE_PAD_CELLS) * factor)
    expect(paddedBounds(grid).west).toBeLessThan(grid.bounds.west)
  })

  it('is transparent at the image edge and keeps the ramp colour where it is visible', () => {
    expect(alphaAt(0)).toBe(0)
    expect(alphaAt(frame.width - 1)).toBe(0)
    const strongest = Array.from({ length: frame.width }, (_, x) => x).reduce((a, b) =>
      alphaAt(b) > alphaAt(a) ? b : a,
    )
    expect(pixel(frame.rgba, centreRow * frame.width + strongest).slice(0, 3)).toEqual([200, 100, 50])
  })

  it('falls off smoothly past the corridor: no step between neighbouring pixels', () => {
    const alphas = Array.from({ length: frame.width }, (_, x) => alphaAt(x))
    const steepest = Math.max(...alphas.slice(1).map((a, i) => Math.abs(a - (alphas[i] ?? 0))))
    expect(steepest).toBeLessThan(0.8 * 255 * 0.2)
  })

  it('shows the empty cell between two corridor cells as lower, not as a hole', () => {
    const middle = alphaAt(Math.floor(frame.width / 2))
    expect(middle).toBeGreaterThan(0)
    expect(middle).toBeLessThan(Math.max(...Array.from({ length: frame.width }, (_, x) => alphaAt(x))))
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
