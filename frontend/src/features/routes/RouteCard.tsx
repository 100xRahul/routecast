import type { Route } from '../../api/types'
import { formatDateTimeZone, formatDuration, formatMiles } from '../../lib/format'
import { RiskBar } from './RiskBar'

interface Props {
  route: Route
  selected: boolean
  onSelect: (id: string) => void
  onHover: (id: string | null) => void
}

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <span className="block">
      <span className="block text-[11px] tracking-wide text-slate-500 uppercase">{label}</span>
      <span className="block text-sm font-semibold text-slate-900 tabular-nums">{value}</span>
      {sub ? <span className="block text-xs text-slate-500">{sub}</span> : null}
    </span>
  )
}

function Chip({ children }: { children: string }) {
  return (
    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
      {children}
    </span>
  )
}

export function RouteCard({ route, selected, onSelect, onHover }: Props) {
  const summary = route.risk_summary
  const breaks = route.rest_stops.length
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => {
        onSelect(route.id)
      }}
      onMouseEnter={() => {
        onHover(route.id)
      }}
      onMouseLeave={() => {
        onHover(null)
      }}
      onFocus={() => {
        onHover(route.id)
      }}
      onBlur={() => {
        onHover(null)
      }}
      className="block w-full space-y-2.5 rounded-xl border bg-white p-3 text-left shadow-sm hover:border-blue-400 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none aria-pressed:border-blue-700 aria-pressed:ring-1 aria-pressed:ring-blue-700 border-slate-200"
    >
      <span className="flex items-center gap-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-white">
          {route.id}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{route.name}</span>
        {route.is_recommended ? (
          <span className="rounded-full bg-blue-700 px-2 py-0.5 text-[11px] font-semibold text-white">
            Recommended
          </span>
        ) : null}
      </span>
      {route.flags.has_toll || route.flags.has_ferry ? (
        <span className="flex gap-1.5">
          {route.flags.has_toll ? <Chip>Toll</Chip> : null}
          {route.flags.has_ferry ? <Chip>Ferry</Chip> : null}
        </span>
      ) : null}
      <span className="grid grid-cols-2 gap-x-3 gap-y-2">
        <Metric label="Distance" value={formatMiles(route.distance_miles)} />
        <Metric label="Drive time" value={formatDuration(route.drive_time_s)} />
        <Metric
          label="Trip time"
          value={formatDuration(route.trip_time_s)}
          sub={breaks ? `incl. ${breaks.toString()} ${breaks === 1 ? 'break' : 'breaks'}` : 'no breaks'}
        />
        <Metric label="Arrival" value={formatDateTimeZone(route.arrival_utc, route.arrival_timezone)} />
      </span>
      <RiskBar summary={summary} distanceMiles={route.distance_miles} />
      <span className="block text-xs text-slate-600">
        Severe {formatMiles(summary.miles_by_level.severe)} · High {formatMiles(summary.miles_by_level.high)}{' '}
        · Avg risk {summary.average_risk.toFixed(2)}
      </span>
    </button>
  )
}
