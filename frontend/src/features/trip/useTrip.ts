import { useCallback, useEffect, useRef, useState, useTransition } from 'react'

import { ApiError } from '../../api/client'
import { usePlan } from '../../api/hooks'
import type { LabelledPoint, PlanRequest, PlanResponse, RiskSummary } from '../../api/types'
import { decodePlanRequest, encodePlanRequest, type TripLink } from '../../lib/urlState'
import { playback } from '../heatmap/playback'
import {
  type FieldErrors,
  serverFieldErrors,
  toPlanRequest,
  type TripFormValues,
} from '../trip-form/validation'
import { type Restored, saveSession } from './session'

/** What a replaced plan said about its recommended route, kept so two departures can be compared. */
export interface PreviousDeparture {
  routeId: string
  routeName: string
  departureUtc: string
  timezone: string
  summary: RiskSummary
  tripTimeS: number
  arrivalUtc: string
  arrivalTimezone: string
}

function valuesFromRequest({ request, originZone }: TripLink): TripFormValues {
  return {
    origin: originZone ? { ...request.origin, timezone: originZone } : request.origin,
    destination: request.destination,
    departureLocal: request.departure_local,
    loadWeightLb: request.load_weight_lb,
    intervalMiles: request.interval_miles,
    applyHos: request.apply_hos,
  }
}

function emptyValues(): TripFormValues {
  return {
    origin: null,
    destination: null,
    departureLocal: '',
    loadWeightLb: null,
    intervalMiles: 25,
    applyHos: true,
  }
}

const samePlace = (a: LabelledPoint, b: LabelledPoint) => a.lat === b.lat && a.lon === b.lon

/** Only the same trip at another time is comparable: other places, load or options make the figures unrelated. */
function isSameTrip(before: PlanResponse, after: PlanResponse): boolean {
  const a = before.inputs
  const b = after.inputs
  return (
    samePlace(a.origin, b.origin) &&
    samePlace(a.destination, b.destination) &&
    a.load_weight_lb === b.load_weight_lb &&
    a.interval_miles === b.interval_miles &&
    a.apply_hos === b.apply_hos
  )
}

function nextPrevious(
  current: PreviousDeparture | null,
  before: PlanResponse | null,
  after: PlanResponse,
): PreviousDeparture | null {
  if (!before || !isSameTrip(before, after)) {
    return null
  }
  if (before.inputs.departure_utc === after.inputs.departure_utc) {
    return current
  }
  const route = before.routes.find((r) => r.id === before.recommendation.route_id)
  return route
    ? {
        routeId: route.id,
        routeName: route.name,
        departureUtc: before.inputs.departure_utc,
        timezone: before.inputs.origin.timezone,
        summary: route.risk_summary,
        tripTimeS: route.trip_time_s,
        arrivalUtc: route.arrival_utc,
        arrivalTimezone: route.arrival_timezone,
      }
    : null
}

/** A shared link plans itself after the first paint, so until it has answered, failed or been cancelled it is pending. */
const waitsForLink = (linked: boolean, plan: PlanResponse | null, failed: boolean, cancelled: boolean) =>
  linked && plan === null && !failed && !cancelled

