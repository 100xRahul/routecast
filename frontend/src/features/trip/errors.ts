import { ApiError } from '../../api/client'

export interface PlanProblem {
  title: string
  message: string
  retryable: boolean
  /** Shown when the service says how long to wait. */
  waitSeconds: number | null
  /** The message already says the inputs are kept, so the panel does not add its own line about it. */
  saysInputsKept?: boolean
}

const TITLES: Record<string, { title: string; retryable: boolean }> = {
  routing_unavailable: { title: 'Routing failed', retryable: true },
  weather_unavailable: { title: 'Weather forecast failed', retryable: true },
  geocoding_unavailable: { title: 'Place search failed', retryable: true },
  upstream_timeout: { title: 'A service took too long to answer', retryable: true },
  rate_limited: { title: 'Too many requests', retryable: true },
  no_route: { title: 'No truck route found', retryable: false },
  validation_error: { title: 'Check the trip details', retryable: false },
  invalid_response: { title: 'Unexpected response', retryable: true },
}

const NO_CONNECTION = 'Your inputs are kept on this device. Try again when you are back online.'

export function describeProblem(error: Error): PlanProblem {
  if (error instanceof ApiError && error.code === 'network_error') {
    return {
      title: 'No connection',
      message: NO_CONNECTION,
      retryable: true,
      waitSeconds: null,
      saysInputsKept: true,
    }
  }
  if (error instanceof ApiError) {
    const known = TITLES[error.code]
    return {
      title: known?.title ?? 'Planning failed',
      message: error.message,
      retryable: known?.retryable ?? true,
      waitSeconds: error.retryAfterS,
    }
  }
  return { title: 'Planning failed', message: error.message, retryable: true, waitSeconds: null }
}
