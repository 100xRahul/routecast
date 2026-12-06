import type { HeatmapGrid, HeatmapLayerName, HeatmapResponse } from '../../api/types'
import { formatNumber } from '../../lib/format'
import { LEVEL_LABEL, RISK_LEVELS } from '../../lib/risk'

const mercatorY = (latDeg: number): number => Math.log(Math.tan(Math.PI / 4 + (latDeg * Math.PI) / 360))

function cellOffset(grid: HeatmapGrid, lon: number, lat: number): number | null {
  const { west, south, east, north } = grid.bounds
  if (lon < west || lon >= east || lat <= south || lat > north) {
    return null
  }
  const col = Math.floor(((lon - west) / (east - west)) * grid.cols)
  const top = mercatorY(north)
  const row = Math.floor(((top - mercatorY(lat)) / (top - mercatorY(south))) * grid.rows)
  const wanted = row * grid.cols + col
  let lo = 0
  let hi = grid.cells.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const cell = grid.cells[mid]
    if (cell === wanted) {
      return mid
    }
    if ((cell ?? 0) < wanted) {
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return null
}

const WORDS: Record<HeatmapLayerName, { name: string; digits: number }> = {
  risk: { name: 'Risk', digits: 1 },
  wind_mph: { name: 'Sustained wind', digits: 0 },
  rain_in_hr: { name: 'Rain', digits: 2 },
  snow_in_hr: { name: 'Snowfall rate', digits: 2 },
}

/** The exact returned value for the cell under a point at one frame, as text; null outside the corridor. */
export function cellText(
  heatmap: HeatmapResponse,
  layerName: HeatmapLayerName,
  frame: number,
  lon: number,
  lat: number,
): string | null {
  const k = cellOffset(heatmap.grid, lon, lat)
  const layer = heatmap.layers[layerName]
  const raw = k === null ? undefined : layer.values[frame]?.[k]
  if (raw === undefined) {
    return null
  }
  const value = raw / layer.scale
  const { name, digits } = WORDS[layerName]
  if (layerName === 'risk') {
    // SPEC 7.4 guarantees level index = floor(score), capped at No Travel.
    const level = RISK_LEVELS[Math.min(Math.floor(value), RISK_LEVELS.length - 1)]
    return `${level ? LEVEL_LABEL[level] : ''}, score ${formatNumber(value, digits)} / 4`
  }
  return `${name} ${formatNumber(value, digits)} ${layer.unit}`
}
