import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react'

import type { PlanResponse, Route } from '../../api/types'
import { formatTimeOfDay, formatWeekday, localDay } from '../../lib/time'
import { InlineDetail } from '../detail/InlineDetail'
import { scrollParent, scrollToTop } from '../shell/scroll'
import type { PreviousDeparture } from '../trip/session'
import type { useInspection } from '../trip/useInspection'
import type { useTrip } from '../trip/useTrip'
import { Comparison } from './Comparison'
import { DEPARTURE_COMPARISON_ID, DepartureComparison } from './DepartureComparison'
import { Itinerary } from './Itinerary'
import { StaleNotice } from './StaleNotice'
import { Verdict } from './Verdict'

type Trip = ReturnType<typeof useTrip>
type Inspect = ReturnType<typeof useInspection>

interface Props {
  trip: Trip
  inspect: Inspect
  comparisonRef: (element: HTMLElement | null) => void
  phone: boolean
  plan: PlanResponse
  route: Route
  onChangeDeparture: () => void
  onSelectRoute: (routeId: string) => void
  onChoose: (routeId: string, checkpointIndex: number) => void
}

/** After a keyboard submit, moves focus to the verdict once the results exist. */
function useFocusResults({ focusResults, clearFocusRequest }: Trip) {
  useEffect(() => {
    if (focusResults) {
      document.getElementById('verdict-title')?.focus({ preventScroll: true })
      clearFocusRequest()
    }
  }, [focusResults, clearFocusRequest])
}

const FOCUS_ATTEMPTS = 6

/** The previous departure as origin time of day; the weekday comes with it only when it was another day. */
function departureLinkLabel(plan: PlanResponse, previous: PreviousDeparture): string {
  const zone = previous.timezone
  const ms = Date.parse(previous.departureUtc)
  const sameDay = localDay(previous.departureUtc, zone) === localDay(plan.inputs.departure_utc, zone)
  return `Compare with ${sameDay ? '' : `${formatWeekday(ms, zone)} `}${formatTimeOfDay(ms, zone)} departure`
}

function showDepartureComparison() {
  const section = document.getElementById(DEPARTURE_COMPARISON_ID)
  if (section) {
    scrollToTop(section)
    document.getElementById('departure-comparison-title')?.focus({ preventScroll: true })
  }
}

/** Back from a detail: the itinerary returns to where it was, and focus to the row that was open. */
function useReturnToItinerary(detailOpen: boolean, inspect: Inspect) {
  const itinerary = useRef<HTMLDivElement>(null)
  const scrolled = useRef(0)
  const wasOpen = useRef(detailOpen)
  const { inspection } = inspect

  useEffect(() => {
    const scroller = scrollParent(itinerary.current)
    if (!scroller || detailOpen) {
      return
    }
    const remember = () => {
      scrolled.current = scroller.scrollTop
    }
    scroller.addEventListener('scroll', remember, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', remember)
    }
  }, [detailOpen])

  useLayoutEffect(() => {
    const returned = wasOpen.current && !detailOpen
    wasOpen.current = detailOpen
    if (!returned || !inspection) {
      return
    }
    const scroller = scrollParent(itinerary.current)
    if (scroller) {
      scroller.scrollTop = scrolled.current
    }
    const selector =
      inspection.kind === 'checkpoint'
        ? `[data-checkpoint="${inspection.index.toString()}"]`
        : `[data-stop="${inspection.index.toString()}"]`
    let frame = 0
    let attempts = 0
    const focusRow = () => {
      const row = itinerary.current?.querySelector<HTMLElement>(selector)
      if (row) {
        row.focus({ preventScroll: true })
      } else if (attempts++ < FOCUS_ATTEMPTS) {
        frame = requestAnimationFrame(focusRow)
      }
    }
    focusRow()
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [detailOpen, inspection])

  return itinerary
}

export function Results({
  plan,
  route,
  trip,
  inspect,
  comparisonRef,
  phone,
  onChangeDeparture,
  onSelectRoute,
  onChoose,
}: Props) {
  const winner = plan.routes.find((candidate) => candidate.id === plan.recommendation.route_id) ?? route
  const detailOpen = inspect.detailOpen && inspect.inspection !== null
  const itinerary = useReturnToItinerary(detailOpen, inspect)
  useFocusResults(trip)
  const startAtTop = useEffectEvent(() => {
    // An open detail (restored after a rotation or reload) already scrolled itself into view, and this parent
    // effect runs after its child's, so resetting here would hide it.
    const scroller = scrollParent(itinerary.current)
    if (scroller && !detailOpen) {
      scroller.scrollTop = 0
    }
  })
  useLayoutEffect(() => {
    // A new answer starts at the top: editing the departure left the panel scrolled to the form's field.
    startAtTop()
  }, [plan])
  return (
    <>
      {trip.stale ? <StaleNotice /> : null}
      <Verdict
        plan={plan}
        route={winner}
        phone={phone}
        onChangeDeparture={onChangeDeparture}
        onInspect={(index) => {
          onChoose(winner.id, index)
        }}
      />
      <Comparison
        sectionRef={comparisonRef}
        plan={plan}
        selectedRouteId={route.id}
        highlightedCheckpoint={
          inspect.hoveredCheckpoint ??
          (inspect.inspection?.kind === 'checkpoint' ? inspect.inspection.index : null)
        }
        onSelect={onSelectRoute}
        onHover={inspect.setHoveredRouteId}
        onPoint={(routeId, index) => {
          if (routeId === route.id) {
            inspect.setHoveredCheckpoint(index)
          }
        }}
        onChoose={onChoose}
        departureLink={
          trip.previous
            ? { label: departureLinkLabel(plan, trip.previous), onPress: showDepartureComparison }
            : null
        }
      />
      {trip.previous ? <DepartureComparison plan={plan} route={winner} previous={trip.previous} /> : null}
      {detailOpen && inspect.inspection ? (
        <InlineDetail
          plan={plan}
          route={route}
          inspection={inspect.inspection}
          onBack={inspect.closeDetail}
        />
      ) : null}
      <div ref={itinerary} hidden={detailOpen}>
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
