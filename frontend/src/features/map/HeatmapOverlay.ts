import type { Map as MapLibreMap } from 'maplibre-gl'

import type { HeatmapResponse } from '../../api/types'
import { cellText } from '../heatmap/cellValue'
import { HeatmapLayer } from '../heatmap/HeatmapLayer'
import { LAYER_CHANNELS, packHeatmap, paddedBounds } from '../heatmap/pack'
import { type HeatmapModeConfig, rampTexels } from '../heatmap/ramps'

const LAYER_ID = 'heatmap'

/** Owns the heatmap's place in the style and what the CPU needs to answer "what is under this point". */
export class HeatmapOverlay {
  private readonly layer = new HeatmapLayer(LAYER_ID)
  private heatmap: HeatmapResponse | null = null
  private layerName: HeatmapModeConfig['apiLayer'] = 'risk'
  private frame = 0
  private visibleNow = false

  constructor(private readonly map: MapLibreMap) {
    this.attach()
  }

  /** Puts the layer under the basemap labels; a style swap drops it, so this runs again on `style.load`. */
  attach(): void {
    if (this.map.getLayer(LAYER_ID)) {
      this.map.removeLayer(LAYER_ID)
    }
    const firstLabel = this.map.getStyle().layers.find((layer) => layer.type === 'symbol')
    this.map.addLayer(this.layer, firstLabel?.id)
    this.map.setLayoutProperty(LAYER_ID, 'visibility', this.visibleNow ? 'visible' : 'none')
  }

  setData(heatmap: HeatmapResponse | null, mode: HeatmapModeConfig, visible: boolean): void {
    if (heatmap !== this.heatmap) {
      this.heatmap = heatmap
      this.layer.setData(heatmap ? packHeatmap(heatmap) : null, heatmap ? paddedBounds(heatmap.grid) : null)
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
    this.map.setLayoutProperty(LAYER_ID, 'visibility', this.visibleNow ? 'visible' : 'none')
    if (this.visibleNow) {
      this.layer.showFrame(this.frame, false)
    }
  }

  showFrame(hour: number, animate: boolean): void {
    this.frame = hour
    if (this.visibleNow) {
      this.layer.showFrame(hour, animate)
    }
  }

  dispose(): void {
    if (this.map.getLayer(LAYER_ID)) {
      this.map.removeLayer(LAYER_ID)
    }
  }
}
