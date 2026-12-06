import type { RiskLevel } from '../api/types'
import { formatInt } from './format'

/*
 * Plain-language mirror of docs/SPEC.md section 7 for help text. Classification itself only
 * happens in the backend; nothing here decides a level.
 */

export interface ThresholdRow {
  level: RiskLevel
  wind: string
  rain: string
  snow: string
}

export const THRESHOLD_ROWS: readonly ThresholdRow[] = [
  { level: 'low', wind: 'Under 25', rain: 'Under 0.10', snow: 'Under 0.5' },
  { level: 'moderate', wind: '25 to under 35', rain: '0.10 to under 0.25', snow: '0.5 to under 1.0' },
  { level: 'high', wind: '35 to under 45', rain: '0.25 to under 0.50', snow: '1.0 to under 2.0' },
  { level: 'severe', wind: '45 to under 55', rain: '0.50 to 1.00', snow: '2.0 to 3.0' },
  { level: 'no_travel', wind: '55 or more', rain: 'Over 1.00', snow: 'Over 3.0' },
]

export interface LoadRule {
  aboveLb: number
  fromMph: number
  toMph: number
  result: 'Severe' | 'No Travel'
}

export const LOAD_RULES: readonly LoadRule[] = [
  { aboveLb: 40_000, fromMph: 35, toMph: 44, result: 'Severe' },
  { aboveLb: 30_000, fromMph: 45, toMph: 54, result: 'No Travel' },
]

export const loadRulesFor = (loadLb: number): LoadRule[] => LOAD_RULES.filter((rule) => loadLb > rule.aboveLb)

export const loadRuleSentence = (rule: LoadRule): string =>
  `Above ${formatInt(rule.aboveLb)} lb, wind of ${rule.fromMph.toString()} to ${rule.toMph.toString()} mph counts as ${rule.result}.`

/** The load rule that can raise a wind of this speed, if any. */
export const loadRuleForWind = (windMph: number): LoadRule | undefined =>
  LOAD_RULES.find((rule) => windMph >= rule.fromMph && windMph < rule.toMph + 1)
