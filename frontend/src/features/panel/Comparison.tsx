import type { Ref } from 'react'
import { RadioGroup } from 'react-aria-components'

import type { PlanResponse } from '../../api/types'
import { InfoPopover } from '../../components/ui/InfoPopover'
import { RouteRow } from './RouteRow'

interface Props {
  plan: PlanResponse
  selectedRouteId: string
  highlightedCheckpoint: number | null
  onSelect: (routeId: string) => void
  onHover: (routeId: string | null) => void
  onPoint: (routeId: string, index: number | null) => void
  onChoose: (routeId: string, index: number) => void
  sectionRef: Ref<HTMLElement>
}

export function Comparison({
  plan,
  selectedRouteId,
  highlightedCheckpoint,
  onSelect,
  onHover,
  onPoint,
  onChoose,
  sectionRef,
}: Props) {
  const routes = [...plan.routes].sort((a, b) => a.rank - b.rank)
  const details = new Map(plan.recommendation.comparisons.map((c) => [c.route_id, c.detail]))
  const { routes_returned } = plan.meta

  return (
    <section ref={sectionRef} aria-labelledby="routes-title" className="border-t border-line">
      <div className="px-4 pt-3 pb-1 lg:pt-2">
        <div className="flex items-center gap-1">
          <h2 id="routes-title" className="section-label">
            Routes
          </h2>
          {routes.length > 1 ? (
            <InfoPopover label="How routes are ranked">
              Ranked by No Travel, Severe and High miles, then average risk, then trip time.
            </InfoPopover>
          ) : null}
        </div>
        {routes_returned === 1 ? (
          <p className="mt-1 text-small">
            Only 1 truck route found. No alternatives were returned, so there is nothing to compare.
          </p>
        ) : null}
        {routes_returned === 2 ? (
          <p className="mt-1 text-small">Only 2 distinct truck routes found.</p>
        ) : null}
      </div>
      <RadioGroup
        aria-label="Routes, best first"
        value={selectedRouteId}
        onChange={onSelect}
        className="divide-y divide-line border-t border-line"
      >
        {routes.map((route) => (
          <RouteRow
            key={route.id}
            route={route}
            detail={details.get(route.id)}
            selected={route.id === selectedRouteId}
            highlightedCheckpoint={highlightedCheckpoint}
            onHover={onHover}
            onPoint={onPoint}
            onChoose={onChoose}
          />
        ))}
      </RadioGroup>
    </section>
  )
}
