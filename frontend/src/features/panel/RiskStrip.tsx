import { type KeyboardEvent, type PointerEvent, useState } from 'react'

import type { Route } from '../../api/types'
import { formatNumber } from '../../lib/format'
import { LEVEL_LABEL, riskVar } from '../../lib/risk'
import { firstAtOrAbove } from '../../lib/stretches'
import { formatWeekdayClock } from '../../lib/time'

const BASE_PX = 4
const STEP_PX = 2
const QUARTERS = [0.25, 0.5, 0.75]

interface Props {
  route: Route
  /** The checkpoint highlighted from elsewhere (map or itinerary); only set for the selected route. */
  externalIndex: number | null
  onPoint: (index: number | null) => void
  onChoose: (index: number) => void
}

function nearestIndex(route: Route, fraction: number): number {
  const mile = fraction * route.distance_miles
  let best = 0
  route.checkpoints.forEach((cp, position) => {
    const bestCp = route.checkpoints[best]
    if (bestCp && Math.abs(cp.mile - mile) < Math.abs(bestCp.mile - mile)) {
      best = position
    }
  })
  return best
}

const pct = (miles: number, total: number) => `${((miles / total) * 100).toFixed(3)}%`

/**
 * The route as a bar from origin to destination: colour and height both rise with the level.
 * Arrow keys and the pointer pick a checkpoint, and the map and itinerary follow.
 */
export function RiskStrip({ route, externalIndex, onPoint, onChoose }: Props) {
  const [local, setLocal] = useState<number | null>(null)
  const total = route.distance_miles
  const last = route.checkpoints.length - 1
  const shown = externalIndex ?? local
  const active = shown === null ? undefined : route.checkpoints[shown]
  const firstHigh = firstAtOrAbove(route, 2)

  const move = (index: number | null) => {
    setLocal(index)
    onPoint(index)
  }
  const onKey = (event: KeyboardEvent) => {
    const steps: Record<string, number | undefined> = { ArrowRight: 1, ArrowLeft: -1 }
    const step = steps[event.key]
    if (step !== undefined) {
      event.preventDefault()
      event.stopPropagation()
      move(Math.min(last, Math.max(0, (shown ?? (step > 0 ? -1 : last + 1)) + step)))
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      event.stopPropagation()
      move(event.key === 'Home' ? 0 : last)
    } else if ((event.key === 'Enter' || event.key === ' ') && shown !== null) {
      event.preventDefault()
      event.stopPropagation()
      onChoose(shown)
    }
  }
  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return nearestIndex(route, Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)))
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`Risk along Route ${route.id}. Arrow keys move between checkpoints.`}
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={shown ?? 0}
      aria-valuetext={
        active
          ? `Mile ${formatNumber(active.mile, 1)}, ${LEVEL_LABEL[active.risk.level]}, ${formatWeekdayClock(active.eta_utc, active.timezone)}`
          : 'No checkpoint selected'
      }
      className="relative -my-1 h-6 cursor-crosshair touch-none outline-offset-0 focus-visible:outline-2 focus-visible:outline-focus"
      onKeyDown={onKey}
      onBlur={() => {
        move(null)
      }}
      onPointerMove={(event) => {
        move(fromPointer(event))
      }}
      onPointerLeave={() => {
        move(null)
      }}
      onClick={(event) => {
        onChoose(fromPointer(event as unknown as PointerEvent<HTMLDivElement>))
      }}
    >
      <div className="absolute inset-x-0 inset-y-1.5 rounded-[2px] bg-hover">
        {route.checkpoints.map((cp) => (
          <span
            key={cp.index}
            aria-hidden="true"
            className="absolute bottom-0"
            style={{
              left: pct(cp.window_start_mile, total),
              width: pct(cp.window_end_mile - cp.window_start_mile, total),
              height: BASE_PX + STEP_PX * cp.risk.level_index,
              backgroundColor: riskVar(cp.risk.level),
            }}
          />
        ))}
        {QUARTERS.map((quarter) => (
          <span
            key={quarter}
            aria-hidden="true"
            className="absolute inset-y-0 w-px bg-ink-3 opacity-60"
            style={{ left: `${(quarter * 100).toString()}%` }}
          />
        ))}
        {firstHigh ? (
          <span
            aria-hidden="true"
            className="absolute -inset-y-0.5 w-0.5 bg-ink"
            style={{ left: pct(firstHigh.mile, total) }}
          />
        ) : null}
        {active ? (
          <span
            aria-hidden="true"
            className="absolute -inset-y-1 w-0.5 rounded-full bg-focus"
            style={{ left: pct(active.mile, total) }}
          />
        ) : null}
      </div>
    </div>
  )
}
