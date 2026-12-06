import type { RiskLevel } from '../api/types'
import type { Theme } from './theme'

export const RISK_LEVELS: readonly RiskLevel[] = ['low', 'moderate', 'high', 'severe', 'no_travel']

export const LEVEL_LABEL: Record<RiskLevel, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  severe: 'Severe',
  no_travel: 'No Travel',
}

/** SPEC 7.4 guarantees level index = floor(score), capped at No Travel. */
export function levelForScore(score: number): RiskLevel {
  return RISK_LEVELS[Math.min(Math.floor(score), RISK_LEVELS.length - 1)] ?? 'low'
}

export type LevelShape = 'circle' | 'triangle' | 'diamond' | 'octagon'

/** High, Severe and No Travel read without colour: each has its own outline. */
export const LEVEL_SHAPE: Record<RiskLevel, LevelShape> = {
  low: 'circle',
  moderate: 'circle',
  high: 'triangle',
  severe: 'diamond',
  no_travel: 'octagon',
}

/*
 * The only place risk colours are defined. Chosen with a Machado 2009 simulation of protanopia,
 * deuteranopia and tritanopia plus greyscale: Moderate to No Travel get strictly lower
 * lightness, adjacent levels keep CIEDE2000 >= 10 under every simulation (minimum 10.9 in
 * light, 12.7 in dark), and every swatch has >= 3:1 against that theme's surface and canvas.
 * One palette cannot do this against both a light and a dark surface, so each theme has its own.
 */
export const RISK_PALETTE: Record<Theme, Record<RiskLevel, string>> = {
  light: {
    low: '#1A6C64',
    moderate: '#B78411',
    high: '#A4580A',
    severe: '#A0022E',
    no_travel: '#42056A',
  },
  dark: {
    low: '#15BCAE',
    moderate: '#FEE494',
    high: '#FD962D',
    severe: '#FC2A54',
    no_travel: '#6D52B9',
  },
}

export const riskColor = (level: RiskLevel, theme: Theme): string => RISK_PALETTE[theme][level]

/** CSS custom property set on the root element by the theme store. */
export const riskVarName = (level: RiskLevel): string => `--risk-${level.replace('_', '-')}`
export const riskVar = (level: RiskLevel): string => `var(${riskVarName(level)})`

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
