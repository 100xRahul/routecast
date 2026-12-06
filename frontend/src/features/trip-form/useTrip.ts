import { useCallback, useEffect, useRef, useState } from 'react'

import { ApiError } from '../../api/client'
import { usePlan } from '../../api/hooks'
import type { PlanRequest, PlanResponse } from '../../api/types'
import { nextFullHourLocal } from '../../lib/format'
import { decodePlanRequest, encodePlanRequest } from '../../lib/urlState'
import { playback } from '../heatmap/playback'
import { type FieldErrors, serverFieldErrors, type TripFormValues } from './validation'

const DEFAULT_LOAD_LB = 42_000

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

export function useTrip() {
  const [urlRequest] = useState(() => decodePlanRequest(window.location.search))
  const [values, setValues] = useState(() => (urlRequest ? valuesFromRequest(urlRequest) : emptyValues()))
  const [plan, setPlan] = useState<PlanResponse | null>(null)
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const autoPlanned = useRef(false)

  const mutation = usePlan((response) => {
    setPlan(response)
    setSelectedRouteId(response.recommendation.route_id)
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
  const { mutate } = mutation

  const submit = useCallback(
    (request: PlanRequest) => {
      setFieldErrors({})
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

  return { values, setValues, plan, selectedRouteId, setSelectedRouteId, fieldErrors, mutation, submit }
}
