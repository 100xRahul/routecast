import { RadioButton, RadioField } from 'react-aria-components'

import type { Route } from '../../api/types'
import { LevelChip } from '../../components/ui/LevelChip'
import { routeDeltas } from '../../lib/deltas'
import { formatDuration, formatNumber, milesText } from '../../lib/format'
import { firstAtOrAbove } from '../../lib/stretches'
import { formatWeekdayClock, formatWhen } from '../../lib/time'
import { RiskStrip } from './RiskStrip'

interface Props {
  route: Route
  winner: Route
  detail: string | undefined
  selected: boolean
  hoveredCheckpoint: number | null
  onHover: (routeId: string | null) => void
  onPoint: (routeId: string, index: number | null) => void
  onChoose: (routeId: string, index: number) => void
}

const FLAGS: [keyof Route['flags'], string][] = [
  ['has_toll', 'Toll roads'],
  ['has_highway', 'Highways'],
  ['has_ferry', 'Ferry'],
]

function Cell({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="truncate text-caption text-ink-2">{label}</div>
      <div className="text-body font-semibold tabular-nums">{children}</div>
    </div>
  )
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-caption text-ink-2">{label}</dt>
      <dd className="text-small tabular-nums">{children}</dd>
    </div>
  )
}

export function RouteRow({
  route,
  winner,
  detail,
  selected,
  hoveredCheckpoint,
  onHover,
  onPoint,
  onChoose,
}: Props) {
  const { risk_summary: summary } = route
  const miles = summary.miles_by_level
  const firstHigh = firstAtOrAbove(route, 2)
  const flags = FLAGS.filter(([key]) => route.flags[key]).map(([, label]) => label)
  const deltas = route.id === winner.id ? [] : routeDeltas(route, winner)

  return (
    <RadioField value={route.id}>
      <RadioButton
        onHoverStart={() => {
          onHover(route.id)
        }}
        onHoverEnd={() => {
          onHover(null)
        }}
        className="block cursor-pointer space-y-1.5 px-4 py-2.5 outline-none hovered:bg-hover selected:bg-hover selected:shadow-[inset_3px_0_0_var(--ink)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
      >
        <div className="flex items-start gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-inverse text-small font-semibold text-on-inverse">
            {route.id}
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-title font-semibold break-words" title={route.name}>
              {route.name}
            </span>
            {route.is_recommended ? <span className="block text-small font-medium">Recommended</span> : null}
          </span>
          <LevelChip level={summary.max_level} />
        </div>
        <RiskStrip
          route={route}
          externalIndex={selected ? hoveredCheckpoint : null}
          onPoint={(index) => {
            onPoint(route.id, index)
          }}
          onChoose={(index) => {
            onChoose(route.id, index)
          }}
        />
        <div className="grid grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.1fr)_minmax(0,1.7fr)] gap-x-2">
          <Cell label="No Travel">{milesText(miles.no_travel)} mi</Cell>
          <Cell label="Severe">{milesText(miles.severe)} mi</Cell>
          <Cell label="High">{milesText(miles.high)} mi</Cell>
          <Cell label="Trip time">{formatDuration(route.trip_time_s)}</Cell>
          <Cell label="Arrival">{formatWhen(route.arrival_utc, route.arrival_timezone)}</Cell>
        </div>
        <dl className="grid grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,2.8fr)] gap-x-2">
          <Detail label="Average risk">{formatNumber(summary.average_risk, 3)} / 4</Detail>
          <Detail label="Drive time">{formatDuration(route.drive_time_s)}</Detail>
          <Detail label="Distance">{milesText(route.distance_miles)} mi</Detail>
          <Detail label="First High or worse">
            {firstHigh
              ? `Mile ${Math.round(firstHigh.mile).toString()}, ${formatWeekdayClock(firstHigh.eta_utc, firstHigh.timezone)}`
              : 'None'}
          </Detail>
        </dl>
        {flags.length || detail || deltas.length ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small">
            {flags.map((flag) => (
              <span key={flag} className="rounded-control border border-line px-1.5 text-caption">
                {flag}
              </span>
            ))}
            {detail ? <span>{detail}</span> : null}
            {deltas.length ? (
              <span className="text-ink-2 tabular-nums">vs recommended: {deltas.join(', ')}</span>
            ) : null}
          </div>
        ) : null}
      </RadioButton>
    </RadioField>
  )
}
