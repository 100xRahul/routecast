import { describe, expect, it } from 'vitest'

import type { RiskCondition, RiskLevel, RuleBand } from '../api/types'
import { bandText, openEdgeLabel } from './rules'

const band = (
  level: RiskLevel,
  from: number,
  to: number | null,
  toInclusive = false,
  loadRule = false,
): RuleBand => ({ level, from, to, to_inclusive: toInclusive, load_rule: loadRule })

const RAIN: RuleBand[] = [
  band('low', 0, 0.1),
  band('moderate', 0.1, 0.25),
  band('high', 0.25, 0.5),
  band('severe', 0.5, 1, true),
  band('no_travel', 1, null),
]

const SNOW: RuleBand[] = [
  band('low', 0, 0.5),
  band('moderate', 0.5, 1),
  band('high', 1, 2),
  band('severe', 2, 3, true),
  band('no_travel', 3, null),
]

const windBands = (cargoLb: number): RuleBand[] =>
  cargoLb > 30_000
    ? [
        band('low', 0, 25),
        band('moderate', 25, 35),
        band('severe', 35, 45, false, true),
        band('no_travel', 45, null, false, true),
      ]
    : [
        band('low', 0, 25),
        band('moderate', 25, 35),
        band('high', 35, 45),
        band('severe', 45, 55),
        band('no_travel', 55, null),
      ]

const bandsFor = (condition: RiskCondition, cargoLb: number): RuleBand[] => {
  if (condition === 'wind') {
    return windBands(cargoLb)
  }
  return condition === 'rain' ? RAIN : SNOW
}

const levelBand = (bands: RuleBand[], level: RiskLevel): RuleBand =>
  bands.find((band) => band.level === level)!

describe.each([20_000, 42_000])('threshold wording at %i lb cargo', (cargoLb) => {
  it.each([
    ['rain', '0.50 to 1.00', 'over 1.00', '>1.00'],
    ['snow', '2.0 to 3.0', 'over 3.0', '>3.0'],
  ] as const)(
    'keeps the inclusive %s Severe ceiling out of No Travel',
    (condition, severe, tableOpen, legendOpen) => {
      const bands = bandsFor(condition, cargoLb)
      expect(bandText(levelBand(bands, 'severe'), condition, bands)).toBe(severe)
      expect(bandText(levelBand(bands, 'no_travel'), condition, bands)).toBe(tableOpen)
      expect(openEdgeLabel(bands, condition)).toBe(legendOpen)
    },
  )

  it('leaves wind edges in No Travel at either cargo weight', () => {
    const bands = bandsFor('wind', cargoLb)
    const edge = cargoLb > 30_000 ? '45' : '55'
    expect(bandText(levelBand(bands, 'no_travel'), 'wind', bands)).toBe(`${edge} or more`)
    expect(openEdgeLabel(bands, 'wind')).toBe(`${edge}+`)
  })
})
