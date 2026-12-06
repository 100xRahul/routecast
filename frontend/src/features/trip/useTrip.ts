import { useCallback, useEffect, useRef, useState } from 'react'

import { ApiError } from '../../api/client'
import { usePlan } from '../../api/hooks'
import type { PlanRequest, PlanResponse, RiskSummary } from '../../api/types'
import { nextFullHourLocal } from '../../lib/format'
import { decodePlanRequest, encodePlanRequest } from '../../lib/urlState'
import { playback } from '../heatmap/playback'
import {
  type FieldErrors,
  serverFieldErrors,
  toPlanRequest,
  type TripFormValues,
} from '../trip-form/validation'

const DEFAULT_LOAD_LB = 42_000

export interface PreviousDeparture {
  departureUtc: string
  timezone: string
  summary: RiskSummary
}

function valuesFromRequest(request: PlanRequest): TripFormValues {
  return {
    origin: request.origin,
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
    departureLocal: nextFullHourLocal(),
    loadWeightLb: DEFAULT_LOAD_LB,
    intervalMiles: 25,
    applyHos: true,
  }
}

const samePlace = (a: PlanResponse['inputs']['origin'], b: PlanResponse['inputs']['origin']) =>
  a.lat === b.lat && a.lon === b.lon

/** Only the same trip at another time is comparable: other places or loads make the figures unrelated. */
function isSameTrip(before: PlanResponse, after: PlanResponse): boolean {
  const a = before.inputs
  const b = after.inputs
  return (
    samePlace(a.origin, b.origin) &&
    samePlace(a.destination, b.destination) &&
    a.load_weight_lb === b.load_weight_lb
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
        departureUtc: before.inputs.departure_utc,
        timezone: before.inputs.origin.timezone,
        summary: route.risk_summary,
      }
    : null
}

export function useTrip(onPlanned: () => void) {
  const [urlRequest] = useState(() => decodePlanRequest(window.location.search))
  const [values, setValues] = useState(() => (urlRequest ? valuesFromRequest(urlRequest) : emptyValues()))
  const [plan, setPlan] = useState<PlanResponse | null>(null)
  const [planRequest, setPlanRequest] = useState<PlanRequest | null>(null)
  const [previous, setPrevious] = useState<PreviousDeparture | null>(null)
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [editing, setEditing] = useState(true)
  const autoPlanned = useRef(false)
  const planRef = useRef(plan)

  const mutation = usePlan((response) => {
    const before = planRef.current
    setPrevious((current) => nextPrevious(current, before, response))
    planRef.current = response
    setPlan(response)
    setSelectedRouteId(response.recommendation.route_id)
    setEditing(false)
    onPlanned()
    playback.setHour(0)
    setValues((current) => ({
      ...current,
      origin: current.origin && { ...current.origin, timezone: response.inputs.origin.timezone },
      destination: current.destination && {
        ...current.destination,
        timezone: response.inputs.destination.timezone,
      },
    }))
  })
  const { mutate, cancel } = mutation

  const submit = useCallback(
    (request: PlanRequest) => {
      setFieldErrors({})
      setPlanRequest(request)
      window.history.replaceState(null, '', `?${encodePlanRequest(request)}`)
      mutate(request, {
        onError: (error) => {
          if (error instanceof ApiError) {
            setFieldErrors(serverFieldErrors(error.details))
          }
        },
      })
    },
    [mutate],
  )

  useEffect(() => {
    if (urlRequest && !autoPlanned.current) {
      autoPlanned.current = true
      submit(urlRequest)
    }
  }, [urlRequest, submit])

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
    planning: mutation.isPending,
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
