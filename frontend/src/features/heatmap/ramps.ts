import type { HeatmapLayerName } from '../../api/types'
import { at } from '../../lib/array'
import { hexToRgb, LEVEL_COLOR, RISK_LEVELS } from '../../lib/risk'

interface RampStop {
  value: number
  rgb: readonly [number, number, number]
  alpha: number
}

export interface Ramp {
  stops: readonly RampStop[]
  min: number
  max: number
  unit: string
}

export type HeatmapMode = 'risk' | 'wind' | 'rain' | 'snow'

export interface HeatmapModeConfig {
  id: HeatmapMode
  label: string
  apiLayer: HeatmapLayerName
  ramp: Ramp
}

const MAX_RISK_ALPHA = 0.75

const stop = (value: number, hex: string, alpha: number): RampStop => ({ value, rgb: hexToRgb(hex), alpha })

const riskStops = RISK_LEVELS.map((level, index) =>
  stop(index, LEVEL_COLOR[level], (MAX_RISK_ALPHA * index) / (RISK_LEVELS.length - 1)),
)

export const HEATMAP_MODES: readonly HeatmapModeConfig[] = [
  { id: 'risk', label: 'Risk', apiLayer: 'risk', ramp: { stops: riskStops, min: 0, max: 4, unit: 'score' } },
  {
    id: 'wind',
    label: 'Wind',
    apiLayer: 'wind_mph',
    ramp: {
      stops: [
        stop(10, '#99F6E4', 0),
        stop(20, '#2DD4BF', 0.35),
        stop(35, '#0D9488', 0.55),
        stop(50, '#115E59', 0.7),
        stop(60, '#042F2E', 0.8),
      ],
      min: 0,
      max: 60,
      unit: 'mph',
    },
  },
  {
    id: 'rain',
    label: 'Rain',
    apiLayer: 'rain_in_hr',
    ramp: {
      stops: [
        stop(0, '#BFDBFE', 0),
        stop(0.1, '#93C5FD', 0.35),
        stop(0.4, '#3B82F6', 0.6),
        stop(1, '#1E3A8A', 0.8),
      ],
      min: 0,
      max: 1,
      unit: 'in/hr',
    },
  },
  {
    id: 'snow',
    label: 'Snow',
    apiLayer: 'snow_in_hr',
    ramp: {
      stops: [
        stop(0, '#E9D5FF', 0),
        stop(0.5, '#C084FC', 0.4),
        stop(1.5, '#9333EA', 0.65),
        stop(3, '#4C1D95', 0.8),
      ],
      min: 0,
      max: 3,
      unit: 'in/hr',
    },
  },
]

export function sampleRamp(ramp: Ramp, value: number): [number, number, number, number] {
  const { stops } = ramp
  const first = at(stops, 0)
  const last = at(stops, stops.length - 1)
  if (value <= first.value) {
    return [...first.rgb, first.alpha]
  }
  if (value >= last.value) {
    return [...last.rgb, last.alpha]
  }
  let i = 1
  while (at(stops, i).value < value) {
    i++
  }
  const a = at(stops, i - 1)
  const b = at(stops, i)
  const f = (value - a.value) / (b.value - a.value)
  const mix = (x: number, y: number) => x + (y - x) * f
  return [mix(a.rgb[0], b.rgb[0]), mix(a.rgb[1], b.rgb[1]), mix(a.rgb[2], b.rgb[2]), mix(a.alpha, b.alpha)]
}

export function rampGradientCss(ramp: Ramp): string {
  const peakAlpha = Math.max(...ramp.stops.map((s) => s.alpha))
  const span = ramp.max - ramp.min
  const parts = ramp.stops.map((s) => {
    const pct = (((s.value - ramp.min) / span) * 100).toFixed(1)
    return `rgba(${s.rgb.join(',')},${(s.alpha / peakAlpha).toFixed(2)}) ${pct}%`
  })
  return `linear-gradient(to right, ${parts.join(', ')})`
}
