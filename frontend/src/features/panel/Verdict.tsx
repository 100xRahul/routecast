import { OctagonAlert, TriangleAlert } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Button as AriaButton } from 'react-aria-components'

import type { PlanResponse, Route } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { InfoPopover } from '../../components/ui/InfoPopover'
import { formatDuration, milesText } from '../../lib/format'
import { LEVEL_LABEL, riskVar } from '../../lib/risk'
import { firstAtOrAbove } from '../../lib/stretches'
import { formatWeekdayClock, formatWhen } from '../../lib/time'

const FORECAST_LIMITS =
  'Forecast weather only. No road surface, visibility, closures, traffic or official advisories.'

interface CoreProps {
  plan: PlanResponse
  route: Route
  onChangeDeparture: () => void
  onCompare: () => void
  onInspect: (checkpointIndex: number) => void
}

function advisoryStyle(advisory: 'severe' | 'no_travel'): CSSProperties {
  const color = riskVar(advisory)
  const weight = advisory === 'no_travel' ? '2px dashed' : '1px solid'
  return {
    backgroundColor: `color-mix(in srgb, ${color} ${advisory === 'no_travel' ? 14 : 9}%, var(--surface))`,
    borderTop: `${weight} ${color}`,
    borderBottom: `${weight} ${color}`,
  }
}

function Exposure({ route }: { route: Route }) {
  const { no_travel, severe, high } = route.risk_summary.miles_by_level
  return (
    <p className="text-body tabular-nums">
      {milesText(no_travel)} mi No Travel, {milesText(severe)} mi Severe, {milesText(high)} mi High
    </p>
  )
}

function TripTime({ plan, route }: { plan: PlanResponse; route: Route }) {
  const zonesDiffer = plan.inputs.origin.timezone !== route.arrival_timezone
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
      <p className="text-body tabular-nums">
        <span className="font-medium">{formatDuration(route.trip_time_s)}</span>, arrives{' '}
        {formatWhen(route.arrival_utc, route.arrival_timezone, { withOffset: zonesDiffer })}
      </p>
      {plan.inputs.apply_hos ? (
        <InfoPopover label="Includes modelled HOS stops" showLabel>
          Simplified fresh-driver estimate, not compliance proof. The 14-hour window, weekly limits, fuel
          stops and parking availability are not modelled.
        </InfoPopover>
      ) : (
        <span className="text-small text-ink-2">Driving time only. No breaks modelled.</span>
      )}
    </div>
  )
}

function FirstHazard({ route, onInspect }: Pick<CoreProps, 'route' | 'onInspect'>) {
  const found = firstAtOrAbove(route, 3) ?? firstAtOrAbove(route, 2)
  if (!found) {
    return <p className="text-body">No High or worse checkpoints on this route.</p>
  }
  return (
    <AriaButton
      className="flex min-h-11 w-full items-center text-left text-body underline decoration-ink-3 underline-offset-4 outline-none hovered:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus lg:min-h-8"
      onPress={() => {
        onInspect(found.index)
      }}
    >
      First {LEVEL_LABEL[found.risk.level]} at mile {Math.round(found.mile).toString()},{' '}
      {formatWeekdayClock(found.eta_utc, found.timezone)}
    </AriaButton>
  )
}

function Advisory({ plan, onChangeDeparture }: Pick<CoreProps, 'plan' | 'onChangeDeparture'>) {
  const { advisory, advisory_message } = plan.recommendation
  if (!advisory) {
    return null
  }
  const Icon = advisory === 'no_travel' ? OctagonAlert : TriangleAlert
  return (
    <div className="space-y-2">
      <p className="flex items-start gap-2 text-body">
        <Icon size={16} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0" />
        {advisory_message}
      </p>
      {advisory === 'no_travel' ? (
        <p className="text-small text-ink-2">
          No Travel is modelled weather risk, not a legal prohibition or official closure.
        </p>
      ) : null}
      <p className="text-small text-ink-2">
        Scrubbing the timeline inspects this plan. To plan a later departure, change the departure time.
      </p>
      <Button onPress={onChangeDeparture}>Change departure</Button>
    </div>
  )
}

/** The answer: headline, exposure and trip time first, then the advisory, first hazard and compare action. */
export function VerdictCore({ plan, route, onChangeDeparture, onCompare, onInspect }: CoreProps) {
  const { advisory, headline } = plan.recommendation
  return (
    <section
      aria-labelledby="verdict-title"
      className="space-y-2 border-t border-line px-4 py-3"
      style={advisory ? advisoryStyle(advisory) : undefined}
    >
      <h2
        id="verdict-title"
        tabIndex={-1}
        className="text-heading font-semibold text-pretty outline-none lg:text-verdict"
      >
        {headline}
      </h2>
      <Exposure route={route} />
      <TripTime plan={plan} route={route} />
      <Advisory plan={plan} onChangeDeparture={onChangeDeparture} />
      <FirstHazard route={route} onInspect={onInspect} />
      {plan.routes.length > 1 ? (
        <Button variant="secondary" size="lg" className="w-full lg:hidden" onPress={onCompare}>
          Compare routes
        </Button>
      ) : null}
    </section>
  )
}

/** Why the winner won, and the standing limits of a forecast-only tool. */
export function VerdictMore({ plan }: { plan: PlanResponse }) {
  const second = plan.routes.find((route) => route.rank === 2)
  const why = second && plan.recommendation.comparisons.find((item) => item.route_id === second.id)
  return (
    <div className="space-y-1 px-4 pt-1 pb-3">
      {why ? <p className="text-body lg:hidden">{why.detail}</p> : null}
      <p className="text-small text-ink-2">{FORECAST_LIMITS}</p>
    </div>
  )
}