export function useTrip(onPlanned: () => void, restored: Restored) {
  const [urlRequest] = useState(() => {
    const link = decodePlanRequest(window.location.search)
    return restored.session.plan ? null : link
  })
  const kept = restored.session
  const [values, setValues] = useState(() =>
    urlRequest ? valuesFromRequest(urlRequest) : (kept.values ?? emptyValues()),
  )
  const { origin } = values
  const [plan, setPlan] = useState<PlanResponse | null>(kept.plan ?? null)
  const [planRequest, setPlanRequest] = useState<PlanRequest | null>(kept.request ?? null)
  const [offer, setOffer] = useState(restored.offer)
  const [previous, setPrevious] = useState<PreviousDeparture | null>(null)
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(kept.selectedRouteId ?? null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [editing, setEditing] = useState(!kept.plan)
  const [updating, setUpdating] = useState(false)
  const [cancelled, setCancelled] = useState(false)
  const [focusResults, setFocusResults] = useState(false)
  const autoPlanned = useRef(false)
  const keyboardSubmit = useRef(false)
  const planRef = useRef(plan)

  const [settling, startSettling] = useTransition()
  const mutation = usePlan((response) => {
    const before = planRef.current
    planRef.current = response
    // The plan's views load as chunks. Adopting the plan as a transition keeps the planning state on screen until
    // they are ready, so the answer arrives in one frame instead of pushing the panel around as pieces land.
    startSettling(() => {
      setPrevious((current) => nextPrevious(current, before, response))
      setPlan(response)
      setSelectedRouteId(response.recommendation.route_id)
      setEditing(false)
      setUpdating(false)
      setFocusResults(keyboardSubmit.current)
      onPlanned()
      setValues((current) => ({
        ...current,
        origin: current.origin && { ...current.origin, timezone: response.inputs.origin.timezone },
        destination: current.destination && {
          ...current.destination,
          timezone: response.inputs.destination.timezone,
        },
      }))
    })
    playback.setHour(0)
  })
  const { mutate, cancel: cancelRequest } = mutation

  const submit = useCallback(
    (request: PlanRequest, options: { keyboard?: boolean; update?: boolean } = {}) => {
      setFieldErrors({})
      setCancelled(false)
      setUpdating(options.update ?? false)
      keyboardSubmit.current = options.keyboard ?? false
      setPlanRequest(request)
      // The zone is only known for the place the form holds; any other origin gives an incomplete link.
      const zone = origin && samePlace(origin, request.origin) ? (origin.timezone ?? null) : null
      window.history.replaceState(null, '', `?${encodePlanRequest(request, zone)}`)
      mutate(request, {
        onError: (error) => {
          setUpdating(false)
          if (error instanceof ApiError) {
            setFieldErrors(serverFieldErrors(error.details))
          }
        },
      })
    },
    [mutate, origin],
  )

  useEffect(() => {
    if (urlRequest && !autoPlanned.current) {
      autoPlanned.current = true
      submit(urlRequest.request)
    }
  }, [urlRequest, submit])

  useEffect(() => {
    saveSession({ values })
  }, [values])

  useEffect(() => {
    saveSession({ plan, request: planRequest, selectedRouteId })
  }, [plan, planRequest, selectedRouteId])

  const clearFocusRequest = useCallback(() => {
    setFocusResults(false)
  }, [])

  const cancel = useCallback(() => {
    cancelRequest()
    setUpdating(false)
    setCancelled(true)
  }, [cancelRequest])

  const current = toPlanRequest(values)
  const stale =
    plan !== null && planRequest !== null && JSON.stringify(current) !== JSON.stringify(planRequest)

  return {
    values,
    setValues,
    plan,
    previous,
    stale,
    editing,
    setEditing,
    selectedRouteId,
    setSelectedRouteId,
    fieldErrors,
    offer,
    restoreOffer: () => {
      if (offer?.plan) {
        planRef.current = offer.plan
        setPlan(offer.plan)
        setPlanRequest(offer.request)
        setSelectedRouteId(offer.selectedRouteId ?? offer.plan.recommendation.route_id)
        setEditing(false)
        setOffer(null)
      }
    },
    dismissOffer: () => {
      setOffer(null)
    },
    planning: mutation.isPending || settling,
    // Until a shared link answers, the panel already lays out as a plan.
    awaiting: waitsForLink(urlRequest !== null, plan, mutation.isError, cancelled),
    updating,
    cancelled,
    focusResults,
    clearFocusRequest,
    update: planRequest
      ? () => {
          submit(planRequest, { update: true })
        }
      : null,
    error: mutation.isError ? mutation.error : null,
    submit,
    cancel,
    retry: planRequest
      ? () => {
          submit(planRequest)
        }
      : null,
  }
}
