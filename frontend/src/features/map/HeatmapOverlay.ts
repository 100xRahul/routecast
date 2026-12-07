import type { Map as MapLibreMap } from 'maplibre-gl'

import type { HeatmapResponse } from '../../api/types'
import { cellText } from '../heatmap/cellValue'
import { HeatmapLayer } from '../heatmap/HeatmapLayer'
import { LAYER_CHANNELS, packHeatmap, paddedBounds } from '../heatmap/pack'
import { type HeatmapModeConfig, rampTexels } from '../heatmap/ramps'

const LAYER_ID = 'heatmap'

/** After the next paint: `requestAnimationFrame` runs before it, the timer after it. */
function afterPaint(work: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const frame = requestAnimationFrame(() => {
    timer = setTimeout(work, 0)
  })
  return () => {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
  }
}

/**
 * Owns the heatmap's place in the style and what the CPU needs to answer "what is under this point". The layer
 * is added, and the response packed and uploaded, only after the frame that follows its arrival, in separate
 * tasks: compiling the shader and filling the textures must not delay the recommendation that is on screen first.
 */
export class HeatmapOverlay {
  private readonly layer = new HeatmapLayer(LAYER_ID)
  private heatmap: HeatmapResponse | null = null
  private layerName: HeatmapModeConfig['apiLayer'] = 'risk'
  private frame = 0
  private visibleNow = false
  private attached = false
  private cancelLoad: (() => void) | null = null

  constructor(private readonly map: MapLibreMap) {}

  /** The style swap's replacement for `attach`: only a layer that was added before is added again. */
  reattach(): void {
    if (this.attached) {
      this.attach()
    }
  }

  setData(heatmap: HeatmapResponse | null, mode: HeatmapModeConfig, visible: boolean): void {
    if (heatmap !== this.heatmap) {
      this.heatmap = heatmap
      this.cancelLoad?.()
      this.cancelLoad = null
      if (heatmap) {
        this.cancelLoad = afterPaint(() => {
          this.attach()
          this.cancelLoad = afterPaint(() => {
            this.layer.setData(packHeatmap(heatmap), paddedBounds(heatmap.grid))
            this.cancelLoad = null
            this.map.triggerRepaint()
          })
        })
      } else {
        this.layer.setData(null, null)
      }
    }
    this.layerName = mode.apiLayer
    this.layer.setRamp(LAYER_CHANNELS.indexOf(mode.apiLayer), rampTexels(mode.ramp))
    this.setVisible(visible)
  }

  /** The exact returned value under a point at the frame on screen, or null outside the corridor. */
  textAt(lon: number, lat: number): string | null {
    return this.heatmap ? cellText(this.heatmap, this.layerName, this.frame, lon, lat) : null
  }

  get visible(): boolean {
    return this.visibleNow
  }

  /** A hidden layer is skipped by MapLibre entirely, so it costs no draw calls and no uniform updates. */
  setVisible(visible: boolean): void {
    this.visibleNow = visible && this.heatmap !== null
    this.applyVisibility()
    if (this.visibleNow) {
      this.layer.showFrame(this.frame, false)
    }
  }

  /** Puts the layer under the basemap labels; a style swap drops it, so this runs again on `style.load`. */
  private attach(): void {
    if (this.map.getLayer(LAYER_ID)) {
      this.map.removeLayer(LAYER_ID)
    }
    const firstLabel = this.map.getStyle().layers.find((layer) => layer.type === 'symbol')
    this.map.addLayer(this.layer, firstLabel?.id)
    this.attached = true
    this.applyVisibility()
  }

  private applyVisibility(): void {
    if (this.attached && this.map.getLayer(LAYER_ID)) {
      this.map.setLayoutProperty(LAYER_ID, 'visibility', this.visibleNow ? 'visible' : 'none')
    }
  }

  showFrame(hour: number, animate: boolean): void {
    this.frame = hour
    if (this.visibleNow) {
      this.layer.showFrame(hour, animate)
    }
  }

  dispose(): void {
    this.cancelLoad?.()
    if (this.map.getLayer(LAYER_ID)) {
      this.map.removeLayer(LAYER_ID)
    }
  }
}
