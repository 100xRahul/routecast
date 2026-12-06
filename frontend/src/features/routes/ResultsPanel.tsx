import type { PlanResponse } from '../../api/types'
import { CheckpointList } from './CheckpointList'
import { Recommendation } from './Recommendation'
import { RiskProfileStrip } from './RiskProfileStrip'
import { RouteCard } from './RouteCard'

interface Props {
  plan: PlanResponse
  selectedRouteId: string
  hoveredCheckpoint: number | null
  onSelectRoute: (id: string) => void
  onHoverRoute: (id: string | null) => void
  onHoverCheckpoint: (index: number | null) => void
  onFocusCheckpoint: (index: number) => void
}

export function ResultsPanel({
  plan,
  selectedRouteId,
  hoveredCheckpoint,
  onSelectRoute,
  onHoverRoute,
  onHoverCheckpoint,
  onFocusCheckpoint,
}: Props) {
  const selected = plan.routes.find((route) => route.id === selectedRouteId)
  return (
    <div className="space-y-4">
      <Recommendation plan={plan} />
      <ul className="space-y-2.5" aria-label="Routes">
        {plan.routes.map((route) => (
          <li key={route.id}>
            <RouteCard
              route={route}
              selected={route.id === selectedRouteId}
              onSelect={onSelectRoute}
              onHover={onHoverRoute}
            />
          </li>
        ))}
      </ul>
      {selected ? (
        <section aria-label={`Route ${selected.id} detail`} className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Route {selected.id} risk profile · {selected.checkpoints.length} checkpoints
          </h2>
          <RiskProfileStrip
            route={selected}
            hoveredCheckpoint={hoveredCheckpoint}
            onHover={onHoverCheckpoint}
          />
          <CheckpointList
            checkpoints={selected.checkpoints}
            highlighted={hoveredCheckpoint}
            onFocusCheckpoint={onFocusCheckpoint}
          />
        </section>
      ) : null}
    </div>
  )
}
