import type { LoadRule, RiskCondition, RuleBand, RulesResponse } from '../api/types'
import { formatInt, formatNumber } from './format'
import { LEVEL_LABEL } from './risk'

/*
 * Wording for thresholds the API returns from GET /api/rules. Nothing here decides a level;
 * the backend classifies and these helpers only describe its bands.
 */

const DECIMALS: Record<RiskCondition, number> = { wind: 0, rain: 2, snow: 1 }

/** A threshold with its condition's own decimals, so 0.5 in/hr snow never reads as 1. */
export const formatEdge = (value: number, condition: RiskCondition) =>
  formatNumber(value, DECIMALS[condition])

export function bandText(band: RuleBand, condition: RiskCondition): string {
  if (band.to === null) {
    return `${formatEdge(band.from, condition)} or more`
  }
  if (band.from === 0) {
    return band.to_inclusive
      ? `Up to ${formatEdge(band.to, condition)}`
      : `Under ${formatEdge(band.to, condition)}`
  }
  return `${formatEdge(band.from, condition)} ${band.to_inclusive ? 'to' : 'to under'} ${formatEdge(band.to, condition)}`
}

export const appliedLoadRules = (rules: RulesResponse): LoadRule[] =>
  rules.load_rules.filter((rule) => rule.applies)

const windRange = (rule: LoadRule) =>
  `sustained wind from ${formatNumber(rule.wind_from_mph, 0)} to under ${formatNumber(rule.wind_to_mph, 0)} mph is ${LEVEL_LABEL[rule.level]}`

export const loadRuleSentence = (rule: LoadRule): string =>
  `Because cargo is above ${formatInt(rule.cargo_above_lb)} lb, ${windRange(rule)}.`

export const firedRuleSentence = (rule: LoadRule, cargoLb: number): string =>
  `Load rule applied: cargo ${formatInt(cargoLb)} lb is above ${formatInt(rule.cargo_above_lb)} lb, so ${windRange(rule)}.`

/** The applicable load rule whose wind range holds this speed. */
export const loadRuleForWind = (rules: RulesResponse, windMph: number): LoadRule | undefined =>
  appliedLoadRules(rules).find((rule) => windMph >= rule.wind_from_mph && windMph < rule.wind_to_mph)

/** Where one band hands over to the next, for legend ticks; the first band always starts at zero. */
export const bandEdges = (bands: readonly RuleBand[]): number[] => bands.slice(1).map((band) => band.from)
