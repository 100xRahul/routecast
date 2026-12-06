import { type Ref, useEffect } from 'react'

import type { PlanResponse, Route } from '../../api/types'
import { ThemeToggle } from '../../components/ThemeToggle'
import { Button } from '../../components/ui/Button'
import { formatWhen } from '../../lib/time'
import { InlineDetail } from '../detail/InlineDetail'
import { describeProblem } from '../trip/errors'
import type { useInspection } from '../trip/useInspection'
import type { useTrip } from '../trip/useTrip'
import { TripForm } from '../trip-form/TripForm'
import { toPlanRequest } from '../trip-form/validation'
import { Comparison } from './Comparison'
import { DepartureComparison } from './DepartureComparison'
import { EmptyState } from './EmptyState'
import { Itinerary } from './Itinerary'
import { PlanningStatus } from './PlanningStatus'
import { PlanProblem } from './PlanProblem'
import { StaleNotice } from './StaleNotice'
import { TripSummary } from './TripSummary'
import { VerdictCore, VerdictMore } from './Verdict'

type Trip = ReturnType<typeof useTrip>
type Inspect = ReturnType<typeof useInspection>

interface Props {
  trip: Trip
  inspect: Inspect
  comparisonRef: Ref<HTMLElement>
  phone: boolean
  /** On the half-height phone sheet the verdict stays in view while the rest scrolls. */
  pinned: boolean
  departureFocus: boolean
  onDepartureFocused: () => void
  onChangeDeparture: () => void
  onCompare: () => void
  onChoose: (routeId: string, checkpointIndex: number) => void
  onFillExample?: () => void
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

/** After a keyboard submit, moves focus to the verdict once the results exist. */
function useFocusResults({ focusResults, clearFocusRequest }: Trip) {
  useEffect(() => {
    if (focusResults) {
      document.getElementById('verdict-title')?.focus()
      clearFocusRequest()
    }
  }, [focusResults, clearFocusRequest])
}

function Results({
  plan,
  route,
  trip,
  inspect,
  comparisonRef,
  phone,
  pinned,
  onChangeDeparture,
  onCompare,
  onChoose,
}: Props & { plan: PlanResponse; route: Route }) {
  const winner = plan.routes.find((candidate) => candidate.id === plan.recommendation.route_id) ?? route
  const detailOpen = phone && inspect.inspection !== null
  useFocusResults(trip)
  return (
    <>
      {trip.stale ? <StaleNotice /> : null}
      <div className={pinned ? 'sticky top-0 z-10 bg-surface' : undefined}>
        <VerdictCore
          plan={plan}
          route={winner}
          onChangeDeparture={onChangeDeparture}
          onCompare={onCompare}
          onInspect={(index) => {
            onChoose(winner.id, index)
          }}
        />
      </div>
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

function RestoreOffer({
  generatedAt,
  zone,
  onRestore,
  onDismiss,
}: {
  generatedAt: string
  zone: string
  onRestore: () => void
  onDismiss: () => void
}) {
  return (
    <section aria-label="Earlier plan" className="mx-4 mb-4 flex flex-wrap items-center gap-2">
      <Button onPress={onRestore}>Restore plan generated {formatWhen(generatedAt, zone)}</Button>
      <Button variant="quiet" onPress={onDismiss}>
        Dismiss
      </Button>
    </section>
  )
}

function Intro({ trip, onFillExample }: Pick<Props, 'trip' | 'onFillExample'>) {
  return trip.plan || trip.planning || trip.error ? null : <EmptyState onFillExample={onFillExample} />
}

function Status({ trip }: Pick<Props, 'trip'>) {
  if (trip.cancelled && !trip.planning) {
    return <p className="border-t border-line px-4 py-2 text-body text-ink-2">Planning cancelled</p>
  }
  if (trip.planning && !trip.updating) {
    return <PlanningStatus onCancel={trip.cancel} />
  }
  if (trip.error && !trip.planning) {
    return <PlanProblem problem={describeProblem(trip.error)} onRetry={trip.retry} />
  }
  return null
}

function announcement(trip: Trip): string {
  if (trip.planning) {
    return trip.updating ? 'Updating the forecast.' : 'Planning truck routes.'
  }
  if (trip.error) {
    return `${describeProblem(trip.error).title}. ${describeProblem(trip.error).message}`
  }
  if (trip.cancelled) {
    return 'Planning cancelled.'
  }
  return trip.plan && !trip.stale ? 'Results ready.' : ''
}

function PanelHeader() {
  return (
    <header className="flex items-center justify-between gap-3 px-4 py-3">
      <h1 className="text-title font-semibold">RouteCast</h1>
      <div className="flex items-center gap-2">
        <span className="text-small text-ink-2">Theme</span>
        <ThemeToggle />
      </div>
    </header>
  )
}

function TripSection({
  trip,
  departureFocus,
  onDepartureFocused,
}: Pick<Props, 'trip' | 'departureFocus' | 'onDepartureFocused'>) {
  const { plan } = trip
  return (
    <>
      {plan ? (
        <TripSummary
          inputs={plan.inputs}
          editing={trip.editing}
          onToggleEdit={() => {
            trip.setEditing(!trip.editing)
          }}
          shareRequest={toPlanRequest(trip.values)}
        />
      ) : null}
      {trip.editing || !plan ? (
        <div className="px-4 pb-4">
          <TripForm
            values={trip.values}
            onChange={trip.setValues}
            onSubmit={(request, keyboard) => {
              trip.submit(request, { keyboard })
            }}
            serverErrors={trip.fieldErrors}
            departureFocus={departureFocus}
            onDepartureFocused={onDepartureFocused}
          />
        </div>
      ) : null}
    </>
  )
}

export function Panel(props: Props) {
  const { trip } = props
  const { plan, planning } = trip
  const route = plan?.routes.find((r) => r.id === trip.selectedRouteId)
  const headerAtEnd = props.phone && plan !== null

  return (
    <div className="pb-6">
      {headerAtEnd ? null : <PanelHeader />}
      <p role="status" className="sr-only">
        {announcement(trip)}
      </p>
      {trip.offer?.plan ? (
        <RestoreOffer
          generatedAt={trip.offer.plan.meta.generated_at}
          zone={trip.offer.plan.inputs.origin.timezone}
          onRestore={trip.restoreOffer}
          onDismiss={trip.dismissOffer}
        />
      ) : null}
      <Intro trip={trip} onFillExample={props.onFillExample} />
      <TripSection
        trip={trip}
        departureFocus={props.departureFocus}
        onDepartureFocused={props.onDepartureFocused}
      />
      <Status trip={trip} />
      {plan && route && (!planning || trip.updating) ? (
        <Results {...props} plan={plan} route={route} />
      ) : null}
      {headerAtEnd ? <PanelHeader /> : null}
      <Attribution />
    </div>
  )
}
