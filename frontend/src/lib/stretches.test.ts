import { describe, expect, it } from 'vitest'

import type { Checkpoint, RestStop, RiskCondition, RiskLevel, Route } from '../api/types'
import { buildItinerary, firstAtOrAbove } from './stretches'

const LEVELS: RiskLevel[] = ['low', 'moderate', 'high', 'severe', 'no_travel']

function checkpoint(
  index: number,
  level: RiskLevel,
  score = LEVELS.indexOf(level),
  drivers: RiskCondition[] = [],
  wind = 0,
): Checkpoint {
  return {
    index,
    mile: index * 25,
    window_start_mile: index * 25 - 12.5,
    window_end_mile: index * 25 + 12.5,
    risk: {
      level,
      level_index: LEVELS.indexOf(level),
      score,
      drivers,
      factors: [{ condition: 'wind', value: wind, unit: 'mph' }],
      summary: `${level} ${index.toString()}`,
    },
  } as Checkpoint
}

function route(levels: RiskLevel[], stops: number[] = []): Route {
  return {
    checkpoints: levels.map((level, index) => checkpoint(index, level)),
    rest_stops: stops.map((mile) => ({ mile, type: 'break' }) as RestStop),
  } as Route
}

describe('buildItinerary', () => {
  it('merges consecutive equal levels and keeps level changes as separate stretches', () => {
    const items = buildItinerary(route(['low', 'low', 'high', 'high', 'high', 'low']))
    expect(
      items.map((item) => (item.kind === 'stretch' ? [item.level, item.checkpoints.length] : 'stop')),
    ).toEqual([
      ['low', 2],
      ['high', 3],
      ['low', 1],
    ])
  })

  it('spans the windows of the merged checkpoints', () => {
    const [first, second] = buildItinerary(route(['low', 'low', 'high']))
    expect(first).toMatchObject({ startMile: -12.5, endMile: 37.5 })
    expect(second).toMatchObject({ startMile: 37.5, endMile: 62.5 })
  })

  it('places a stop between the checkpoints around its mile and splits an equal-level run', () => {
    const items = buildItinerary(route(['low', 'low', 'low', 'low'], [40]))
    expect(items.map((item) => item.kind)).toEqual(['stretch', 'stop', 'stretch'])
    expect(items[0]?.kind === 'stretch' && items[0].checkpoints).toHaveLength(2)
  })

  it('reports the highest-scoring checkpoint as the stretch cause', () => {
    const r = route(['high', 'high'])
    r.checkpoints[1] = checkpoint(1, 'high', 2.8)
    const [stretch] = buildItinerary(r)
    expect(stretch?.kind === 'stretch' && stretch.worst.index).toBe(1)
  })
})

describe('drivers', () => {
  it('starts a new stretch when the cause changes at the same level', () => {
    const r = route(['high', 'high', 'high'])
    r.checkpoints = [
      checkpoint(0, 'high', 2, ['wind'], 36),
      checkpoint(1, 'high', 2, ['wind'], 40),
      checkpoint(2, 'high', 2, ['snow']),
    ]
    const items = buildItinerary(r)
    expect(items).toHaveLength(2)
    expect(items[0]?.kind === 'stretch' && items[0].driverMax).toEqual([
      { condition: 'wind', value: 40, unit: 'mph' },
    ])
  })
})

describe('firstAtOrAbove', () => {
  it('finds the first checkpoint at or above a level index', () => {
    const r = route(['low', 'high', 'severe', 'no_travel'])
    expect(firstAtOrAbove(r, 3)?.index).toBe(2)
    expect(firstAtOrAbove(r, 2)?.index).toBe(1)
    expect(firstAtOrAbove(route(['low', 'moderate']), 3)).toBeNull()
  })
})
