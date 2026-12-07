import { ChevronDown, Clock3, Flag } from 'lucide-react'
import { useId, useState } from 'react'
import { Button as AriaButton } from 'react-aria-components'

import type { PlanResponse, Route } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { InfoPopover } from '../../components/ui/InfoPopover'
import { LevelChip } from '../../components/ui/LevelChip'
import { Shape } from '../../components/ui/Shape'
import { StatTile } from '../../components/ui/StatTile'
import { formatDuration, formatDurationGap, formatNumber, milesText } from '../../lib/format'
import { LEVEL_LABEL } from '../../lib/risk'
import { firstAtOrAbove } from '../../lib/stretches'
import { formatWeekdayClock, formatWhen } from '../../lib/time'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { AdvisoryBanner } from './AdvisoryBanner'

interface Props {
  plan: PlanResponse
  route: Route
  phone: boolean
  onChangeDeparture: () => void
  onInspect: (checkpointIndex: number) => void
}

function RouteHeading({ route }: { route: Route }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span
        aria-hidden="true"
        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-inverse text-small font-semibold text-on-inverse"
      >
        {route.id}
      </span>
      <h2 id="verdict-title" tabIndex={-1} className="min-w-0 flex-1 basis-36 outline-none">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-title font-semibold">Route {route.id}</span>
          <span className="text-small font-medium text-ink-2">Recommended</span>
        </span>
        <span className="block truncate text-small font-normal text-ink-2" title={route.name}>
          {route.name}
        </span>
      </h2>
      <span className="shrink-0">
        <LevelChip level={route.risk_summary.max_level} />
      </span>
    </div>
  )
}

function Exposure({ route }: { route: Route }) {
  const { no_travel, severe, high } = route.risk_summary.miles_by_level
  const tiles = [
    { level: 'no_travel', label: 'No Travel', miles: no_travel },
    { level: 'severe', label: 'Severe', miles: severe },
    { level: 'high', label: 'High', miles: high },
  ] as const
  return (
    <div className="flex flex-wrap gap-2">
      {tiles.map((tile) => {
        const miles = milesText(tile.miles)
        return (
          <StatTile
            key={tile.level}
            label={tile.label}
            tone={miles === '0.0' ? undefined : tile.level}
            icon={<Shape level={tile.level} size={10} />}
            value={`${miles} mi`}
          />
        )
      })}
    </div>
  )
}

function TripTime({ plan, route }: { plan: PlanResponse; route: Route }) {
  const zonesDiffer = plan.inputs.origin.timezone !== route.arrival_timezone
  const hosNote = plan.inputs.apply_hos
    ? 'Simplified fresh-driver estimate, not compliance proof. The 14-hour window, weekly limits, fuel stops and parking availability are not modelled.'
    : 'Driving time only. No breaks modelled.'
  return (
    <div className="flex flex-wrap gap-2">
      <StatTile
        label="Trip time"
        icon={<Clock3 size={12} strokeWidth={1.5} aria-hidden="true" />}
        value={formatDuration(route.trip_time_s)}
        action={<InfoPopover label="About trip time">{hosNote}</InfoPopover>}
        className="basis-[8rem]"
      />
      <StatTile
        label="Arrival"
        icon={<Flag size={12} strokeWidth={1.5} aria-hidden="true" />}
        value={formatWhen(route.arrival_utc, route.arrival_timezone, {
          withOffset: zonesDiffer,
          withZone: zonesDiffer,
        })}
        className="basis-[8rem]"
      />
    </div>
  )
}

function FirstHazard({
  route,
  referenceZone,
  onInspect,
}: Pick<Props, 'route' | 'onInspect'> & { referenceZone: string }) {
  const found = firstAtOrAbove(route, 3) ?? firstAtOrAbove(route, 2)
  if (!found) {
    return <p className="text-body">No High or worse checkpoints on this route.</p>
  }
  return (
    <AriaButton
      className="flex min-h-11 w-full flex-wrap items-center gap-x-2 rounded-control px-2 py-1 text-left outline-none hovered:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      onPress={() => {
        onInspect(found.index)
      }}
    >
      <Shape level={found.risk.level} size={14} />
      <span className="font-medium">First {LEVEL_LABEL[found.risk.level]}</span>
      <span className="ml-auto tabular-nums">
        mile {formatNumber(found.mile, 1)},{' '}
        {formatWeekdayClock(found.eta_utc, found.timezone, { withZone: found.timezone !== referenceZone })}
      </span>
    </AriaButton>
  )
}

/**
 * Why the winner won: the API's sentence for the runner-up, so the defensible reason sits with the answer. When the
 * fastest route is neither the winner nor the runner-up, the question is "why not the faster one", so that route's
 * time gain and its own sentence follow.
 */
function RationaleText({ plan, route }: { plan: PlanResponse; route: Route }) {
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
    <div className="space-y-1 px-2 text-small">
      {secondSentence ? <p>{secondSentence}</p> : null}
      {challenger && challengerSentence ? (
        <p>
          Route {challenger.id} is {formatDurationGap(route.trip_time_s, challenger.trip_time_s)} faster.{' '}
          {challengerSentence}
        </p>
      ) : null}
    </div>
  )
}

function Rationale({ plan, route }: { plan: PlanResponse; route: Route }) {
  const compact = useMediaQuery('(max-width: 1023px)')
  const [open, setOpen] = useState(false)
  const id = useId()
  if (!compact) {
    return <RationaleText plan={plan} route={route} />
  }
  return (
    <div>
      <Button
        variant="quiet"
        size="text"
        aria-expanded={open}
        aria-controls={id}
        className="w-full justify-start px-2"
        onPress={() => {
          setOpen(!open)
        }}
      >
        Why Route {route.id} won
        <ChevronDown
          size={16}
          strokeWidth={1.5}
          aria-hidden="true"
          className={open ? 'rotate-180' : undefined}
        />
      </Button>
      {open ? (
        <div id={id}>
          <RationaleText plan={plan} route={route} />
        </div>
      ) : null}
    </div>
  )
}

/** The answer as structured evidence first, with the API headline verbatim as its supporting sentence. */
export function Verdict({ plan, route, phone, onChangeDeparture, onInspect }: Props) {
  const { advisory, advisory_message: advisoryMessage, headline } = plan.recommendation
  return (
    <section aria-labelledby="verdict-title" className="space-y-2 border-t border-line px-4 py-2">
      <RouteHeading route={route} />
      <p className="text-small text-pretty text-ink-2">{headline}</p>
      {advisory && advisoryMessage ? (
        <AdvisoryBanner
          advisory={advisory}
          message={advisoryMessage}
          action={
            phone ? null : (
              <Button className="max-w-full shrink-0" onPress={onChangeDeparture}>
                Change departure
              </Button>
            )
          }
        />
      ) : null}
      <Exposure route={route} />
      <TripTime plan={plan} route={route} />
      <div data-essential-end className="h-0" />
      <FirstHazard route={route} referenceZone={plan.inputs.origin.timezone} onInspect={onInspect} />
      <div data-answer-end className="h-0" />
      <Rationale plan={plan} route={route} />
    </section>
  )
}
