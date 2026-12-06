import type { Bounds, HeatmapGrid, HeatmapLayer } from '../../api/types'
import { at } from '../../lib/array'
import { latFromMercatorY, mercatorY } from '../../lib/geo'
import { type Ramp, sampleRamp } from './ramps'

export interface PaintedFrame {
  width: number
  height: number
  rgba: Uint8ClampedArray<ArrayBuffer>
}

/** Empty cells around the grid, so the corridor fades out instead of being cut at the image edge. */
export const EDGE_PAD_CELLS = 2
const COLOUR_SIGMA_CELLS = 0.9
const MASK_SIGMA_CELLS = 1
const CHANNELS = 4

/** The grid's bounds grown by the padding, in the same Web Mercator space the image is placed in. */
export function paddedBounds(grid: HeatmapGrid): Bounds {
  const { west, south, east, north } = grid.bounds
  const lonPad = ((east - west) / grid.cols) * EDGE_PAD_CELLS
  const top = mercatorY(north)
  const bottom = mercatorY(south)
  const yPad = ((top - bottom) / grid.rows) * EDGE_PAD_CELLS
  return {
    west: west - lonPad,
    east: east + lonPad,
    north: latFromMercatorY(top + yPad),
    south: latFromMercatorY(bottom - yPad),
  }
}

function gaussianKernel(sigma: number): Float32Array {
  const radius = Math.ceil(sigma * 3)
  const kernel = new Float32Array(radius * 2 + 1)
  let sum = 0
  for (let i = -radius; i <= radius; i++) {
    const weight = Math.exp(-(i * i) / (2 * sigma * sigma))
    kernel[i + radius] = weight
    sum += weight
  }
  return kernel.map((weight) => weight / sum)
}

/** Separable Gaussian blur of an interleaved image; outside the image counts as empty. */
function blur(src: Float32Array, width: number, height: number, channels: number, sigma: number) {
  const kernel = gaussianKernel(sigma)
  const radius = (kernel.length - 1) / 2
  const pass = (from: Float32Array, horizontal: boolean) => {
    const out = new Float32Array(from.length)
    const length = horizontal ? width : height
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const along = horizontal ? x : y
        for (let c = 0; c < channels; c++) {
          let sum = 0
          for (let k = -radius; k <= radius; k++) {
            const j = along + k
            if (j >= 0 && j < length) {
              const o = (horizontal ? y * width + j : j * width + x) * channels + c
              sum += at(from, o) * at(kernel, k + radius)
            }
          }
          out[(y * width + x) * channels + c] = sum
        }
      }
    }
    return out
  }
  return pass(pass(src, true), false)
}

/** Catmull-Rom weights for the four source samples around each output sample. */
function cubicAxis(size: number, factor: number) {
  const out = size * factor
  const index = new Int32Array(out * 4)
  const weight = new Float32Array(out * 4)
  for (let o = 0; o < out; o++) {
    const src = (o + 0.5) / factor - 0.5
    const base = Math.floor(src)
    const t = src - base
    const w = [
      0.5 * (-t * t * t + 2 * t * t - t),
      0.5 * (3 * t * t * t - 5 * t * t + 2),
      0.5 * (-3 * t * t * t + 4 * t * t + t),
      0.5 * (t * t * t - t * t),
    ]
    for (let k = 0; k < 4; k++) {
      index[o * 4 + k] = Math.min(size - 1, Math.max(0, base - 1 + k))
      weight[o * 4 + k] = at(w, k)
    }
  }
  return { index, weight }
}

function upscale(src: Float32Array, width: number, height: number, channels: number, factor: number) {
  const xs = cubicAxis(width, factor)
  const ys = cubicAxis(height, factor)
  const outW = width * factor
  const outH = height * factor
  const wide = new Float32Array(outW * height * channels)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < outW; x++) {
      for (let c = 0; c < channels; c++) {
        let sum = 0
        for (let k = 0; k < 4; k++) {
          sum += at(src, (y * width + at(xs.index, x * 4 + k)) * channels + c) * at(xs.weight, x * 4 + k)
        }
        wide[(y * outW + x) * channels + c] = sum
      }
    }
  }
  const out = new Float32Array(outW * outH * channels)
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      for (let c = 0; c < channels; c++) {
        let sum = 0
        for (let k = 0; k < 4; k++) {
          sum += at(wide, (at(ys.index, y * 4 + k) * outW + x) * channels + c) * at(ys.weight, y * 4 + k)
        }
        out[(y * outW + x) * channels + c] = sum
      }
    }
  }
  return out
}

const smoothstep = (t: number) => t * t * (3 - 2 * t)

/** Premultiplied RGBA and a separate corridor mask, both on the padded grid. */
function paintCells(grid: HeatmapGrid, layer: HeatmapLayer, frame: number, ramp: Ramp) {
  const width = grid.cols + EDGE_PAD_CELLS * 2
  const height = grid.rows + EDGE_PAD_CELLS * 2
  const colour = new Float32Array(width * height * CHANNELS)
  const mask = new Float32Array(width * height)
  const values = layer.values[frame]
  if (!values) {
    throw new Error(`Heatmap frame ${frame.toString()} is missing`)
  }
  grid.cells.forEach((cell, k) => {
    const col = (cell % grid.cols) + EDGE_PAD_CELLS
    const row = Math.floor(cell / grid.cols) + EDGE_PAD_CELLS
    const [r, g, b, a] = sampleRamp(ramp, (values[k] ?? 0) / layer.scale)
    const o = (row * width + col) * CHANNELS
    colour[o] = r * a
    colour[o + 1] = g * a
    colour[o + 2] = b * a
    colour[o + 3] = a
    mask[row * width + col] = 1
  })
  return { colour, mask, width, height }
}

/**
 * One frame as an image several times the grid's resolution. The colour field and the corridor
 * mask are blurred at grid scale, then upsampled with a cubic filter, so no cell edge survives
 * and the alpha falls off softly where the corridor ends.
 */
export function paintFrame(
  grid: HeatmapGrid,
  layer: HeatmapLayer,
  frame: number,
  ramp: Ramp,
  factor: number,
): PaintedFrame {
  const { colour, mask, width, height } = paintCells(grid, layer, frame, ramp)
  const soft = upscale(
    blur(colour, width, height, CHANNELS, COLOUR_SIGMA_CELLS),
    width,
    height,
    CHANNELS,
    factor,
  )
  const edge = upscale(blur(mask, width, height, 1, MASK_SIGMA_CELLS), width, height, 1, factor)
  const rgba = new Uint8ClampedArray(width * factor * height * factor * 4)
  for (let p = 0; p < edge.length; p++) {
    const alpha = at(soft, p * CHANNELS + 3)
    const feather = smoothstep(Math.min(1, Math.max(0, (at(edge, p) - 0.05) / 0.35)))
    if (alpha > 0.001 && feather > 0) {
      rgba[p * 4] = at(soft, p * CHANNELS) / alpha
      rgba[p * 4 + 1] = at(soft, p * CHANNELS + 1) / alpha
      rgba[p * 4 + 2] = at(soft, p * CHANNELS + 2) / alpha
      rgba[p * 4 + 3] = Math.min(1, alpha * feather) * 255
    }
  }
  return { width: width * factor, height: height * factor, rgba }
}
