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

/** Labels never truncate: a cell that cannot fit wraps to the next line instead. */
function Cell({
  label,
  className,
  strong,
  children,
}: {
  label: string
  className: string
  strong?: boolean
  children: React.ReactNode
}) {
  return (
    <div className={className}>
      <div className="text-caption whitespace-nowrap text-ink-2">{label}</div>
      <div className={`tabular-nums ${strong ? 'text-body font-semibold' : 'text-small'}`}>{children}</div>
    </div>
  )
}

const NOWRAP = 'whitespace-nowrap'

/** Day and clock stay whole words, so a narrow cell breaks between them. */
function Moment({ day, clock }: { day: string; clock: string }) {
  return (
    <>
      <span className={NOWRAP}>{day}</span> <span className={NOWRAP}>{clock}</span>
    </>
  )
}

function splitWhen(text: string): [string, string] {
  const space = text.indexOf(' ')
  return [text.slice(0, space), text.slice(space + 1)]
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
  const [arrivalDay, arrivalClock] = splitWhen(formatWhen(route.arrival_utc, route.arrival_timezone))
  const arrival = { day: arrivalDay, clock: arrivalClock }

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
          <span
            className="line-clamp-2 min-w-0 flex-1 text-title font-semibold break-words"
            title={route.name}
          >
            {route.name}
          </span>
          {route.is_recommended ? (
            <span className="shrink-0 pt-0.5 text-small font-medium">Recommended</span>
          ) : null}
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
        <div className="flex flex-wrap gap-x-2 gap-y-1 [&>*]:shrink-0">
          <Cell strong label="No Travel" className="min-w-[3.3rem]">
            {milesText(miles.no_travel)} mi
          </Cell>
          <Cell strong label="Severe" className="min-w-[2.9rem]">
            {milesText(miles.severe)} mi
          </Cell>
          <Cell strong label="High" className="min-w-[2.9rem]">
            {milesText(miles.high)} mi
          </Cell>
          <Cell strong label="Trip time" className="min-w-[4.1rem]">
            <span className={NOWRAP}>{formatDuration(route.trip_time_s)}</span>
          </Cell>
          <Cell strong label="Arrival" className="min-w-24 flex-1">
            <Moment {...arrival} />
          </Cell>
        </div>
        <div className="flex flex-wrap gap-x-2 gap-y-1 [&>*]:shrink-0">
          <Cell label="Avg risk" className="min-w-[3.4rem]">
            <span className={NOWRAP}>{formatNumber(summary.average_risk, 3)} / 4</span>
          </Cell>
          <Cell label="Drive time" className="min-w-[3.75rem]">
            <span className={NOWRAP}>{formatDuration(route.drive_time_s)}</span>
          </Cell>
          <Cell label="Distance" className="min-w-[3.3rem]">
            <span className={NOWRAP}>{milesText(route.distance_miles)} mi</span>
          </Cell>
          <Cell label="First High or worse" className="min-w-28 flex-1">
            {firstHigh ? (
              <Moment
                day={`Mile ${Math.round(firstHigh.mile).toString()},`}
                clock={formatWeekdayClock(firstHigh.eta_utc, firstHigh.timezone)}
              />
            ) : (
              'None'
            )}
          </Cell>
        </div>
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
