import type { RiskCondition } from '../api/types'
import { formatNumber } from './format'

/** Decimals the API serialises each driving condition with; values are shown exactly as returned. */
const FACTOR_DIGITS: Record<RiskCondition, number> = { wind: 1, rain: 2, snow: 2 }

/** Sustained wind leads, since it classifies the checkpoint, and the gust that only contextualises it follows. */
export const FACTOR_ORDER: readonly RiskCondition[] = ['wind', 'rain', 'snow']

export const FACTOR_NAME: Record<RiskCondition, string> = {
  wind: 'Sustained wind',
  rain: 'Rain',
  snow: 'Snowfall',
}

export const factorValue = (condition: RiskCondition, value: number, unit: string): string =>
  `${formatNumber(value, FACTOR_DIGITS[condition])} ${unit}`
