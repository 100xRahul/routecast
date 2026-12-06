import type { Bounds, HeatmapGrid, HeatmapLayerName, HeatmapResponse } from '../../api/types'
import { latFromMercatorY, mercatorY } from '../../lib/geo'
import { LAYER_MAX } from './ramps'

/** Empty cells around the grid, so the corridor fades out instead of being cut at the texture edge. */
export const EDGE_PAD_CELLS = 2

/** The four layers share one RGBA texel, in this channel order. */
export const LAYER_CHANNELS: readonly HeatmapLayerName[] = ['risk', 'wind_mph', 'rain_in_hr', 'snow_in_hr']

export interface PackedHeatmap {
  width: number
  height: number
  frames: number
  /** `frames` RGBA images, one byte per layer per cell, each layer scaled to 0..255 over `LAYER_MAX`. */
  values: Uint8Array<ArrayBuffer>
  /** 255 on corridor cells, 0 elsewhere. */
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
  const mask = new Uint8Array(width * height)
  for (const t of texel) {
    mask[t] = 255
  }
  LAYER_CHANNELS.forEach((name, channel) => {
    const layer = heatmap.layers[name]
    const unit = 255 / (layer.scale * LAYER_MAX[name])
    for (let frame = 0; frame < frames; frame++) {
      const raw = layer.values[frame]
      if (!raw) {
        throw new Error(`Heatmap frame ${frame.toString()} is missing for ${name}`)
      }
      const base = frame * width * height
      texel.forEach((t, k) => {
        values[(base + t) * 4 + channel] = Math.min(255, Math.max(0, Math.round((raw[k] ?? 0) * unit)))
      })
    }
  })
  return { width, height, frames, values, mask }
}
