import type { HeatmapLayerName, HeatmapResponse, RiskLevel } from '../api/types'
import { levelForScore } from './risk'

export interface FrameData {
  riskLevel: RiskLevel
  riskScore: number
  windMph: number
  rainInHr: number
  snowInHr: number
}

function peak(heatmap: HeatmapResponse, name: HeatmapLayerName, frame: number): number | null {
  const layer = heatmap.layers[name]
  const values = layer.values[frame]
  if (!values?.length) {
    return null
  }
  let max = -Infinity
  for (const value of values) {
    max = Math.max(max, value)
  }
  return max / layer.scale
}

/** Highest corridor value in one committed frame, straight from the returned cells. */
export function frameData(heatmap: HeatmapResponse, frame: number): FrameData | null {
  const riskScore = peak(heatmap, 'risk', frame)
  const windMph = peak(heatmap, 'wind_mph', frame)
  const rainInHr = peak(heatmap, 'rain_in_hr', frame)
  const snowInHr = peak(heatmap, 'snow_in_hr', frame)
  if (riskScore === null || windMph === null || rainInHr === null || snowInHr === null) {
    return null
  }
  return { riskLevel: levelForScore(riskScore), riskScore, windMph, rainInHr, snowInHr }
}
