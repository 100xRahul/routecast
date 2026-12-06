import type { Checkpoint, RestStop, RiskCondition, RiskLevel, Route } from '../api/types'
import { at } from './array'

export interface DriverMax {
  condition: RiskCondition
  value: number
  unit: string
}

export interface Stretch {
  kind: 'stretch'
  level: RiskLevel
  levelIndex: number
  startMile: number
  endMile: number
  checkpoints: Checkpoint[]
  /** The highest forecast value, per driving condition, across the stretch. */
  driverMax: DriverMax[]
  /** The checkpoint with the highest score; its API summary names the cause for the whole stretch. */
  worst: Checkpoint
}

export interface StopItem {
  kind: 'stop'
  stop: RestStop
  index: number
}

export type ItineraryItem = Stretch | StopItem

/** A stretch needs the same level and the same driving conditions, so a cause change starts a new one. */
const stretchKey = (checkpoint: Checkpoint) =>
  `${checkpoint.risk.level}:${[...checkpoint.risk.drivers].sort().join(',')}`

function maxPerDriver(checkpoints: Checkpoint[], drivers: RiskCondition[]): DriverMax[] {
  return drivers.flatMap((condition) => {
    const values = checkpoints.flatMap((checkpoint) =>
      checkpoint.risk.factors.filter((factor) => factor.condition === condition),
    )
    const top = values.reduce<DriverMax | null>(
      (best, factor) => (best && best.value >= factor.value ? best : factor),
      null,
    )
    return top ? [{ condition, value: top.value, unit: top.unit }] : []
  })
}

function toStretch(checkpoints: Checkpoint[]): Stretch {
  const first = at(checkpoints, 0)
  const last = at(checkpoints, checkpoints.length - 1)
  const worst = checkpoints.reduce((a, b) => (b.risk.score > a.risk.score ? b : a))
  return {
    kind: 'stretch',
    level: first.risk.level,
    levelIndex: first.risk.level_index,
    startMile: first.window_start_mile,
    endMile: last.window_end_mile,
    checkpoints,
    driverMax: maxPerDriver(checkpoints, [...first.risk.drivers].sort()),
    worst,
  }
}

/**
 * Consecutive checkpoints with the same level and driving conditions become one stretch. A modelled HOS stop sits between
 * the checkpoints either side of its mile and splits a stretch that would otherwise span it.
 */
export function buildItinerary(route: Route): ItineraryItem[] {
  const items: ItineraryItem[] = []
  const stops = route.rest_stops
    .map((stop, index) => ({ stop, index }))
    .sort((a, b) => a.stop.mile - b.stop.mile)
  let run: Checkpoint[] = []
  const closeRun = () => {
    if (run.length) {
      items.push(toStretch(run))
      run = []
    }
  }
  let nextStop = 0
  for (const checkpoint of route.checkpoints) {
    for (let stop = stops[nextStop]; stop && stop.stop.mile < checkpoint.mile; stop = stops[++nextStop]) {
      closeRun()
      items.push({ kind: 'stop', ...stop })
    }
    if (run.length && stretchKey(at(run, 0)) !== stretchKey(checkpoint)) {
      closeRun()
    }
    run.push(checkpoint)
  }
  closeRun()
  for (const stop of stops.slice(nextStop)) {
    items.push({ kind: 'stop', ...stop })
  }
  return items
}

export function firstAtOrAbove(route: Route, levelIndex: number): Checkpoint | null {
  return route.checkpoints.find((checkpoint) => checkpoint.risk.level_index >= levelIndex) ?? null
}
