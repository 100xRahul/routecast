import type {
  ApiErrorBody,
  ApiErrorCode,
  GeocodeResponse,
  HealthResponse,
  HeatmapRequest,
  HeatmapResponse,
  PlanRequest,
  PlanResponse,
  RulesResponse,
} from './types'

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode | 'network_error' | 'invalid_response',
    message: string,
    readonly details: Record<string, string[] | number> = {},
    readonly retryAfterS: number | null = null,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

function isErrorBody(body: unknown): body is ApiErrorBody {
  return typeof body === 'object' && body !== null && 'error' in body
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, init)
  } catch (cause) {
    if (init.signal?.aborted) {
      throw cause
    }
    throw new ApiError(
      'network_error',
      'Could not reach the RouteCast server. Check your connection and try again.',
    )
  }
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    if (isErrorBody(body)) {
      const retryAfter = Number(body.error.details?.retry_after_s ?? response.headers.get('Retry-After'))
      throw new ApiError(
        body.error.code,
        body.error.message,
        body.error.details,
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
      )
    }
    throw new ApiError(
      'invalid_response',
      `The server returned an unexpected response (HTTP ${response.status.toString()}).`,
    )
  }
  return body as T
}

function postJson<T>(path: string, payload: unknown, signal?: AbortSignal): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  })
}

export const api = {
  health: (signal: AbortSignal) => request<HealthResponse>('/api/health', { signal }),
  geocode: (query: string, signal: AbortSignal) =>
    request<GeocodeResponse>(`/api/geocode?q=${encodeURIComponent(query)}`, { signal }),
  rules: (loadWeightLb: number | null, signal: AbortSignal) =>
    request<RulesResponse>(
      loadWeightLb === null ? '/api/rules' : `/api/rules?load_weight_lb=${loadWeightLb.toString()}`,
      { signal },
    ),
  plan: (payload: PlanRequest, signal?: AbortSignal) => postJson<PlanResponse>('/api/plan', payload, signal),
  heatmap: (payload: HeatmapRequest, signal?: AbortSignal) =>
    postJson<HeatmapResponse>('/api/heatmap', payload, signal),
}
