import { memo } from 'react'

import type { Checkpoint } from '../../api/types'
import { RiskPill } from '../../components/RiskPill'
import { formatNumber, formatTimeZone } from '../../lib/format'

interface Props {
  checkpoints: readonly Checkpoint[]
  highlighted: number | null
  onFocusCheckpoint: (index: number) => void
}

const GRID =
  'grid grid-cols-[3.5rem_6.5rem_5rem_3.5rem_3.5rem_3.5rem_minmax(7rem,1fr)_5.5rem] items-center gap-x-2 px-2'
const HEADERS = ['Mile', 'ETA', 'Wind / gust', 'Rain in/hr', 'Snow in/hr', 'Temp', 'Conditions', 'Risk']

const Row = memo(function Row({
  checkpoint,
  highlighted,
  onFocusCheckpoint,
}: {
  checkpoint: Checkpoint
  highlighted: boolean
  onFocusCheckpoint: (index: number) => void
}) {
  const { weather, risk } = checkpoint
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- keyboard users activate the mile button in the first cell
    <div
      role="row"
      className={`${GRID} cursor-pointer border-b border-slate-100 py-1.5 text-xs [contain-intrinsic-size:auto_34px] [content-visibility:auto] hover:bg-blue-50 ${highlighted ? 'bg-blue-100' : ''}`}
      onClick={() => {
        onFocusCheckpoint(checkpoint.index)
      }}
    >
      <span role="cell">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            onFocusCheckpoint(checkpoint.index)
          }}
          className="font-semibold text-blue-800 tabular-nums underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          {checkpoint.mile.toFixed(1)}
        </button>
      </span>
      <span role="cell" className="tabular-nums">
        {formatTimeZone(checkpoint.eta_utc, checkpoint.timezone)}
      </span>
      <span role="cell" className="tabular-nums">
        {formatNumber(weather.wind_mph, 0)} / {formatNumber(weather.gust_mph, 0)} mph
      </span>
      <span role="cell" className="tabular-nums">
        {formatNumber(weather.rain_in_hr, 2)}
      </span>
      <span role="cell" className="tabular-nums">
        {formatNumber(weather.snow_in_hr, 2)}
      </span>
      <span role="cell" className="tabular-nums">
        {formatNumber(weather.temperature_f, 0)}°F
      </span>
      <span role="cell" className="truncate" title={weather.description}>
        {weather.description}
      </span>
      <span role="cell">
        <RiskPill level={risk.level} />
      </span>
    </div>
  )
})

export function CheckpointList({ checkpoints, highlighted, onFocusCheckpoint }: Props) {
  return (
    <div
      role="table"
      aria-label="Checkpoints"
      className="max-h-96 overflow-auto rounded-lg border border-slate-200 bg-white"
    >
      <div className="min-w-[44rem]">
        <div
          role="row"
          className={`${GRID} sticky top-0 z-10 border-b border-slate-200 bg-slate-50 py-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase`}
        >
          {HEADERS.map((header) => (
            <span key={header} role="columnheader">
              {header}
            </span>
          ))}
        </div>
        <div role="rowgroup">
          {checkpoints.map((checkpoint) => (
            <Row
              key={checkpoint.index}
              checkpoint={checkpoint}
              highlighted={highlighted === checkpoint.index}
              onFocusCheckpoint={onFocusCheckpoint}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
