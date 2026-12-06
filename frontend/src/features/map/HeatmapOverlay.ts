import type { CanvasSource, Map as MapLibreMap } from 'maplibre-gl'

import type { HeatmapResponse } from '../../api/types'
import type { Theme } from '../../lib/theme'
import { cellText } from '../heatmap/cellValue'
import { FrameCache } from '../heatmap/frameCache'
import { paddedBounds } from '../heatmap/paint'
import { HEATMAP_OPACITY, type HeatmapModeConfig } from '../heatmap/ramps'

const SOURCE_ID = 'heatmap'
const LAYER_ID = 'heatmap'
const WORLD: [[number, number], [number, number], [number, number], [number, number]] = [
  [-180, 85],
  [180, 85],
  [180, -85],
  [-180, -85],
]

export class HeatmapOverlay {
  private readonly canvas = document.createElement('canvas')
  private readonly context: CanvasRenderingContext2D
  private cache: FrameCache | null = null
  private heatmap: HeatmapResponse | null = null
  private layerName: HeatmapModeConfig['apiLayer'] = 'risk'
  private frame = 0
  private repaintPending = false

  constructor(
    private readonly map: MapLibreMap,
    theme: Theme,
  ) {
    const context = this.canvas.getContext('2d')
    if (!context) {
      throw new Error('2D canvas is not available')
    }
    this.context = context
    this.canvas.width = 1
    this.canvas.height = 1
    map.addSource(SOURCE_ID, { type: 'canvas', canvas: this.canvas, coordinates: WORLD, animate: false })
    const firstLabel = map.getStyle().layers.find((layer) => layer.type === 'symbol')
    map.addLayer(
      {
        id: LAYER_ID,
        type: 'raster',
        source: SOURCE_ID,
        layout: { visibility: 'none' },
        paint: {
          'raster-opacity': HEATMAP_OPACITY[theme],
          'raster-fade-duration': 0,
          'raster-resampling': 'linear',
        },
      },
      firstLabel?.id,
    )
  }

  private get source(): CanvasSource {
    const source = this.map.getSource<CanvasSource>(SOURCE_ID)
    if (!source) {
      throw new Error('Heatmap source is not registered')
    }
    return source
  }

  setData(heatmap: HeatmapResponse | null, mode: HeatmapModeConfig, visible: boolean): void {
    this.cache?.dispose()
    this.heatmap = heatmap
    this.layerName = mode.apiLayer
    this.cache = heatmap ? new FrameCache(heatmap, mode) : null
    if (heatmap && this.cache) {
      const { west, south, east, north } = paddedBounds(heatmap.grid)
      this.canvas.width = this.cache.width
      this.canvas.height = this.cache.height
      this.source.setCoordinates([
        [west, north],
        [east, north],
        [east, south],
        [west, south],
      ])
      this.cache.warm()
    }
    this.setVisible(visible)
    this.showFrame(this.frame)
  }

  /** The exact returned value under a point at the frame on screen, or null outside the corridor. */
  textAt(lon: number, lat: number): string | null {
    return this.heatmap && this.cache ? cellText(this.heatmap, this.layerName, this.frame, lon, lat) : null
  }

  get visible(): boolean {
    return this.cache !== null && this.map.getLayoutProperty(LAYER_ID, 'visibility') === 'visible'
  }

  setVisible(visible: boolean): void {
    this.map.setLayoutProperty(LAYER_ID, 'visibility', visible && this.cache ? 'visible' : 'none')
  }

  showFrame(hour: number): void {
    this.frame = hour
    if (!this.cache) {
      return
    }
    const painted = this.cache.get(hour)
    this.context.putImageData(new ImageData(painted.rgba, painted.width, painted.height), 0, 0)
    this.requestTextureUpload()
  }

  private requestTextureUpload(): void {
    if (this.repaintPending) {
      return
    }
    this.repaintPending = true
    this.source.play()
    void this.map.once('render', () => {
      this.source.pause()
      this.repaintPending = false
    })
  }

  dispose(): void {
    this.cache?.dispose()
  }
}
