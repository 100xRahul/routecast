import type { Checkpoint, RestStop, RiskLevel, Route } from '../api/types'
import { at } from './array'

export interface Stretch {
  kind: 'stretch'
  level: RiskLevel
  levelIndex: number
  startMile: number
  endMile: number
  checkpoints: Checkpoint[]
  /** The checkpoint with the highest score; its API summary names the cause for the whole stretch. */
  worst: Checkpoint
}

export interface StopItem {
  kind: 'stop'
  stop: RestStop
  index: number
}

export type ItineraryItem = Stretch | StopItem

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
    worst,
  }
}

/**
 * Consecutive checkpoints of equal level become one stretch. A modelled HOS stop sits between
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
    if (run.length && at(run, 0).risk.level !== checkpoint.risk.level) {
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
