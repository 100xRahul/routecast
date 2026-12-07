import { OctagonAlert, TriangleAlert } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Button as AriaButton } from 'react-aria-components'

import type { PlanResponse, Route } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { InfoPopover } from '../../components/ui/InfoPopover'
import { formatDuration, formatDurationGap, formatNumber, milesText } from '../../lib/format'
import { LEVEL_LABEL, riskVar } from '../../lib/risk'
import { firstAtOrAbove } from '../../lib/stretches'
import { formatWeekdayClock, formatWhen } from '../../lib/time'

interface Props {
  plan: PlanResponse
  route: Route
  phone: boolean
  onChangeDeparture: () => void
  onInspect: (checkpointIndex: number) => void
}

function advisoryStyle(advisory: 'severe' | 'no_travel'): CSSProperties {
  const color = riskVar(advisory)
  const noTravel = advisory === 'no_travel'
  return {
    backgroundColor: `color-mix(in srgb, ${color} ${noTravel ? 16 : 9}%, var(--surface))`,
    border: `${noTravel ? '2px dashed' : '1px solid'} ${color}`,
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
      <p data-essential-end className="text-body tabular-nums">
        <span className="font-medium whitespace-nowrap">{formatDuration(route.trip_time_s)}</span>, arrives{' '}
        {formatWhen(route.arrival_utc, route.arrival_timezone, { withOffset: zonesDiffer })}
      </p>
      {plan.inputs.apply_hos ? (
        <InfoPopover label="Includes modelled HOS stops">
          Simplified fresh-driver estimate, not compliance proof. The 14-hour window, weekly limits, fuel
          stops and parking availability are not modelled.
        </InfoPopover>
      ) : (
        <span className="text-small text-ink-2">Driving time only. No breaks modelled.</span>
      )}
    </div>
  )
}

function FirstHazard({ route, onInspect }: Pick<Props, 'route' | 'onInspect'>) {
  const found = firstAtOrAbove(route, 3) ?? firstAtOrAbove(route, 2)
  if (!found) {
    return <p className="text-body">No High or worse checkpoints on this route.</p>
  }
  return (
    <AriaButton
      className="flex min-h-6 w-full items-center text-left max-lg:min-h-11 pointer-coarse:min-h-11 underline decoration-ink-3 underline-offset-4 outline-none hovered:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      onPress={() => {
        onInspect(found.index)
      }}
    >
      First {LEVEL_LABEL[found.risk.level]} at mile {formatNumber(found.mile, 1)},{' '}
      {formatWeekdayClock(found.eta_utc, found.timezone)}
    </AriaButton>
  )
}

function Advisory({ plan, phone, onChangeDeparture }: Pick<Props, 'plan' | 'phone' | 'onChangeDeparture'>) {
  const { advisory, advisory_message } = plan.recommendation
  if (!advisory) {
    return null
  }
  const Icon = advisory === 'no_travel' ? OctagonAlert : TriangleAlert
  return (
    <div className="space-y-1 rounded-control p-2.5 lg:px-3 lg:py-2" style={advisoryStyle(advisory)}>
      <p className="flex items-start gap-2 text-body">
        <Icon size={16} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0" />
        <span>
          {advisory_message}
          {advisory === 'no_travel' ? (
            <span className="mt-1 block text-small">
              No Travel is modelled weather risk, not a legal prohibition or official closure.
            </span>
          ) : null}
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {phone ? null : (
          <Button className="max-w-full shrink-0" onPress={onChangeDeparture}>
            Change departure
          </Button>
        )}
        <p className="min-w-0 flex-1 basis-40 text-caption text-ink-2 lg:text-small">
          Scrubbing inspects this plan. It never changes departure.
        </p>
      </div>
    </div>
  )
}

/**
 * Why the winner won: the API's sentence for the runner-up, so the defensible reason sits with the answer. When the
 * fastest route is neither the winner nor the runner-up, the question is "why not the faster one", so that route's
 * time gain and its own sentence follow.
 */
function WhyItWon({ plan, route }: { plan: PlanResponse; route: Route }) {
  const sentence = (routeId: string) =>
    plan.recommendation.comparisons.find((item) => item.route_id === routeId)?.detail
  const second = plan.routes.find((candidate) => candidate.rank === 2)
  const fastest = plan.routes.reduce((best, candidate) =>
    candidate.trip_time_s < best.trip_time_s ? candidate : best,
  )
  const challenger = fastest.rank > 2 ? fastest : null
  const secondSentence = second && sentence(second.id)
  const challengerSentence = challenger && sentence(challenger.id)
  return (
    <>
      {secondSentence ? <p className="text-body">{secondSentence}</p> : null}
      {challenger && challengerSentence ? (
        <p className="text-body">
          Route {challenger.id} is {formatDurationGap(route.trip_time_s, challenger.trip_time_s)} faster.{' '}
          {challengerSentence}
        </p>
      ) : null}
    </>
  )
}

/** The answer in the order a driver needs it; everything above the markers is what the phone's half snap shows: through the trip time always, through the first hazard when there is room. */
export function Verdict({ plan, route, phone, onChangeDeparture, onInspect }: Props) {
  return (
    <section aria-labelledby="verdict-title" className="space-y-1 border-t border-line px-4 py-2">
      <h2
        id="verdict-title"
        tabIndex={-1}
        className="pb-1 text-heading font-semibold text-pretty outline-none lg:text-verdict"
      >
        {plan.recommendation.headline}
      </h2>
      <Advisory plan={plan} phone={phone} onChangeDeparture={onChangeDeparture} />
      <Exposure route={route} />
      <TripTime plan={plan} route={route} />
      <FirstHazard route={route} onInspect={onInspect} />
      <div data-answer-end className="h-0" />
      <WhyItWon plan={plan} route={route} />
    </section>
  )
}
