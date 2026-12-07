import type { Bounds, HeatmapGrid, HeatmapLayerName, HeatmapResponse } from '../../api/types'
import { latFromMercatorY, mercatorY } from '../../lib/geo'
import { LAYER_MAX } from './ramps'

/** Empty cells around the grid, so the corridor fades out instead of being cut at the texture edge. */
export const EDGE_PAD_CELLS = 2

/** The four layers share one RGBA texel, in this channel order. */
export const LAYER_CHANNELS: readonly HeatmapLayerName[] = ['risk', 'wind_mph', 'rain_in_hr', 'snow_in_hr']

/*
 * The API samples a coarse grid. The GPU's cubic reconstruction alone keeps the sample lattice
 * readable around saturated and quantised weather, so packing first applies a small separable
 * Gaussian. Scalar and mask use one sigma: the shader's quotient is then a true normalised
 * convolution rather than a ratio of two differently scaled edge responses.
 */
const FILTER_SIGMA_CELLS = 1

export interface PackedHeatmap {
  width: number
  height: number
  frames: number
  /** `frames` Gaussian-smoothed RGBA images, one byte per layer per cell, scaled to 0..255 over `LAYER_MAX`. */
  values: Uint8Array<ArrayBuffer>
  /** Gaussian-smoothed corridor coverage, 0..255. */
  mask: Uint8Array<ArrayBuffer>
}

/** The grid's bounds grown by the padding, in the same Web Mercator space the textures are placed in. */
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
function blurPlane(
  src: Float32Array,
  width: number,
  height: number,
  channels: number,
  sigma: number,
): Float32Array {
  const kernel = gaussianKernel(sigma)
  const radius = (kernel.length - 1) / 2
  const pass = (from: Float32Array, horizontal: boolean): Float32Array => {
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
              const source = (horizontal ? y * width + j : j * width + x) * channels + c
              sum += (from[source] ?? 0) * (kernel[k + radius] ?? 0)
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

const byte = (value: number): number => Math.min(255, Math.max(0, Math.round(value * 255)))

/** Every layer of every frame at grid resolution, plus the corridor mask, as bytes to upload once. */
export function packHeatmap(heatmap: HeatmapResponse): PackedHeatmap {
  const { grid } = heatmap
  const width = grid.cols + EDGE_PAD_CELLS * 2
  const height = grid.rows + EDGE_PAD_CELLS * 2
  const frames = heatmap.times_utc.length
  const texel = grid.cells.map((cell) => {
    const col = (cell % grid.cols) + EDGE_PAD_CELLS
    const row = Math.floor(cell / grid.cols) + EDGE_PAD_CELLS
    return row * width + col
  })
  const values = new Uint8Array(width * height * frames * 4)
  const hardMask = new Float32Array(width * height)
  for (const t of texel) {
    hardMask[t] = 1
  }
  const softMask = blurPlane(hardMask, width, height, 1, FILTER_SIGMA_CELLS)
  const mask = new Uint8Array(width * height)
  softMask.forEach((value, index) => {
    mask[index] = byte(value)
  })
  for (let frame = 0; frame < frames; frame++) {
    const plane = new Float32Array(width * height * 4)
    LAYER_CHANNELS.forEach((name, channel) => {
      const layer = heatmap.layers[name]
      const raw = layer.values[frame]
      if (!raw) {
        throw new Error(`Heatmap frame ${frame.toString()} is missing for ${name}`)
      }
      const unit = 1 / (layer.scale * LAYER_MAX[name])
      texel.forEach((t, k) => {
        plane[t * 4 + channel] = Math.min(1, Math.max(0, (raw[k] ?? 0) * unit))
      })
    })
    const soft = blurPlane(plane, width, height, 4, FILTER_SIGMA_CELLS)
    const base = frame * width * height
    for (let t = 0; t < width * height; t++) {
      for (let channel = 0; channel < 4; channel++) {
        values[(base + t) * 4 + channel] = byte(soft[t * 4 + channel] ?? 0)
      }
    }
  }
  return { width, height, frames, values, mask }
}
