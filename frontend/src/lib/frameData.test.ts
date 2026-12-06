import { describe, expect, it } from 'vitest'

import type { HeatmapLayer, HeatmapResponse } from '../api/types'
import { frameData } from './frameData'

const layer = (scale: number, values: number[][]): HeatmapLayer => ({ scale, unit: '', values })

const heatmap = {
  layers: {
    risk: layer(10, [[5, 31], [12]]),
    wind_mph: layer(1, [[14, 22], [8]]),
    rain_in_hr: layer(100, [[0, 25], [0]]),
    snow_in_hr: layer(10, [[0, 0], [15]]),
  },
} as unknown as HeatmapResponse

describe('frameData', () => {
  it('takes the corridor maximum of each layer and unscales it', () => {
    expect(frameData(heatmap, 0)).toEqual({
      riskLevel: 'severe',
      riskScore: 3.1,
      windMph: 22,
      rainInHr: 0.25,
      snowInHr: 0,
    })
  })

  it('reads the level from the floored score', () => {
    expect(frameData(heatmap, 1)).toMatchObject({ riskLevel: 'moderate', snowInHr: 1.5 })
  })

  it('has nothing for a frame the response lacks', () => {
    expect(frameData(heatmap, 7)).toBeNull()
  })
})
