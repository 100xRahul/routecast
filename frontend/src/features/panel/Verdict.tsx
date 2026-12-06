import { OctagonAlert, TriangleAlert } from 'lucide-react'

import type { PlanResponse, RiskSummary } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { Num } from '../../components/ui/Num'
import { RiskLabel } from '../../components/ui/RiskLabel'
import { formatDuration, milesText } from '../../lib/format'
import { LEVEL_LABEL, riskVar } from '../../lib/risk'
import { firstAtOrAbove } from '../../lib/stretches'
import { formatWeekdayClock, formatWhen } from '../../lib/time'
import type { PreviousDeparture } from '../trip/useTrip'

interface Props {
  plan: PlanResponse
  previous: PreviousDeparture | null
  onChangeDeparture: () => void
  onCompare: () => void
  onInspect: (checkpointIndex: number) => void
}

function exposureText(summary: RiskSummary): string {
  const { no_travel, severe } = summary.miles_by_level
  const parts = [
    no_travel > 0 ? `${milesText(no_travel)} mi No Travel` : null,
    severe > 0 ? `${milesText(severe)} mi Severe` : null,
  ].filter(Boolean)
  return parts.length ? parts.join(' and ') : 'none'
}

function Exposure({ level, miles }: { level: 'no_travel' | 'severe' | 'high'; miles: number }) {
  return (
    <div className={miles > 0 ? '' : 'text-ink-3'}>
      <Num value={milesText(miles)} unit="mi" className="block text-title font-semibold" />
      <RiskLabel level={level} className="text-caption font-normal text-ink-2" />
    </div>
  )
}

export function Verdict({ plan, previous, onChangeDeparture, onCompare, onInspect }: Props) {
  const { recommendation, inputs } = plan
  const route = plan.routes.find((r) => r.id === recommendation.route_id)
  if (!route) {
    return null
  }
  const advisory = recommendation.advisory
  const miles = route.risk_summary.miles_by_level
  const firstSevere = firstAtOrAbove(route, 3)
  const zonesDiffer = inputs.origin.timezone !== route.arrival_timezone
  const Icon = advisory === 'no_travel' ? OctagonAlert : TriangleAlert

  return (
    <section
      aria-labelledby="verdict-title"
      className="space-y-3 px-4 py-4"
      style={
        advisory
          ? {
              backgroundColor: `color-mix(in srgb, ${riskVar(advisory)} 9%, var(--surface))`,
              borderTop: `1px solid ${riskVar(advisory)}`,
              borderBottom: `1px solid ${riskVar(advisory)}`,
            }
          : { borderTop: '1px solid var(--line)' }
      }
    >
      <h2 id="verdict-title" className="text-heading font-semibold">
        {recommendation.headline}
      </h2>
      {advisory ? (
        <div className="space-y-2">
          <p className="flex items-start gap-2 text-body text-ink">
            <Icon size={16} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0" />
            {recommendation.advisory_message}
          </p>
          {advisory === 'no_travel' ? (
            <p className="text-small text-ink-2">
              No Travel is modelled weather risk, not a legal prohibition or official closure.
            </p>
          ) : null}
          <p className="text-small text-ink-2">
            Scrubbing the timeline inspects this plan. To plan a later departure, change the departure time.
          </p>
          <Button onPress={onChangeDeparture}>Change departure time</Button>
        </div>
      ) : null}
      {previous ? (
        <p className="text-small text-ink-2">
          Leaving {formatWeekdayClock(previous.departureUtc, previous.timezone)}:{' '}
          {exposureText(previous.summary)}. Leaving{' '}
          {formatWeekdayClock(inputs.departure_utc, inputs.origin.timezone)}:{' '}
          {exposureText(route.risk_summary)}.
        </p>
      ) : null}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-body">
        <dt className="text-ink-3">Route</dt>
        <dd className="font-medium">
          {route.id} <span className="font-normal text-ink-2">{route.name}</span>
        </dd>
        <dt className="text-ink-3">Arrives</dt>
        <dd>
          <span className="font-medium">
            {formatWhen(route.arrival_utc, route.arrival_timezone, { withOffset: zonesDiffer })}
          </span>{' '}
          <span className="text-ink-2">after {formatDuration(route.trip_time_s)}</span>
        </dd>
      </dl>
      <div className="grid grid-cols-3 gap-3">
        <Exposure level="no_travel" miles={miles.no_travel} />
        <Exposure level="severe" miles={miles.severe} />
        <Exposure level="high" miles={miles.high} />
      </div>
      {firstSevere ? (
        <Button
          variant="quiet"
          className="h-auto min-h-9 w-full justify-start px-0 py-1 text-left text-body font-normal text-ink hovered:bg-transparent"
          onPress={() => {
            onInspect(firstSevere.index)
          }}
        >
          <span>
            First {LEVEL_LABEL[firstSevere.risk.level]} at mile {Math.round(firstSevere.mile).toString()},{' '}
            {formatWeekdayClock(firstSevere.eta_utc, firstSevere.timezone)}
          </span>
        </Button>
      ) : null}
      {plan.routes.length > 1 ? (
        <Button variant="secondary" className="w-full" size="lg" onPress={onCompare}>
          Compare {plan.routes.length} routes
        </Button>
      ) : null}
    </section>
  )
}
