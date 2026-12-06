import { useEffect, useState } from 'react'

import type { PlanResponse } from '../../api/types'
import { SegmentedControl } from '../../components/SegmentedControl'
import { formatSliderTime } from '../../lib/format'
import { Legend } from '../heatmap/Legend'
import { FRAME_COUNT, LAST_HOUR, playback, useHour } from '../heatmap/playback'
import { HEATMAP_MODES, type HeatmapMode, type HeatmapModeConfig } from '../heatmap/ramps'

const FRAME_INTERVAL_MS = 250
const HOUR_MS = 3_600_000
const TICKS = [0, 6, 12, 18, 24, 30, 36, 42, 48]
const MODE_OPTIONS = HEATMAP_MODES.map(({ id, label }) => ({ value: id, label }))

interface HeatmapStatus {
  loading: boolean
  error: string | null
  onRetry: () => void
}

interface Props {
  plan: PlanResponse
  mode: HeatmapModeConfig
  onModeChange: (mode: HeatmapMode) => void
  visible: boolean
  onVisibleChange: (visible: boolean) => void
  status: HeatmapStatus
}

const KEY_STEPS: Record<string, (hour: number) => number> = {
  ArrowRight: (h) => h + 1,
  ArrowUp: (h) => h + 1,
  ArrowLeft: (h) => h - 1,
  ArrowDown: (h) => h - 1,
  PageUp: (h) => h + 6,
  PageDown: (h) => h - 6,
  Home: () => 0,
  End: () => LAST_HOUR,
}

export function Timeline({ plan, mode, onModeChange, visible, onVisibleChange, status }: Props) {
  const hour = useHour()
  const [playing, setPlaying] = useState(false)
  const zone = plan.inputs.origin.timezone
  const label = `${formatSliderTime(new Date(Date.parse(plan.heatmap_start_utc) + hour * HOUR_MS).toISOString(), zone)} · +${hour.toString()} h`

  useEffect(() => {
    if (!playing) {
      return
    }
    const timer = setInterval(() => {
      playback.setHour((playback.hour + 1) % FRAME_COUNT)
    }, FRAME_INTERVAL_MS)
    return () => {
      clearInterval(timer)
    }
  }, [playing])

  return (
    <section
      aria-label="Forecast timeline"
      className="space-y-1.5 border-t border-slate-200 bg-white px-4 py-2.5"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <button
          type="button"
          className="w-20 rounded-lg bg-blue-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 focus-visible:outline-none"
          onClick={() => {
            setPlaying((value) => !value)
          }}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <output className="min-w-52 text-sm font-semibold text-slate-900 tabular-nums" aria-live="off">
          {label}
        </output>
        <SegmentedControl
          legend="Heatmap layer"
          hideLegend
          options={MODE_OPTIONS}
          value={mode.id}
          onChange={onModeChange}
          disabled={status.loading || status.error !== null}
        />
        <label className="flex items-center gap-1.5 text-sm text-slate-700">
          <input
            type="checkbox"
            className="size-4 accent-blue-700"
            checked={visible}
            onChange={(event) => {
              onVisibleChange(event.target.checked)
            }}
          />
          Show heatmap
        </label>
      </div>
      <div>
        <input
          type="range"
          className="rc-range w-full"
          min={0}
          max={LAST_HOUR}
          step={1}
          value={hour}
          aria-label="Forecast hour"
          aria-valuetext={label}
          onChange={(event) => {
            playback.setHour(Number(event.target.value))
          }}
          onKeyDown={(event) => {
            const step = KEY_STEPS[event.key]
            if (step) {
              event.preventDefault()
              playback.setHour(step(playback.hour))
            }
          }}
        />
        <div className="relative mx-2 h-4 text-[11px] text-slate-500 tabular-nums" aria-hidden="true">
          {TICKS.map((tick) => (
            <span
              key={tick}
              className="absolute -translate-x-1/2"
              style={{ left: `${((tick / LAST_HOUR) * 100).toString()}%` }}
            >
              +{tick}h
            </span>
          ))}
        </div>
      </div>
      <div className="flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1">
        {status.loading ? (
          <p role="status" className="text-xs text-slate-600">
            Loading 48-hour corridor forecast…
          </p>
        ) : null}
        {status.error ? (
          <p role="alert" className="flex items-center gap-2 text-xs text-red-700">
            {status.error}
            <button
              type="button"
              className="rounded border border-red-300 px-2 py-0.5 font-medium hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:outline-none"
              onClick={status.onRetry}
            >
              Retry
            </button>
          </p>
        ) : null}
        {!status.loading && !status.error ? <Legend mode={mode} /> : null}
      </div>
    </section>
  )
}
