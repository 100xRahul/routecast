import clsx from 'clsx'
import { ListBoxItem } from 'react-aria-components'

import type { Route } from '../../api/types'
import { Num } from '../../components/ui/Num'
import { RiskLabel } from '../../components/ui/RiskLabel'
import { formatDuration, formatNumber, milesText } from '../../lib/format'
import { firstAtOrAbove } from '../../lib/stretches'
import { formatWeekdayClock, formatWhen } from '../../lib/time'
import { RiskStrip } from './RiskStrip'

interface Props {
  route: Route
  detail: string | undefined
  onHover: (routeId: string | null) => void
}

function Figure({ level, miles }: { level: 'no_travel' | 'severe' | 'high'; miles: number }) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5', miles === 0 && 'text-ink-3')}>
      <RiskLabel level={level} className="text-small font-normal" />
      <Num value={milesText(miles)} unit="mi" className="text-body font-semibold" />
    </span>
  )
}

const FLAGS: [keyof Route['flags'], string][] = [
  ['has_toll', 'Toll roads'],
  ['has_highway', 'Highways'],
  ['has_ferry', 'Ferry'],
]

export function RouteRow({ route, detail, onHover }: Props) {
  const { risk_summary: summary } = route
  const firstHigh = firstAtOrAbove(route, 2)
  const miles = summary.miles_by_level
  const flags = FLAGS.filter(([key]) => route.flags[key]).map(([, label]) => label)

  return (
    <ListBoxItem
      id={route.id}
      textValue={`Route ${route.id} ${route.name}`}
      onHoverStart={() => {
        onHover(route.id)
      }}
      onHoverEnd={() => {
        onHover(null)
      }}
      className="block cursor-pointer space-y-2 px-4 py-3 outline-none hovered:bg-hover selected:bg-hover selected:shadow-[inset_3px_0_0_var(--ink)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
    >
      <div className="flex items-center gap-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-inverse text-small font-semibold text-on-inverse">
          {route.id}
        </span>
        <span className="min-w-0 flex-1 truncate text-body font-semibold">{route.name}</span>
        {route.is_recommended ? <span className="text-small font-medium text-ink">Recommended</span> : null}
        <RiskLabel level={summary.max_level} className="text-small" />
      </div>
      <RiskStrip route={route} />
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <Figure level="no_travel" miles={miles.no_travel} />
        <Figure level="severe" miles={miles.severe} />
        <Figure level="high" miles={miles.high} />
      </div>
      <p className="text-body">
        <span className="font-semibold">{formatDuration(route.trip_time_s)}</span>
        <span className="text-ink-2"> with breaks, arrives </span>
        <span className="font-semibold">{formatWhen(route.arrival_utc, route.arrival_timezone)}</span>
      </p>
      <p className="flex flex-wrap gap-x-4 text-small text-ink-2">
        <span>Average risk {formatNumber(summary.average_risk, 3)} / 4</span>
        <span>Drive time {formatDuration(route.drive_time_s)}</span>
        <Num value={milesText(route.distance_miles)} unit="mi" />
        {flags.map((flag) => (
          <span key={flag}>{flag}</span>
        ))}
      </p>
      <p className="text-small text-ink-2">
        {firstHigh
          ? `First High or worse at mile ${Math.round(firstHigh.mile).toString()}, ${formatWeekdayClock(firstHigh.eta_utc, firstHigh.timezone)}`
          : 'No High or worse conditions'}
      </p>
      {detail ? <p className="text-small text-ink">{detail}</p> : null}
    </ListBoxItem>
  )
}
