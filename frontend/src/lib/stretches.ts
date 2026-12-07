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
  /** Every checkpoint whose window overlaps the stretch: its ETAs, driver maxima and cause come from these. */
  checkpoints: Checkpoint[]
  /**
   * The checkpoints listed under the row. A checkpoint whose window holds a stop's mile informs both rows the stop
   * splits, but is listed under only one, so it has one keyboard row.
   */
  listed: Checkpoint[]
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

function toStretch(checkpoints: Checkpoint[], listed = checkpoints): Stretch {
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
    listed,
    driverMax: maxPerDriver(checkpoints, [...first.risk.drivers].sort()),
    worst,
  }
}

function groupStretches(checkpoints: Checkpoint[]): Stretch[] {
  const stretches: Stretch[] = []
  let run: Checkpoint[] = []
  for (const checkpoint of checkpoints) {
    const first = run[0]
    if (first && stretchKey(first) !== stretchKey(checkpoint)) {
      stretches.push(toStretch(run))
      run = []
    }
    run.push(checkpoint)
  }
  if (run.length) {
    stretches.push(toStretch(run))
  }
  return stretches
}

/** The two rows a stop at `mile` leaves of a stretch: the same level and cause on both sides of it. */
function splitAt(stretch: Stretch, mile: number): [Stretch, Stretch] {
  const head = toStretch(
    stretch.checkpoints.filter((checkpoint) => checkpoint.window_start_mile < mile),
    stretch.listed.filter((checkpoint) => checkpoint.mile <= mile),
  )
  const tail = toStretch(
    stretch.checkpoints.filter((checkpoint) => checkpoint.window_end_mile > mile),
    stretch.listed.filter((checkpoint) => checkpoint.mile > mile),
  )
  return [
    { ...head, startMile: stretch.startMile, endMile: mile },
    { ...tail, startMile: mile, endMile: stretch.endMile },
  ]
}

/**
 * Consecutive checkpoints with the same level and driving conditions become one stretch. A modelled HOS stop sits at
 * its own mile, so a stretch whose range holds that mile is split there and the list stays in road order.
 */
export function buildItinerary(route: Route): ItineraryItem[] {
  const items: ItineraryItem[] = []
  const stops = route.rest_stops
    .map((stop, index) => ({ stop, index }))
    .sort((a, b) => a.stop.mile - b.stop.mile)
  let next = 0
  for (const stretch of groupStretches(route.checkpoints)) {
    let rest = stretch
    for (let stop = stops[next]; stop && stop.stop.mile < rest.endMile; stop = stops[++next]) {
      if (stop.stop.mile > rest.startMile) {
        const [head, tail] = splitAt(rest, stop.stop.mile)
        items.push(head)
        rest = tail
      }
      items.push({ kind: 'stop', ...stop })
    }
    items.push(rest)
  }
  for (const stop of stops.slice(next)) {
    items.push({ kind: 'stop', ...stop })
  }
  return items
}

export function firstAtOrAbove(route: Route, levelIndex: number): Checkpoint | null {
  return route.checkpoints.find((checkpoint) => checkpoint.risk.level_index >= levelIndex) ?? null
}
