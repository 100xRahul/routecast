import { Flag } from 'lucide-react'
import { type KeyboardEvent, useMemo } from 'react'

import type { PlanResponse, Route } from '../../api/types'
import { Shape } from '../../components/ui/Shape'
import { frameTimeMs } from '../../lib/frames'
import { formatUtcOffset, formatWeekdayClock } from '../../lib/time'
import { LAST_HOUR, playback, useHour } from '../heatmap/playback'
import { axisLabels, SPAN_HOURS, trackMarks } from './axis'

const HOURS = Array.from({ length: SPAN_HOURS + 1 }, (_, hour) => hour)
const MAJOR_EVERY_HOURS = 6
const SHAPE_PX = { low: 8, moderate: 8, high: 12, severe: 14, no_travel: 14 } as const
const BIG_STEP = 6
const SHIFT_STEPS: Record<string, number> = {
  ArrowRight: BIG_STEP,
  ArrowUp: BIG_STEP,
  ArrowLeft: -BIG_STEP,
  ArrowDown: -BIG_STEP,
}

const at = (hour: number) => `${((hour / SPAN_HOURS) * 100).toString()}%`

/**
 * Everything drawn on the track comes from the selected route's own times. Checkpoints are
 * joined only by a neutral hairline because the API has no weather between them to draw.
 */
function Marks({ plan, route }: { plan: PlanResponse; route: Route }) {
  const zone = plan.inputs.origin.timezone
  const labels = useMemo(() => axisLabels(plan.heatmap_start_utc, zone), [plan.heatmap_start_utc, zone])
  const marks = useMemo(() => trackMarks(route, plan.heatmap_start_utc), [route, plan.heatmap_start_utc])
  const first = marks.checkpoints[0]
  const last = marks.checkpoints[marks.checkpoints.length - 1]
  return (
    <div className="pointer-events-none absolute inset-x-2 inset-y-0" aria-hidden="true">
      {HOURS.map((hour) => (
        <span
          key={hour}
          className={`absolute top-[26px] w-px -translate-x-1/2 bg-control ${hour % MAJOR_EVERY_HOURS === 0 ? 'h-[7px]' : 'h-1'}`}
          style={{ left: at(hour) }}
        />
      ))}
      {marks.rests.map((rest) => (
        <span
          key={rest.from}
          className="absolute top-[17px] h-[10px] rounded-[2px] bg-ink-3/30"
          style={{
            left: at(rest.from),
            width: `${(((rest.to - rest.from) / SPAN_HOURS) * 100).toString()}%`,
          }}
        />
      ))}
      {first && last ? (
        <span
          className="absolute top-[7px] h-px bg-control"
          style={{
            left: at(first.hour),
            width: `${(((last.hour - first.hour) / SPAN_HOURS) * 100).toString()}%`,
          }}
        />
      ) : null}
      {marks.checkpoints.map((cp) => (
        <span
          key={cp.index}
          className="absolute top-[7px] -translate-x-1/2 -translate-y-1/2"
          style={{ left: at(cp.hour) }}
        >
          <Shape level={cp.level} size={SHAPE_PX[cp.level]} />
        </span>
      ))}
      {marks.departure === null ? null : (
        <span
          className="absolute top-[13px] h-[18px] w-0.5 -translate-x-1/2 bg-ink"
          style={{ left: at(marks.departure) }}
        />
      )}
      {marks.arrival === null ? null : (
        <span className="absolute top-[9px] -translate-x-1/2 text-ink" style={{ left: at(marks.arrival) }}>
          <Flag size={14} strokeWidth={1.5} />
        </span>
      )}
      <span className="absolute top-[11px] right-0 h-5 border-r-2 border-dashed border-ink-3" />
      {labels.map((label) => (
        <span
          key={`${label.hour.toString()}-${label.text}`}
          className="absolute top-[32px] -translate-x-1/2 text-caption leading-3 whitespace-nowrap text-ink-2 tabular-nums"
          style={{ left: at(label.hour) }}
        >
          {label.text}
        </span>
      ))}
    </div>
  )
}

function HourSlider({ plan, onScrub }: { plan: PlanResponse; onScrub: () => void }) {
  const hour = useHour()
  const zone = plan.inputs.origin.timezone
  const ms = frameTimeMs(plan.heatmap_start_utc, hour)
  const text = `${formatWeekdayClock(new Date(ms).toISOString(), zone)}, plus ${hour.toString()} hours, ${formatUtcOffset(zone, ms)}`
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const step = SHIFT_STEPS[event.key]
    if (event.shiftKey && step !== undefined) {
      event.preventDefault()
      playback.setHour(playback.hour + step)
    }
  }
  return (
    <input
      type="range"
      className="rc-range absolute inset-0 w-full"
      min={0}
      max={LAST_HOUR}
      step={1}
      value={hour}
      aria-label="Forecast time"
      aria-valuetext={text}
      aria-keyshortcuts="ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight"
      onPointerDown={onScrub}
      onKeyDown={onKeyDown}
      onChange={(event) => {
        playback.setHour(Number(event.target.value))
      }}
    />
  )
}

export function Scrubber({
  plan,
  route,
  onScrub,
}: {
  plan: PlanResponse
  route: Route
  onScrub: () => void
}) {
  return (
    <div className="relative h-11 px-2">
      <Marks plan={plan} route={route} />
      <HourSlider plan={plan} onScrub={onScrub} />
    </div>
  )
}
