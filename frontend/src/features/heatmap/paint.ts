import type { HeatmapGrid, HeatmapLayer } from '../../api/types'
import { at } from '../../lib/array'
import { type Ramp, sampleRamp } from './ramps'

export interface PaintedFrame {
  width: number
  height: number
  rgba: Uint8ClampedArray<ArrayBuffer>
}

const smoothstep = (t: number) => t * t * (3 - 2 * t)

interface AxisWeights {
  lo: Int32Array
  hi: Int32Array
  w: Float32Array
}

function axisWeights(size: number, factor: number): AxisWeights {
  const out = size * factor
  const lo = new Int32Array(out)
  const hi = new Int32Array(out)
  const w = new Float32Array(out)
  for (let o = 0; o < out; o++) {
    const src = Math.min(size - 1, Math.max(0, (o + 0.5) / factor - 0.5))
    const i = Math.min(size - 2, Math.floor(src))
    const first = Math.max(0, i)
    lo[o] = first
    hi[o] = Math.min(size - 1, i + 1)
    w[o] = smoothstep(src - first)
  }
  return { lo, hi, w }
}

/** Premultiplied RGBA, one pixel per grid cell; alpha 0 outside the corridor. */
function paintCells(grid: HeatmapGrid, layer: HeatmapLayer, frame: number, ramp: Ramp): Float32Array {
  const premultiplied = new Float32Array(grid.cols * grid.rows * 4)
  const values = layer.values[frame]
  if (!values) {
    throw new Error(`Heatmap frame ${frame.toString()} is missing`)
  }
  grid.cells.forEach((cell, k) => {
    const [r, g, b, a] = sampleRamp(ramp, (values[k] ?? 0) / layer.scale)
    const o = cell * 4
    premultiplied[o] = r * a
    premultiplied[o + 1] = g * a
    premultiplied[o + 2] = b * a
    premultiplied[o + 3] = a
  })
  return premultiplied
}

function blend(
  cells: Float32Array,
  corners: readonly number[],
  channel: number,
  wx: number,
  wy: number,
): number {
  const [i00, i10, i01, i11] = corners as [number, number, number, number]
  const top = at(cells, i00 + channel) * (1 - wx) + at(cells, i10 + channel) * wx
  const bottom = at(cells, i01 + channel) * (1 - wx) + at(cells, i11 + channel) * wx
  return top * (1 - wy) + bottom * wy
}

export function paintFrame(
  grid: HeatmapGrid,
  layer: HeatmapLayer,
  frame: number,
  ramp: Ramp,
  factor: number,
): PaintedFrame {
  const cells = paintCells(grid, layer, frame, ramp)
  const width = grid.cols * factor
  const height = grid.rows * factor
  const xs = axisWeights(grid.cols, factor)
  const ys = axisWeights(grid.rows, factor)
  const rgba = new Uint8ClampedArray(width * height * 4)
  const corners = [0, 0, 0, 0]
  for (let y = 0; y < height; y++) {
    const row0 = at(ys.lo, y) * grid.cols
    const row1 = at(ys.hi, y) * grid.cols
    const wy = at(ys.w, y)
    for (let x = 0; x < width; x++) {
      const wx = at(xs.w, x)
      corners[0] = (row0 + at(xs.lo, x)) * 4
      corners[1] = (row0 + at(xs.hi, x)) * 4
      corners[2] = (row1 + at(xs.lo, x)) * 4
      corners[3] = (row1 + at(xs.hi, x)) * 4
      const alpha = blend(cells, corners, 3, wx, wy)
      if (alpha > 0.001) {
        const o = (y * width + x) * 4
        rgba[o] = blend(cells, corners, 0, wx, wy) / alpha
        rgba[o + 1] = blend(cells, corners, 1, wx, wy) / alpha
        rgba[o + 2] = blend(cells, corners, 2, wx, wy) / alpha
        rgba[o + 3] = alpha * 255
      }
    }
  }
  return { width, height, rgba }
}
