import type { RiskLevel } from '../api/types'

/** Shared risk palette (AGENTS.md). Index = `level_index`. */
export const RISK_LEVELS: readonly RiskLevel[] = ['low', 'moderate', 'high', 'severe', 'no_travel']

export const LEVEL_COLOR: Record<RiskLevel, string> = {
  low: '#2E9E5B',
  moderate: '#E8B10E',
  high: '#F07C1D',
  severe: '#D62F2F',
  no_travel: '#5B1A7A',
}

export const LEVEL_LABEL: Record<RiskLevel, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  severe: 'Severe',
  no_travel: 'No Travel',
}

/** Text colour that keeps >= 4.5:1 contrast on the level colour. */
export const LEVEL_TEXT_ON_COLOR: Record<RiskLevel, string> = {
  low: '#FFFFFF',
  moderate: '#1F2937',
  high: '#1F2937',
  severe: '#FFFFFF',
  no_travel: '#FFFFFF',
}

/** Route identity colours: blues/greys only, never the risk palette. */
export const ROUTE_SELECTED_OUTLINE = '#0B1F4D'
export const ROUTE_OTHER_COLOR = '#7A8CA8'
export const ROUTE_OTHER_HOVER_COLOR = '#2F5FD0'
export const ROUTE_CASING_COLOR = '#FFFFFF'

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
