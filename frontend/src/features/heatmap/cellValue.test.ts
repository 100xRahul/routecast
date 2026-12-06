import { describe, expect, it } from 'vitest'

import type { HeatmapResponse } from '../../api/types'
import { cellText } from './cellValue'

const heatmap = {
  grid: {
    bounds: { west: -105, south: 39, east: -103, north: 41 },
    cols: 2,
    rows: 2,
    cells: [0, 3],
  },
  layers: {
    risk: { scale: 10, unit: 'score', values: [[27, 5]] },
    wind_mph: { scale: 1, unit: 'mph', values: [[34, 8]] },
    rain_in_hr: { scale: 100, unit: 'in/hr', values: [[0, 0]] },
    snow_in_hr: { scale: 100, unit: 'in/hr', values: [[0, 0]] },
  },
} as unknown as HeatmapResponse

describe('cellText', () => {
  it('names the level beside the exact score for the risk layer', () => {
    expect(cellText(heatmap, 'risk', 0, -104.5, 40.6)).toBe('High, score 2.7 / 4')
  })

  it('reads the cell in the south-east corner and gives units for physical layers', () => {
    expect(cellText(heatmap, 'wind_mph', 0, -103.5, 39.4)).toBe('Sustained wind 8 mph')
  })

  it('is empty outside the corridor cells', () => {
    expect(cellText(heatmap, 'risk', 0, -103.5, 40.6)).toBeNull()
    expect(cellText(heatmap, 'risk', 0, -120, 40)).toBeNull()
  })
})
