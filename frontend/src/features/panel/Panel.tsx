import type { Ref } from 'react'

import type { PlanResponse, Route } from '../../api/types'
import { ThemeToggle } from '../../components/ThemeToggle'
import { describeProblem } from '../trip/errors'
import type { useInspection } from '../trip/useInspection'
import type { useTrip } from '../trip/useTrip'
import type { ExampleTrip } from '../trip-form/exampleTrips'
import { TripForm } from '../trip-form/TripForm'
import { toPlanRequest } from '../trip-form/validation'
import { Comparison } from './Comparison'
import { EmptyState } from './EmptyState'
import { ForecastBasis } from './ForecastBasis'
import { Itinerary } from './Itinerary'
import { PlanningStatus } from './PlanningStatus'
import { PlanProblem } from './PlanProblem'
import { StaleNotice } from './StaleNotice'
import { TripSummary } from './TripSummary'
import { Verdict } from './Verdict'

type Trip = ReturnType<typeof useTrip>
type Inspect = ReturnType<typeof useInspection>

interface Props {
  trip: Trip
  inspect: Inspect
  comparisonRef: Ref<HTMLElement>
  departureFocus: boolean
  onDepartureFocused: () => void
  onChangeDeparture: () => void
  onCompare: () => void
  onExample: (trip: ExampleTrip) => void
}

function Attribution() {
  const link = 'underline underline-offset-2 hover:text-ink'
  return (
    <footer className="border-t border-line px-4 py-3 text-caption text-ink-3">
      Map data from{' '}
      <a className={link} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        OpenStreetMap
      </a>{' '}
      contributors. Basemap by{' '}
      <a className={link} href="https://openfreemap.org" target="_blank" rel="noreferrer">
        OpenFreeMap
      </a>
      . Routing by{' '}
      <a className={link} href="https://valhalla.github.io/valhalla/" target="_blank" rel="noreferrer">
        Valhalla
      </a>
      . Weather by{' '}
      <a className={link} href="https://open-meteo.com/" target="_blank" rel="noreferrer">
        Open-Meteo
      </a>
      .
    </footer>
  )
}

function Results({
  plan,
  route,
  trip,
  inspect,
  comparisonRef,
  ...props
}: Props & { plan: PlanResponse; route: Route }) {
  return (
    <>
      {trip.stale ? <StaleNotice /> : null}
      <Verdict
        plan={plan}
        previous={trip.previous}
        onChangeDeparture={props.onChangeDeparture}
        onCompare={props.onCompare}
        onInspect={(index) => {
          inspect.setInspection({ kind: 'checkpoint', index })
        }}
      />
      <Comparison
        sectionRef={comparisonRef}
        plan={plan}
        selectedRouteId={route.id}
        onSelect={trip.setSelectedRouteId}
        onHover={inspect.setHoveredRouteId}
      />
      <Itinerary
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
      <ForecastBasis plan={plan} />
    </>
  )
}

function Status({ trip, onExample }: Props) {
  if (trip.planning) {
    return <PlanningStatus onCancel={trip.cancel} />
  }
  if (trip.error) {
    return <PlanProblem problem={describeProblem(trip.error)} onRetry={trip.retry} />
  }
  return trip.plan ? null : <EmptyState onPick={onExample} />
}

export function Panel(props: Props) {
  const { trip } = props
  const { plan, planning } = trip
  const route = plan?.routes.find((r) => r.id === trip.selectedRouteId)
  const showForm = trip.editing || !plan

  return (
    <div className="pb-6">
      <header className="flex items-center justify-between px-4 pb-3">
        <h1 className="text-title font-semibold">RouteCast</h1>
        <ThemeToggle />
      </header>
      {plan ? (
        <TripSummary
          inputs={plan.inputs}
          generatedAt={plan.meta.generated_at}
          editing={trip.editing}
          onToggleEdit={() => {
            trip.setEditing(!trip.editing)
          }}
          shareRequest={toPlanRequest(trip.values)}
        />
      ) : null}
      {showForm ? (
        <div className="px-4 pb-4">
          <TripForm
            values={trip.values}
            onChange={trip.setValues}
            onSubmit={trip.submit}
            serverErrors={trip.fieldErrors}
            pending={planning}
            departureFocus={props.departureFocus}
            onDepartureFocused={props.onDepartureFocused}
          />
        </div>
      ) : null}
      <Status {...props} />
      {plan && route && !planning ? <Results {...props} plan={plan} route={route} /> : null}
      <Attribution />
    </div>
  )
}
