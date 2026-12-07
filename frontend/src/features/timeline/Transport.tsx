import clsx from 'clsx'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { Fragment } from 'react'

import type { PlanResponse } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { frameTimeMs } from '../../lib/frames'
import { formatTimeOfDay, formatUtcOffset, formatWeekday, formatWeekdayClock } from '../../lib/time'
import { zoneAbbr } from '../../lib/tz'
import { LAST_HOUR, playback, useHour } from '../heatmap/playback'

/** `inline` is the wide dock, `stacked` a phone row, `narrow` a 320 px row that has no room for the zone name. */
export type ReadoutLayout = 'inline' | 'stacked' | 'narrow'

interface Reading {
  clock: string
  /** What shows under the clock; a part never splits, so a row wraps between parts and keeps "origin time" whole. */
  parts: string[]
  /** What a narrow row leaves out of sight but a screen reader still needs. */
  spoken: string
}

function reading(zone: string, ms: number, hour: number, layout: ReadoutLayout): Reading {
  const hourText = `+${hour.toString()} h`
  // The scrubber's own End of forecast boundary says it on screen; here only a screen reader needs it.
  const end = hour === LAST_HOUR ? ', end of forecast' : ''
  const offset = formatUtcOffset(zone, ms)
  const abbr = zoneAbbr(ms, zone)
  if (layout === 'narrow') {
    return {
      clock: `${formatWeekday(ms, zone)} ${formatTimeOfDay(ms, zone)}`,
      parts: [hourText, abbr],
      spoken: `, origin time, ${offset}${end}`,
    }
  }
  if (layout === 'inline') {
    return {
      clock: formatWeekdayClock(new Date(ms).toISOString(), zone),
      parts: [hourText, 'origin time', offset],
      spoken: end,
    }
  }
  return {
    clock: formatWeekdayClock(new Date(ms).toISOString(), zone),
    parts: [hourText],
    spoken: `, origin time, ${offset}${end}`,
  }
}

function Lines({ clock, parts, spoken, layout }: Reading & { layout: ReadoutLayout }) {
  return (
    <>
      <span
        className={clsx(
          'block font-semibold whitespace-nowrap text-ink',
          layout === 'inline' ? 'text-body' : 'text-small',
        )}
      >
        {clock}
      </span>
      <span className="block text-caption text-ink-2">
        {parts.map((part, index) => (
          <Fragment key={part}>
            <span className="whitespace-nowrap">{part}</span>
            {index < parts.length - 1 ? ', ' : null}
          </Fragment>
        ))}
        {spoken ? <span className="sr-only">{spoken}</span> : null}
      </span>
    </>
  )
}

/**
 * The frame's time. An invisible copy of the widest reading (Wednesday, 12:00, the last frame) sits in the same
 * grid cell, so the readout has one size at every hour and scrubbing never moves what is around it.
 */
export function TimeReadout({ plan, layout }: { plan: PlanResponse; layout: ReadoutLayout }) {
  const hour = useHour()
  const zone = plan.inputs.origin.timezone
  const ms = frameTimeMs(plan.heatmap_start_utc, hour)
  const widest = reading(zone, ms, LAST_HOUR, layout)
  widest.clock = layout === 'narrow' ? 'Wed 12:00 AM' : `Wed 12:00 AM ${zoneAbbr(ms, zone)}`
  return (
    <output className="grid min-w-0 leading-tight tabular-nums">
      <span className="invisible col-start-1 row-start-1" aria-hidden="true">
        <Lines {...widest} layout={layout} />
      </span>
      <span className="col-start-1 row-start-1">
        <Lines {...reading(zone, ms, hour, layout)} layout={layout} />
      </span>
    </output>
  )
}

interface Props {
  playing: boolean
  onToggle: () => void
  onStep: () => void
}

export function Transport({ playing, onToggle, onStep }: Props) {
  const stepButton = 'h-11 w-11 px-0'
  const step = (delta: number) => {
    onStep()
    playback.setHour(playback.hour + delta)
  }
  return (
    <div className="flex items-center">
      <Button
        variant="quiet"
        className={stepButton}
        aria-label="Previous hour"
        onPress={() => {
          step(-1)
        }}
      >
        <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
      </Button>
      <Button
        variant="primary"
        className="h-11 w-11 rounded-full px-0"
        aria-label={playing ? 'Pause' : 'Play'}
        aria-keyshortcuts="Space Enter"
        onPress={onToggle}
      >
        {playing ? (
          <Pause size={16} strokeWidth={1.5} aria-hidden="true" />
        ) : (
          <Play size={16} strokeWidth={1.5} aria-hidden="true" />
        )}
      </Button>
      <Button
        variant="quiet"
        className={stepButton}
        aria-label="Next hour"
        onPress={() => {
          step(1)
        }}
      >
        <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
      </Button>
    </div>
  )
}
