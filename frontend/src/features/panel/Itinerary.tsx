import { useMemo, useState } from 'react'

import type { Route } from '../../api/types'
import { Toggle } from '../../components/ui/Toggle'
import { shortPlace } from '../../lib/place'
import { buildItinerary, type Stretch } from '../../lib/stretches'
import { formatWhen } from '../../lib/time'
import type { Inspection } from '../trip/inspection'
import { EndRow, StopRow, StretchRow } from './ItineraryRows'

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

const stretchKey = (stretch: Stretch) => stretch.checkpoints[0]?.index ?? 0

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
  const [highOnly, setHighOnly] = useState(false)
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set())
  const items = useMemo(() => buildItinerary(route), [route])
  const inspectedIndex = inspection?.kind === 'checkpoint' ? inspection.index : null
  const zonesDiffer = originZone !== route.arrival_timezone
  const hover = { onCheckpoint: onHoverCheckpoint, onStretch: onHoverStretch }

  const toggle = (key: number) => {
    setOpened((current) => {
      const next = new Set(current)
      if (!next.delete(key)) {
        next.add(key)
      }
      return next
    })
  }

  return (
    <section aria-labelledby="itinerary-title" className="border-t border-line px-4 py-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="itinerary-title" className="text-title font-semibold">
          Itinerary for Route {route.id}
        </h2>
        <Toggle isSelected={highOnly} onChange={setHighOnly} compact>
          High or worse only
        </Toggle>
      </div>
      <ol>
        <EndRow
          label="Depart"
          time={formatWhen(route.departure_utc, originZone, { withOffset: zonesDiffer })}
          place={shortPlace(originLabel)}
        />
        {items.map((item) => {
          if (item.kind === 'stop') {
            const active = inspection?.kind === 'stop' && inspection.index === item.index
            return (
              <StopRow
                key={`stop-${item.index.toString()}`}
                stop={item.stop}
                index={item.index}
                active={active}
                onInspect={(index) => {
                  onInspect({ kind: 'stop', index })
                }}
              />
            )
          }
          if (highOnly && item.levelIndex < 2) {
            return null
          }
          const key = stretchKey(item)
          const containsInspected = item.checkpoints.some((cp) => cp.index === inspectedIndex)
          return (
            <StretchRow
              key={key}
              stretch={item}
              open={opened.has(key) || containsInspected}
              highlighted={item.checkpoints.some((cp) => cp.index === hoveredCheckpoint)}
              hover={hover}
              hoveredCheckpoint={hoveredCheckpoint}
              inspectedIndex={inspectedIndex}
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
          time={formatWhen(route.arrival_utc, route.arrival_timezone)}
          place={shortPlace(destinationLabel)}
        />
      </ol>
    </section>
  )
}
