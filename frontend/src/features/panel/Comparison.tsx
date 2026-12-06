import type { Ref } from 'react'
import { ListBox } from 'react-aria-components'

import type { PlanResponse } from '../../api/types'
import { RouteRow } from './RouteRow'

interface Props {
  plan: PlanResponse
  selectedRouteId: string
  onSelect: (routeId: string) => void
  onHover: (routeId: string | null) => void
  sectionRef: Ref<HTMLElement>
}

export function Comparison({ plan, selectedRouteId, onSelect, onHover, sectionRef }: Props) {
  const routes = [...plan.routes].sort((a, b) => a.rank - b.rank)
  const details = new Map(plan.recommendation.comparisons.map((c) => [c.route_id, c.detail]))
  const { routes_requested, routes_returned } = plan.meta

  return (
    <section ref={sectionRef} aria-labelledby="routes-title" className="scroll-mt-2 border-t border-line">
      <div className="px-4 pt-4 pb-2">
        <h2 id="routes-title" className="text-title font-semibold">
          Routes
        </h2>
        <p className="text-small text-ink-2">
          Ranked by No Travel, Severe and High miles, then average risk, then trip time.
        </p>
        {routes_returned < routes_requested ? (
          <p className="mt-1 text-small text-ink">
            Only {routes_returned.toString()} distinct truck {routes_returned === 1 ? 'route' : 'routes'}{' '}
            found.
          </p>
        ) : null}
      </div>
      <ListBox
        aria-label="Routes, best first"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[selectedRouteId]}
        onSelectionChange={(keys) => {
          const [key] = keys
          if (typeof key === 'string') {
            onSelect(key)
          }
        }}
        className="divide-y divide-line border-t border-line"
      >
        {routes.map((route) => (
          <RouteRow key={route.id} route={route} detail={details.get(route.id)} onHover={onHover} />
        ))}
      </ListBox>
    </section>
  )
}
