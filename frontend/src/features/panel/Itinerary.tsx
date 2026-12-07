import { useMemo, useState } from 'react'

import type { Route } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { itineraryRows } from '../../lib/itineraryRows'
import { shortPlace } from '../../lib/place'
import { buildItinerary, type Stretch } from '../../lib/stretches'
import { formatWhen } from '../../lib/time'
import type { Inspection } from '../trip/inspection'
import { DayHeader, EndRow, StopRow } from './ItineraryRows'
import { StretchRow } from './StretchRow'

interface Props {
  route: Route
  originLabel: string
  destinationLabel: string
  originZone: string
  hoveredCheckpoint: number | null
  inspection: Inspection | null
  onHoverCheckpoint: (index: number | null) => void
  onHoverStretch: (stretch: Stretch | null) => void
  onInspect: (inspection: Inspection) => void
}

const HIGH_INDEX = 2

// Two rows of one stretch can share a first checkpoint, but never a start mile.
const stretchKey = (stretch: Stretch) => stretch.startMile

export function Itinerary({
  route,
  originLabel,
  destinationLabel,
  originZone,
  hoveredCheckpoint,
  inspection,
  onHoverCheckpoint,
  onHoverStretch,
  onInspect,
}: Props) {
  const [showAll, setShowAll] = useState(false)
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set())
  const items = useMemo(() => buildItinerary(route), [route])
  const inspectedIndex = inspection?.kind === 'checkpoint' ? inspection.index : null
  const zonesDiffer = originZone !== route.arrival_timezone

  const stretches = items.filter((item) => item.kind === 'stretch')
  const hazards = stretches.filter((item) => item.levelIndex >= HIGH_INDEX)
  const filtering = hazards.length > 0 && !showAll

  const toggle = (key: number) => {
    setOpened((current) => {
      const next = new Set(current)
      if (!next.delete(key)) {
        next.add(key)
      }
      return next
    })
  }

  const rows = itineraryRows(items, {
    departureIso: route.departure_utc,
    originZone,
    onlyHighOrWorse: filtering,
    inspectedIndex,
  })

  return (
    <section aria-labelledby="itinerary-title" className="border-t border-line px-4 py-4">
      <h2 id="itinerary-title" className="section-label">
        Itinerary for Route {route.id}
      </h2>
      {hazards.length > 0 ? (
        <div className="mb-1 flex min-h-11 flex-wrap items-center justify-between gap-x-3">
          <p className="text-small text-ink-2 tabular-nums" aria-live="polite">
            {filtering
              ? `${hazards.length.toString()} of ${stretches.length.toString()} stretches are High or worse`
              : `All ${stretches.length.toString()} stretches`}
          </p>
          <Button
            variant="secondary"
            onPress={() => {
              setShowAll(!showAll)
            }}
          >
            {filtering ? 'Show all stretches' : 'Show High or worse only'}
          </Button>
        </div>
      ) : null}
      <ol>
        <EndRow
          label="Depart"
          time={formatWhen(route.departure_utc, originZone, { withOffset: zonesDiffer })}
          place={shortPlace(originLabel)}
        />
        {rows.map((row) => {
          if (row.kind === 'day') {
            return <DayHeader key={row.key}>{row.label}</DayHeader>
          }
          const { item } = row
          if (item.kind === 'stop') {
            return (
              <StopRow
                key={`stop-${item.index.toString()}`}
                stop={item.stop}
                index={item.index}
                active={inspection?.kind === 'stop' && inspection.index === item.index}
                referenceZone={originZone}
                onInspect={(index) => {
                  onInspect({ kind: 'stop', index })
                }}
              />
            )
          }
          const key = stretchKey(item)
          return (
            <StretchRow
              key={key}
              stretch={item}
              open={opened.has(key) || row.containsInspected}
              highlighted={item.listed.some((checkpoint) => checkpoint.index === hoveredCheckpoint)}
              hoverStretch={onHoverStretch}
              hoverCheckpoint={onHoverCheckpoint}
              hoveredCheckpoint={hoveredCheckpoint}
              inspectedIndex={inspectedIndex}
              originZone={originZone}
              onToggle={() => {
                toggle(key)
              }}
              onInspect={(index) => {
                onInspect({ kind: 'checkpoint', index })
              }}
            />
          )
        })}
        <EndRow
          last
          label="Arrive"
          time={formatWhen(route.arrival_utc, route.arrival_timezone, { withZone: zonesDiffer })}
          place={shortPlace(destinationLabel)}
        />
      </ol>
    </section>
  )
}
