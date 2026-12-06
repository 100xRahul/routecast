import type { HeatmapResponse } from '../../api/types'
import { EDGE_PAD_CELLS, type PaintedFrame, paintFrame } from './paint'
import type { HeatmapModeConfig } from './ramps'

const TARGET_PIXELS = 640
const WARM_CHUNK = 6

export class FrameCache {
  readonly width: number
  readonly height: number
  readonly frameCount: number
  private readonly frames = new Map<number, PaintedFrame>()
  private readonly factor: number
  private warmTimer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly heatmap: HeatmapResponse,
    private readonly mode: HeatmapModeConfig,
  ) {
    const { cols, rows } = heatmap.grid
    const padded = EDGE_PAD_CELLS * 2
    this.factor = Math.max(1, Math.round(TARGET_PIXELS / (Math.max(cols, rows) + padded)))
    this.width = (cols + padded) * this.factor
    this.height = (rows + padded) * this.factor
    this.frameCount = heatmap.times_utc.length
  }

  get(frame: number): PaintedFrame {
    let painted = this.frames.get(frame)
    if (!painted) {
      painted = paintFrame(
        this.heatmap.grid,
        this.heatmap.layers[this.mode.apiLayer],
        frame,
        this.mode.ramp,
        this.factor,
      )
      this.frames.set(frame, painted)
    }
    return painted
  }

  warm(): void {
    let next = 0
    const step = () => {
      const end = Math.min(this.frameCount, next + WARM_CHUNK)
      for (; next < end; next++) {
        this.get(next)
      }
      this.warmTimer = next < this.frameCount ? setTimeout(step, 0) : undefined
    }
    this.warmTimer = setTimeout(step, 0)
  }

  dispose(): void {
    clearTimeout(this.warmTimer)
    this.frames.clear()
  }
}
