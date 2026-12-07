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

  it('splits the stretch that holds a stop into two rows at its mile', () => {
    const items = buildItinerary(route(['low', 'low', 'low', 'low'], [40]))
    expect(items.map((item) => item.kind)).toEqual(['stretch', 'stop', 'stretch'])
    const [before, , after] = items
    expect(before).toMatchObject({ kind: 'stretch', level: 'low', startMile: -12.5, endMile: 40 })
    expect(after).toMatchObject({ kind: 'stretch', level: 'low', startMile: 40, endMile: 87.5 })
  })

  it('lists the checkpoint that straddles the stop once, though both rows draw on it', () => {
    const [before, , after] = buildItinerary(route(['low', 'low', 'low', 'low'], [40]))
    const indexes = (checkpoints?: { index: number }[]) => checkpoints?.map((checkpoint) => checkpoint.index)
    expect(before?.kind === 'stretch' && indexes(before.checkpoints)).toEqual([0, 1, 2])
    expect(before?.kind === 'stretch' && indexes(before.listed)).toEqual([0, 1])
    expect(after?.kind === 'stretch' && indexes(after.checkpoints)).toEqual([2, 3])
    expect(after?.kind === 'stretch' && indexes(after.listed)).toEqual([2, 3])
  })

  it('keeps a stop that falls in the last window of a stretch ahead of the next stretch', () => {
    const items = buildItinerary(route(['low', 'low', 'high'], [34]))
    expect(items.map((item) => item.kind)).toEqual(['stretch', 'stop', 'stretch', 'stretch'])
    expect(items[2]).toMatchObject({ level: 'low', startMile: 34, endMile: 37.5 })
    expect(items[2]?.kind === 'stretch' && items[2].listed).toEqual([])
    expect(items[3]).toMatchObject({ level: 'high', startMile: 37.5 })
  })

  it('does not split when the stop sits exactly where two stretches meet', () => {
    const items = buildItinerary(route(['low', 'low', 'high', 'high'], [37.5]))
    expect(items.map((item) => item.kind)).toEqual(['stretch', 'stop', 'stretch'])
  })

  it('splits one stretch at every stop it holds and puts a stop past the route last', () => {
    const items = buildItinerary(route(['low', 'low', 'low', 'low'], [20, 60, 500]))
    expect(items.map((item) => item.kind)).toEqual(['stretch', 'stop', 'stretch', 'stop', 'stretch', 'stop'])
    expect(
      items.flatMap((item) => (item.kind === 'stretch' ? [[item.startMile, item.endMile]] : [])),
    ).toEqual([
      [-12.5, 20],
      [20, 60],
      [60, 87.5],
    ])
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
