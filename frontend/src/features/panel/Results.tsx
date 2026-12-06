import type { Ref } from 'react'
import { useEffect } from 'react'

import type { PlanResponse, Route } from '../../api/types'
import { InlineDetail } from '../detail/InlineDetail'
import type { useInspection } from '../trip/useInspection'
import type { useTrip } from '../trip/useTrip'
import { Comparison } from './Comparison'
import { DepartureComparison } from './DepartureComparison'
import { Itinerary } from './Itinerary'
import { StaleNotice } from './StaleNotice'
import { VerdictCore, VerdictMore } from './Verdict'

type Trip = ReturnType<typeof useTrip>
type Inspect = ReturnType<typeof useInspection>

interface Props {
  trip: Trip
  inspect: Inspect
  comparisonRef: Ref<HTMLElement>
  phone: boolean
  plan: PlanResponse
  route: Route
  onChangeDeparture: () => void
  onCompare: () => void
  onChoose: (routeId: string, checkpointIndex: number) => void
}

/** After a keyboard submit, moves focus to the verdict once the results exist. */
function useFocusResults({ focusResults, clearFocusRequest }: Trip) {
  useEffect(() => {
    if (focusResults) {
      document.getElementById('verdict-title')?.focus()
      clearFocusRequest()
    }
  }, [focusResults, clearFocusRequest])
}

export function Results({
  plan,
  route,
  trip,
  inspect,
  comparisonRef,
  phone,
  onChangeDeparture,
  onCompare,
  onChoose,
}: Props) {
  const winner = plan.routes.find((candidate) => candidate.id === plan.recommendation.route_id) ?? route
  const detailOpen = phone && inspect.inspection !== null
  useFocusResults(trip)
  return (
    <>
      {trip.stale ? <StaleNotice /> : null}
      <VerdictCore
        plan={plan}
        route={winner}
        onChangeDeparture={onChangeDeparture}
        onCompare={onCompare}
        onInspect={(index) => {
          onChoose(winner.id, index)
        }}
      />
      <VerdictMore plan={plan} />
      {trip.previous ? <DepartureComparison plan={plan} route={winner} previous={trip.previous} /> : null}
      <Comparison
        sectionRef={comparisonRef}
        plan={plan}
        selectedRouteId={route.id}
        hoveredCheckpoint={inspect.hoveredCheckpoint}
        onSelect={trip.setSelectedRouteId}
        onHover={inspect.setHoveredRouteId}
        onPoint={(routeId, index) => {
          if (routeId === route.id) {
            inspect.setHoveredCheckpoint(index)
          }
        }}
        onChoose={onChoose}
      />
      {detailOpen && inspect.inspection ? (
        <InlineDetail
          plan={plan}
          route={route}
          inspection={inspect.inspection}
          onBack={inspect.clearInspection}
        />
      ) : null}
      <div hidden={detailOpen}>
        <Itinerary
          key={route.id}
          route={route}
          originLabel={plan.inputs.origin.label}
          destinationLabel={plan.inputs.destination.label}
          originZone={plan.inputs.origin.timezone}
          hoveredCheckpoint={inspect.hoveredCheckpoint}
          inspection={inspect.inspection}
          onHoverCheckpoint={inspect.setHoveredCheckpoint}
          onHoverStretch={(stretch) => {
            inspect.setHoveredSpan(stretch && { startMile: stretch.startMile, endMile: stretch.endMile })
          }}
          onInspect={inspect.setInspection}
        />
      </div>
    </>
  )
}
