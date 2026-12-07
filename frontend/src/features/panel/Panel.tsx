import { lazy, type ReactNode, Suspense } from 'react'

import { ThemeMenu } from '../../components/ThemeMenu'
import { Button } from '../../components/ui/Button'
import { formatWhen } from '../../lib/time'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { describeProblem } from '../trip/errors'
import type { useInspection } from '../trip/useInspection'
import type { useTrip } from '../trip/useTrip'
import { TripForm } from '../trip-form/TripForm'
import { toPlanRequest } from '../trip-form/validation'
import { EmptyState } from './EmptyState'
import { PlanningStatus } from './PlanningStatus'
import { PlanProblem } from './PlanProblem'
import { TripSummary } from './TripSummary'

const Results = lazy(() => import('./Results').then((module) => ({ default: module.Results })))

type Trip = ReturnType<typeof useTrip>
type Inspect = ReturnType<typeof useInspection>

interface Props {
  trip: Trip
  inspect: Inspect
  comparisonRef: (element: HTMLElement | null) => void
  phone: boolean
  /** On phones the forecast basis ends the scrolling content; wide layouts pin it under the panel. */
  strip: ReactNode
  departureFocus: boolean
  onDepartureFocused: () => void
  onChangeDeparture: () => void
  onSelectRoute: (routeId: string) => void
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

function Intro({ trip, phone, onFillExample }: Pick<Props, 'trip' | 'phone' | 'onFillExample'>) {
  // A phone turned sideways is a side panel on a screen too short for the explanation and the first input.
  const short = useMediaQuery('(max-height: 499px)')
  return trip.plan || trip.planning || trip.error ? null : (
    <EmptyState compact={phone || short} onFillExample={onFillExample} />
  )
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
    // The visible error is itself an alert, so announcing it here as well would read it twice.
    return ''
  }
  if (trip.cancelled) {
    return 'Planning cancelled.'
  }
  return trip.plan && !trip.stale ? 'Results ready.' : ''
}

function PanelHeader() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-3 px-4">
      <h1 className="text-title font-semibold">RouteCast</h1>
      <ThemeMenu />
    </header>
  )
}

function TripSection({
  trip,
  phone,
  departureFocus,
  onDepartureFocused,
}: Pick<Props, 'trip' | 'phone' | 'departureFocus' | 'onDepartureFocused'>) {
  const { plan } = trip
  return (
    <>
      {plan ? (
        <TripSummary
          inputs={plan.inputs}
          generatedAt={phone ? plan.meta.generated_at : null}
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
            submitInline={!phone}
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
  const planOnPhone = props.phone && plan !== null

  return (
    <div className="pb-6">
      {planOnPhone ? null : <PanelHeader />}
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
      <Intro trip={trip} phone={props.phone} onFillExample={props.onFillExample} />
      <TripSection
        trip={trip}
        phone={props.phone}
        departureFocus={props.departureFocus}
        onDepartureFocused={props.onDepartureFocused}
      />
      <Status trip={trip} />
      {plan && route && (!planning || trip.updating) ? (
        <Suspense fallback={null}>
          <Results {...props} plan={plan} route={route} />
        </Suspense>
      ) : null}
      {planOnPhone ? props.strip : null}
      {planOnPhone ? <PanelHeader /> : null}
      <Attribution />
    </div>
  )
}
