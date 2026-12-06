import { describe, expect, it } from 'vitest'

import type { HeatmapLayer, HeatmapResponse } from '../../api/types'
import { EDGE_PAD_CELLS, packHeatmap } from './pack'
import { heatmapModes, rampTexels } from './ramps'

const layer = (scale: number, values: number[][]): HeatmapLayer => ({ scale, unit: '', values })

const heatmap: HeatmapResponse = {
  start_utc: '2026-12-07T13:00:00Z',
  times_utc: ['2026-12-07T13:00:00Z', '2026-12-07T14:00:00Z'],
  grid: {
    projection: 'EPSG:3857',
    bounds: { west: 0, south: 0, east: 3, north: 2 },
    cols: 3,
    rows: 2,
    cell_size_m: 1,
    lons: [0, 1, 2],
    lats: [0, 1],
    cells: [0, 4],
  },
  layers: {
    risk: layer(10, [
      [40, 20],
      [0, 10],
    ]),
    wind_mph: layer(1, [
      [30, 60],
      [90, 0],
    ]),
    rain_in_hr: layer(100, [
      [100, 40],
      [0, 0],
    ]),
    snow_in_hr: layer(100, [
      [0, 0],
      [300, 150],
    ]),
  },
  meta: { cells: 2, frames: 2, generated_at: '2026-12-07T12:55:00Z' },
}

describe('packHeatmap', () => {
  const packed = packHeatmap(heatmap)
  const texel = (frame: number, col: number, row: number) => {
    const at = ((frame * packed.height + row + EDGE_PAD_CELLS) * packed.width + col + EDGE_PAD_CELLS) * 4
    return [...packed.values.slice(at, at + 4)]
  }

  it('pads the grid and marks only corridor cells in the mask', () => {
    expect([packed.width, packed.height, packed.frames]).toEqual([
      3 + 2 * EDGE_PAD_CELLS,
      2 + 2 * EDGE_PAD_CELLS,
      2,
    ])
    const inside = [...packed.mask].filter((byte) => byte === 255).length
    expect(inside).toBe(2)
  })

  it('puts cell k at its row-major position and scales each layer over its own range', () => {
    expect(texel(0, 0, 0)).toEqual([255, 128, 255, 0])
    expect(texel(0, 1, 1)).toEqual([128, 255, 102, 0])
  })

  it('clamps values beyond a layer range', () => {
    expect(texel(1, 0, 0)).toEqual([0, 255, 0, 255])
  })
})

describe('rampTexels', () => {
  it('is premultiplied, transparent at zero on a physical ramp and capped by the theme', () => {
    const texels = rampTexels(heatmapModes('dark')[1]!.ramp)
    expect([...texels.slice(0, 4)]).toEqual([0, 0, 0, 0])
    const last = texels.slice(-4)
    expect(last[3]).toBe(Math.round(0.45 * 255))
    expect(last[0]).toBeLessThanOrEqual(last[3] ?? 0)
  })

  it('shows Low risk at a third of the cap', () => {
    const risk = heatmapModes('light')[0]!.ramp
    expect(rampTexels(risk)[3]).toBe(Math.round((0.55 / 3) * 255))
  })
})
