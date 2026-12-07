import { Flag } from 'lucide-react'
import { type KeyboardEvent, useMemo } from 'react'

import type { PlanResponse, Route } from '../../api/types'
import { Shape } from '../../components/ui/Shape'
import { formatNumber } from '../../lib/format'
import { frameTimeMs } from '../../lib/frames'
import { LEVEL_LABEL, riskVar } from '../../lib/risk'
import { formatUtcOffset, formatWeekdayClock } from '../../lib/time'
import { useElementWidth } from '../../lib/useElementWidth'
import { LAST_HOUR, playback, useHour } from '../heatmap/playback'
import { axisLabels, shapedRuns, SPAN_HOURS, trackMarks } from './axis'

const HOURS = Array.from({ length: SPAN_HOURS + 1 }, (_, hour) => hour)
const MAJOR_EVERY_HOURS = 6
const SHAPE_PX = 12
const DOT_PX = 6
const BIG_STEP = 6
const SHIFT_STEPS: Record<string, number> = {
  ArrowRight: BIG_STEP,
  ArrowUp: BIG_STEP,
  ArrowLeft: -BIG_STEP,
  ArrowDown: -BIG_STEP,
}

const at = (hour: number) => `${((hour / SPAN_HOURS) * 100).toString()}%`

/** Every checkpoint as text, since the runs drawn on the track are a summary of them. */
function CheckpointList({ route }: { route: Route }) {
  return (
    <ul className="sr-only" aria-label="Checkpoint times on the forecast timeline">
      {route.checkpoints.map((cp) => (
        <li key={cp.index}>
          Mile {formatNumber(cp.mile, 1)}, {LEVEL_LABEL[cp.risk.level]},{' '}
          {formatWeekdayClock(cp.eta_utc, cp.timezone)}
        </li>
      ))}
      <li>End of forecast at plus {SPAN_HOURS.toString()} hours</li>
    </ul>
  )
}

/**
 * Everything drawn on the track comes from the selected route's own times. Each run of checkpoints
 * with one level is a bar from its first to its last ETA, because the API has no weather between them.
 */
function Marks({ plan, route }: { plan: PlanResponse; route: Route }) {
  const zone = plan.inputs.origin.timezone
  const [trackPx, trackRef] = useElementWidth()
  // An element one rem wide reports a change of text size, which no resize of the track would.
  const [remPx, remRef] = useElementWidth()
  const labels = useMemo(
    () => axisLabels(plan.heatmap_start_utc, zone, trackPx, remPx || undefined),
    [plan.heatmap_start_utc, zone, trackPx, remPx],
  )
  const marks = useMemo(() => trackMarks(route, plan.heatmap_start_utc), [route, plan.heatmap_start_utc])
  const shapes = useMemo(() => shapedRuns(marks.runs, trackPx), [marks.runs, trackPx])
  return (
    <div ref={trackRef} className="pointer-events-none absolute inset-x-2 inset-y-0" aria-hidden="true">
      <span ref={remRef} className="absolute top-0 left-0 h-0 w-4" />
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
      {marks.runs.map((run) => {
        const single = run.startHour === run.endHour
        return (
          <span
            key={run.startHour}
            className="absolute top-[19px] h-1.5 rounded-full shadow-[0_0_0_1px_var(--surface)]"
            style={{
              left: single ? `calc(${at(run.startHour)} - ${(DOT_PX / 2).toString()}px)` : at(run.startHour),
              width: single
                ? `${DOT_PX.toString()}px`
                : `max(${DOT_PX.toString()}px, ${(((run.endHour - run.startHour) / SPAN_HOURS) * 100).toString()}%)`,
              backgroundColor: riskVar(run.level),
            }}
          />
        )
      })}
      {shapes.map((run) => (
        <span
          key={run.startHour}
          className="absolute top-[22px] -translate-x-1/2 -translate-y-1/2"
          style={{ left: at(run.startHour) }}
        >
          <Shape level={run.level} size={SHAPE_PX} />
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
          className="absolute top-[32px] text-caption leading-3 whitespace-nowrap text-ink-2 tabular-nums"
          style={{ left: label.left }}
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
  const text = `${formatWeekdayClock(new Date(ms).toISOString(), zone)}, plus ${hour.toString()} ${hour === 1 ? 'hour' : 'hours'}, ${formatUtcOffset(zone, ms)}`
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
  // The slider and its marks take 32 px; the one-line label row under them is rem-sized, so the scrubber grows
  // with the text instead of drawing the labels over whatever sits below it.
  return (
    <div className="relative h-[calc(32px+0.75rem)] px-2">
      <Marks plan={plan} route={route} />
      <CheckpointList route={route} />
      <HourSlider plan={plan} onScrub={onScrub} />
    </div>
  )
}
