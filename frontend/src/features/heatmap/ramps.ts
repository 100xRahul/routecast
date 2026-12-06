import type { HeatmapLayerName } from '../../api/types'
import { at } from '../../lib/array'
import { hexToRgb, RISK_LEVELS, riskColor } from '../../lib/risk'
import type { Theme } from '../../lib/theme'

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

/** Ramp alphas are shares of the layer cap, so saturated weather never exceeds it in a dark cab. */
export const HEATMAP_OPACITY: Record<Theme, number> = { light: 0.55, dark: 0.45 }

const RISK_ALPHA = [0.2, 0.45, 0.68, 0.85, 1]

const stop = (value: number, hex: string, alpha: number): RampStop => ({ value, rgb: hexToRgb(hex), alpha })

const riskStops = (theme: Theme) =>
  RISK_LEVELS.map((level, index) => stop(index, riskColor(level, theme), at(RISK_ALPHA, index)))

const windStops = (theme: Theme): RampStop[] =>
  theme === 'light'
    ? [
        stop(0, '#CBD5E1', 0),
        stop(25, '#94A3B8', 0.45),
        stop(35, '#64748B', 0.65),
        stop(45, '#334155', 0.82),
        stop(55, '#0F172A', 1),
      ]
    : [
        stop(0, '#475569', 0),
        stop(25, '#94A3B8', 0.45),
        stop(35, '#CBD5E1', 0.65),
        stop(45, '#E2E8F0', 0.82),
        stop(55, '#FFFFFF', 1),
      ]

export function heatmapModes(theme: Theme): readonly HeatmapModeConfig[] {
  return [
    {
      id: 'risk',
      label: 'Risk',
      apiLayer: 'risk',
      ramp: { stops: riskStops(theme), min: 0, max: 4, unit: 'score' },
    },
    {
      id: 'wind',
      label: 'Wind',
      apiLayer: 'wind_mph',
      ramp: { stops: windStops(theme), min: 0, max: 60, unit: 'mph' },
    },
    {
      id: 'rain',
      label: 'Rain',
      apiLayer: 'rain_in_hr',
      ramp: {
        stops: [
          stop(0, '#BFDBFE', 0),
          stop(0.1, '#93C5FD', 0.45),
          stop(0.4, '#3B82F6', 0.75),
          stop(1, '#1E3A8A', 1),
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
          stop(0, '#CFFAFE', 0),
          stop(0.5, '#67E8F9', 0.5),
          stop(1.5, '#0891B2', 0.8),
          stop(3, '#164E63', 1),
        ],
        min: 0,
        max: 3,
        unit: 'in/hr',
      },
    },
  ]
}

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
