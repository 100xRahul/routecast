import clsx from 'clsx'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'

import type { PlanResponse } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { frameTimeMs } from '../../lib/frames'
import { formatUtcOffset, formatWeekdayClock } from '../../lib/time'
import { LAST_HOUR, playback, useHour } from '../heatmap/playback'

const STEP_BUTTON = 'h-11 w-11 px-0'

/** The compact form leaves out "origin time"; the zone abbreviation already says it and the frame data repeats it. */
export function TimeReadout({ plan, compact }: { plan: PlanResponse; compact: boolean }) {
  const hour = useHour()
  const zone = plan.inputs.origin.timezone
  const ms = frameTimeMs(plan.heatmap_start_utc, hour)
  const parts = [`+${hour.toString()} h`]
  if (hour === LAST_HOUR) {
    parts.push('end of forecast')
  } else if (!compact) {
    parts.push('origin time')
  }
  parts.push(formatUtcOffset(zone, ms))
  return (
    <output className="block min-w-0 leading-tight tabular-nums">
      <span
        className={clsx(
          'block font-semibold whitespace-nowrap text-ink',
          compact ? 'text-small' : 'text-body',
        )}
      >
        {formatWeekdayClock(new Date(ms).toISOString(), zone)}
      </span>
      <span className="block text-caption text-ink-2">{parts.join(', ')}</span>
    </output>
  )
}

interface Props {
  playing: boolean
  onToggle: () => void
  onStep: () => void
}

export function Transport({ playing, onToggle, onStep }: Props) {
  const step = (delta: number) => {
    onStep()
    playback.setHour(playback.hour + delta)
  }
  return (
    <div className="flex items-center">
      <Button
        variant="quiet"
        className={STEP_BUTTON}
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
        className={STEP_BUTTON}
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
