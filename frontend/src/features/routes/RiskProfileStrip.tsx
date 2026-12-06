import type { Route } from '../../api/types'
import { formatMiles } from '../../lib/format'
import { LEVEL_COLOR, LEVEL_LABEL } from '../../lib/risk'

interface Props {
  route: Route
  hoveredCheckpoint: number | null
  onHover: (index: number | null) => void
}

function checkpointAtMile(route: Route, mile: number): number {
  const index = route.checkpoints.findIndex((cp) => mile < cp.window_end_mile)
  return index === -1 ? route.checkpoints.length - 1 : index
}

export function RiskProfileStrip({ route, hoveredCheckpoint, onHover }: Props) {
  const total = route.distance_miles
  const count = route.checkpoints.length
  const hovered = hoveredCheckpoint === null ? null : (route.checkpoints[hoveredCheckpoint] ?? null)

  const onKeyDown = (event: React.KeyboardEvent) => {
    const current = hoveredCheckpoint ?? -1
    const moves: Record<string, number> = {
      ArrowRight: current + 1,
      ArrowLeft: current - 1,
      Home: 0,
      End: count - 1,
    }
    const next = moves[event.key]
    if (next !== undefined) {
      event.preventDefault()
      onHover(Math.min(count - 1, Math.max(0, next)))
    }
  }

  return (
    <div>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Risk profile along the route"
        aria-valuemin={0}
        aria-valuemax={count - 1}
        aria-valuenow={hoveredCheckpoint ?? 0}
        aria-valuetext={
          hovered ? `Mile ${hovered.mile.toString()}: ${hovered.risk.summary}` : 'No checkpoint selected'
        }
        className="relative h-7 cursor-crosshair rounded-md bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          onHover(checkpointAtMile(route, ((event.clientX - rect.left) / rect.width) * total))
        }}
        onPointerLeave={() => {
          onHover(null)
        }}
        onBlur={() => {
          onHover(null)
        }}
        onKeyDown={onKeyDown}
      >
        {route.checkpoints.map((cp) => (
          <span
            key={cp.index}
            className="absolute inset-y-0"
            style={{
              left: `${((cp.window_start_mile / total) * 100).toFixed(3)}%`,
              width: `${(((cp.window_end_mile - cp.window_start_mile) / total) * 100).toFixed(3)}%`,
              backgroundColor: LEVEL_COLOR[cp.risk.level],
              opacity: hoveredCheckpoint === null || hoveredCheckpoint === cp.index ? 1 : 0.55,
            }}
          />
        ))}
        {route.rest_stops.map((stop) => (
          <span
            key={stop.mile}
            title={`${stop.label} at mile ${stop.mile.toString()}`}
            className={`pointer-events-none absolute -top-1 bottom-[-4px] w-0.5 ${stop.type === 'rest' ? 'bg-slate-900' : 'bg-white shadow-[0_0_0_1px_#0f172a]'}`}
            style={{ left: `${((stop.mile / total) * 100).toFixed(3)}%` }}
          />
        ))}
        {hovered ? (
          <span
            className="pointer-events-none absolute -top-1 bottom-[-4px] w-0.5 bg-slate-900"
            style={{ left: `${((hovered.mile / total) * 100).toFixed(3)}%` }}
          />
        ) : null}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-slate-500 tabular-nums">
        <span>0 mi</span>
        <span>{formatMiles(total)}</span>
      </div>
      <p className="mt-1 min-h-8 text-xs text-slate-700" aria-live="off">
        {hovered
          ? `Mile ${hovered.mile.toString()} · ${LEVEL_LABEL[hovered.risk.level]} · ${hovered.risk.summary}`
          : 'Hover or use arrow keys to inspect checkpoints. White and black ticks mark breaks and 10 h rests.'}
      </p>
    </div>
  )
}
