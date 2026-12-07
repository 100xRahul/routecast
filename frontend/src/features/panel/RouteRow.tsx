import { ChevronDown } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { RadioButton, RadioField, Text } from 'react-aria-components'

import type { Route } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { LevelChip } from '../../components/ui/LevelChip'
import { formatDuration, formatNumber, milesText } from '../../lib/format'
import { LEVEL_LABEL } from '../../lib/risk'
import { firstAtOrAbove } from '../../lib/stretches'
import { formatWeekdayClock } from '../../lib/time'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { RiskStrip } from './RiskStrip'

interface Props {
  route: Route
  referenceZone: string
  detail: string | undefined
  selected: boolean
  highlightedCheckpoint: number | null
  onHover: (routeId: string | null) => void
  onPoint: (routeId: string, index: number | null) => void
  onChoose: (routeId: string, index: number) => void
}

const FLAGS: [keyof Route['flags'], string][] = [
  ['has_toll', 'Toll roads'],
  ['has_highway', 'Highways'],
  ['has_ferry', 'Ferry'],
]

/** A value is one unbreakable unit: a cell that cannot fit moves to the next line whole, never mid-number. */
function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="block whitespace-nowrap">
      <span className="block text-caption text-ink-2">{label}</span>
      <span className="block text-body font-semibold tabular-nums">{children}</span>
    </span>
  )
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span>
      <span className="text-ink-2">{label}</span> <span className="tabular-nums">{children}</span>
    </span>
  )
}

export function RouteRow({
  route,
  referenceZone,
  detail,
  selected,
  highlightedCheckpoint,
  onHover,
  onPoint,
  onChoose,
}: Props) {
  const { risk_summary: summary } = route
  const miles = summary.miles_by_level
  const firstHigh = firstAtOrAbove(route, 2)
  const spokenName = [
    `Route ${route.id}`,
    route.name,
    route.is_recommended ? 'recommended' : null,
    `maximum ${LEVEL_LABEL[summary.max_level]}`,
  ]
    .filter(Boolean)
    .join(', ')
  const flags = FLAGS.filter(([key]) => route.flags[key]).map(([, label]) => label)
  const compact = useMediaQuery('(max-width: 1023px)')
  const [open, setOpen] = useState(false)
  const detailsId = useId()

  return (
    <RadioField
      value={route.id}
      className="@container relative space-y-0.5 px-3 py-1.5 hover:bg-hover lg:px-4 lg:py-1 data-[selected]:bg-hover data-[selected]:shadow-[inset_3px_0_0_var(--ink)]"
    >
      <RadioButton
        onHoverStart={() => {
          onHover(route.id)
        }}
        onHoverEnd={() => {
          onHover(null)
        }}
        // The label's box stretches over the whole row so it all selects, while the strip stays above it.
        className="group flex cursor-pointer flex-wrap items-start gap-x-2 gap-y-0.5 outline-none after:absolute after:inset-0 focus-ring:after:outline-2 focus-ring:after:-outline-offset-2 focus-ring:after:outline-focus"
      >
        <span
          aria-hidden="true"
          className="flex size-6 shrink-0 items-center justify-center rounded-full bg-inverse text-small font-semibold text-on-inverse"
        >
          {route.id}
        </span>
        <span className="sr-only">{spokenName}</span>
        <span
          aria-hidden="true"
          className="min-w-24 flex-1 truncate text-title font-semibold group-data-[focus-visible]:break-words group-data-[focus-visible]:whitespace-normal"
          title={route.name}
        >
          {route.name}
        </span>
        {route.is_recommended ? (
          <span aria-hidden="true" className="shrink-0 pt-0.5 text-small font-medium">
            Recommended
          </span>
        ) : null}
        <span aria-hidden="true">
          <LevelChip level={summary.max_level} />
        </span>
      </RadioButton>
      <div className="relative z-10">
        <RiskStrip
          route={route}
          externalIndex={selected ? highlightedCheckpoint : null}
          onPoint={(index) => {
            onPoint(route.id, index)
          }}
          onChoose={(index) => {
            onChoose(route.id, index)
          }}
        />
      </div>
      <Text slot="description" elementType="div">
        <span className="grid grid-cols-2 gap-x-2 gap-y-0.5 @min-[16rem]:grid-cols-4 lg:flex lg:flex-wrap lg:gap-x-3">
          <Cell label="No Travel">{milesText(miles.no_travel)} mi</Cell>
          <Cell label="Severe">{milesText(miles.severe)} mi</Cell>
          <Cell label="High">{milesText(miles.high)} mi</Cell>
          <Cell label="Trip time">{formatDuration(route.trip_time_s)}</Cell>
          <span className="col-span-full flex flex-wrap items-baseline gap-x-2 lg:block">
            <span className="text-caption text-ink-2 lg:block">Arrival</span>
            <span className="text-body font-semibold tabular-nums lg:block">
              {formatWeekdayClock(route.arrival_utc, route.arrival_timezone, {
                withZone: route.arrival_timezone !== referenceZone,
              })}
            </span>
          </span>
        </span>
        {compact ? (
          <span className="relative z-10 block">
            <Button
              variant="quiet"
              size="text"
              aria-expanded={open}
              aria-controls={detailsId}
              className="-my-2 min-h-11 w-full justify-start px-0"
              onPress={() => {
                setOpen(!open)
              }}
            >
              Route details
              <ChevronDown
                size={16}
                strokeWidth={1.5}
                aria-hidden="true"
                className={open ? 'rotate-180' : undefined}
              />
            </Button>
          </span>
        ) : null}
        {!compact || open ? (
          <span id={detailsId} className="flex flex-wrap items-center gap-x-3 text-caption">
            <Detail label="Avg risk">{formatNumber(summary.average_risk, 3)} / 4</Detail>
            <Detail label="Drive time">{formatDuration(route.drive_time_s)}</Detail>
            <Detail label="Distance">{milesText(route.distance_miles)} mi</Detail>
            <Detail label="First High or worse">
              {firstHigh
                ? `mile ${formatNumber(firstHigh.mile, 1)}, ${formatWeekdayClock(
                    firstHigh.eta_utc,
                    firstHigh.timezone,
                    {
                      withZone: firstHigh.timezone !== referenceZone,
                    },
                  )}`
                : 'None'}
            </Detail>
            {flags.map((flag) => (
              <span
                key={flag}
                className="rounded-control border border-line px-1.5 text-caption whitespace-nowrap"
              >
                {flag}
              </span>
            ))}
          </span>
        ) : null}
        {detail ? <span className="block text-small">{detail}</span> : null}
      </Text>
    </RadioField>
  )
}
