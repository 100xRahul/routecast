import { QueryClient, useMutation, useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'

import { api } from './client'
import type { PlanRequest, PlanResponse } from './types'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, refetchOnWindowFocus: false },
    mutations: { retry: false, gcTime: 0 },
  },
})

const GEOCODE_STALE_MS = 5 * 60_000

export function useGeocode(query: string) {
  return useQuery({
    queryKey: ['geocode', query],
    queryFn: ({ signal }) => api.geocode(query, signal),
    enabled: query.length >= 3,
    staleTime: GEOCODE_STALE_MS,
  })
}

const RULES_STALE_MS = 60 * 60_000

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => api.health(signal),
    staleTime: Infinity,
  })
}

export function useRules(loadWeightLb: number | null) {
  return useQuery({
    queryKey: ['rules', loadWeightLb],
    queryFn: ({ signal }) => api.rules(loadWeightLb, signal),
    staleTime: RULES_STALE_MS,
    placeholderData: (previous) => previous,
  })
}

export function usePlan(onSuccess: (plan: PlanResponse) => void) {
  const controller = useRef<AbortController | null>(null)
  const mutation = useMutation({
    mutationFn: (payload: PlanRequest) => {
      controller.current?.abort()
      controller.current = new AbortController()
      return api.plan(payload, controller.current.signal)
    },
    onSuccess,
  })
  const { reset } = mutation
  const cancel = useCallback(() => {
    controller.current?.abort()
    reset()
  }, [reset])
  return { ...mutation, cancel }
}

export function useHeatmap(plan: PlanResponse | null) {
  const generatedAt = plan?.meta.generated_at
  // A heatmap is only ever shown for the plan it was requested for, so earlier ones are dead weight.
  useEffect(() => {
    queryClient.removeQueries({
      queryKey: ['heatmap'],
      predicate: (query) => query.queryKey[1] !== generatedAt,
    })
  }, [generatedAt])
  return useQuery({
    queryKey: ['heatmap', generatedAt, plan?.heatmap_start_utc, plan?.inputs.load_weight_lb],
    queryFn: ({ signal }) => {
      if (!plan) {
        throw new Error('Heatmap requested without a plan')
      }
      return api.heatmap(
        {
          corridor: { lines: plan.corridor.lines },
          start_utc: plan.heatmap_start_utc,
          load_weight_lb: plan.inputs.load_weight_lb,
        },
        signal,
      )
    },
    enabled: plan !== null,
    staleTime: Infinity,
  })
}
