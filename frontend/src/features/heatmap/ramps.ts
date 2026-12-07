import type { HeatmapLayerName } from '../../api/types'
import { at } from '../../lib/array'
import { hexToRgb } from '../../lib/risk'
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

/** The value range each layer is quantised to on the GPU; a ramp spans exactly this range. */
export const LAYER_MAX: Record<HeatmapLayerName, number> = {
  risk: 4,
  wind_mph: 60,
  rain_in_hr: 1,
  snow_in_hr: 3,
}

/** Saturated weather must not become glare in a dark cab, so the dark cap is lower. */
const OPACITY_CAP: Record<Theme, number> = { light: 0.55, dark: 0.45 }

/*
 * Heatmap colours are their own tokens: the line and marker risk colours are tuned to read as thin
 * strokes, these as washes under them. Alpha follows meaning: Low is a third of the cap, Moderate
 * two thirds, High and above the full cap; the physical ramps start transparent at zero.
 */
const RISK_HEX: Record<Theme, readonly [string, string, string, string, string]> = {
  light: ['#CCFFF9', '#BB9A00', '#B46A08', '#9D0012', '#0A0015'],
  dark: ['#101818', '#876200', '#B25A07', '#DE7D93', '#F2E5FF'],
}
const RISK_SHARE = [1 / 3, 2 / 3, 1, 1, 1]

type Hues = readonly (readonly [number, string, number])[]

const PHYSICAL: Record<Exclude<HeatmapMode, 'risk'>, Record<Theme, Hues>> = {
  wind: {
    light: [
      [0, '#CBD5E1', 0],
      [25, '#94A3B8', 0.45],
      [35, '#64748B', 0.65],
      [45, '#334155', 0.82],
      [55, '#0F172A', 1],
    ],
    dark: [
      [0, '#64748B', 0],
      [25, '#8493A8', 0.45],
      [35, '#A3B1C4', 0.65],
      [45, '#BFCADA', 0.82],
      [55, '#D8E0EB', 1],
    ],
  },
  rain: {
    light: [
      [0, '#BFDBFE', 0],
      [0.1, '#93C5FD', 0.45],
      [0.4, '#3B82F6', 0.75],
      [1, '#1E3A8A', 1],
    ],
    dark: [
      [0, '#3B82F6', 0],
      [0.1, '#3B82F6', 0.45],
      [0.4, '#2F6FE0', 0.75],
      [1, '#5B8DEF', 1],
    ],
  },
  snow: {
    light: [
      [0, '#CFFAFE', 0],
      [0.5, '#67E8F9', 0.5],
      [1.5, '#0891B2', 0.8],
      [3, '#164E63', 1],
    ],
    dark: [
      [0, '#22D3EE', 0],
      [0.5, '#22B8D6', 0.5],
      [1.5, '#1B9DB8', 0.8],
      [3, '#7DD3E8', 1],
    ],
  },
}

const stop = (value: number, hex: string, share: number, theme: Theme): RampStop => ({
  value,
  rgb: hexToRgb(hex),
  alpha: share * OPACITY_CAP[theme],
})

const physicalStops = (mode: keyof typeof PHYSICAL, theme: Theme): RampStop[] =>
  PHYSICAL[mode][theme].map(([value, hex, share]) => stop(value, hex, share, theme))

export function heatmapModes(theme: Theme): readonly HeatmapModeConfig[] {
  return [
    {
      id: 'risk',
      label: 'Risk',
      apiLayer: 'risk',
      ramp: {
        stops: RISK_HEX[theme].map((hex, index) => stop(index, hex, at(RISK_SHARE, index), theme)),
        min: 0,
        max: LAYER_MAX.risk,
        unit: 'score',
      },
    },
    {
      id: 'wind',
      label: 'Wind',
      apiLayer: 'wind_mph',
      ramp: { stops: physicalStops('wind', theme), min: 0, max: LAYER_MAX.wind_mph, unit: 'mph' },
    },
    {
      id: 'rain',
      label: 'Rain',
      apiLayer: 'rain_in_hr',
      ramp: { stops: physicalStops('rain', theme), min: 0, max: LAYER_MAX.rain_in_hr, unit: 'in/hr' },
    },
    {
      id: 'snow',
      label: 'Snow',
      apiLayer: 'snow_in_hr',
      ramp: { stops: physicalStops('snow', theme), min: 0, max: LAYER_MAX.snow_in_hr, unit: 'in/hr' },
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

export const RAMP_TEXELS = 256

/** The ramp as premultiplied RGBA bytes across its range, ready to upload as a 1D lookup texture. */
export function rampTexels(ramp: Ramp): Uint8Array<ArrayBuffer> {
  const texels = new Uint8Array(RAMP_TEXELS * 4)
  for (let i = 0; i < RAMP_TEXELS; i++) {
    const [r, g, b, a] = sampleRamp(ramp, ramp.min + ((ramp.max - ramp.min) * i) / (RAMP_TEXELS - 1))
    texels.set([Math.round(r * a), Math.round(g * a), Math.round(b * a), Math.round(a * 255)], i * 4)
  }
  return texels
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
