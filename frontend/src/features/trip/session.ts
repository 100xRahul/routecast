import type { PlanRequest, PlanResponse } from '../../api/types'
import { decodePlanRequest } from '../../lib/urlState'
import type { HeatmapMode } from '../heatmap/ramps'
import type { TripFormValues } from '../trip-form/validation'
import type { Inspection } from './inspection'

/** Everything a driver would hate to retype: the draft, the last plan and where they were looking in it. */
export interface Session {
  values: TripFormValues
  request: PlanRequest | null
  plan: PlanResponse | null
  selectedRouteId: string | null
  inspection: Inspection | null
  detailOpen: boolean
  mode: HeatmapMode
  hour: number
}

const KEY = 'routecast-session'
const WRITE_DELAY_MS = 400

function read(storage: Storage): Partial<Session> | null {
  try {
    const raw = storage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Partial<Session>) : null
  } catch {
    return null
  }
}

export interface Restored {
  /** The form draft and, when this is a reload of the same tab, the plan exactly as it was. */
  session: Partial<Session>
  /** A plan from an earlier visit, offered rather than shown as if it were current. */
  offer: Pick<Session, 'plan' | 'request' | 'selectedRouteId'> | null
}

/** A reload in the same tab restores everything; a later visit keeps the draft and offers the plan. */
export function restoreSession(): Restored {
  const sameTab = read(sessionStorage)
  const link = decodePlanRequest(window.location.search)
  if (link) {
    // A shared link plans afresh, except when this tab already holds the plan for exactly that link.
    return JSON.stringify(sameTab?.request) === JSON.stringify(link.request)
      ? { session: sameTab ?? {}, offer: null }
      : { session: {}, offer: null }
  }
  if (sameTab) {
    return { session: sameTab, offer: null }
  }
  const earlier = read(localStorage)
  if (!earlier) {
    return { session: {}, offer: null }
  }
  const { plan, request, selectedRouteId, ...draft } = earlier
  return {
    session: { values: draft.values },
    offer: plan ? { plan, request: request ?? null, selectedRouteId: selectedRouteId ?? null } : null,
  }
}

let pending: Partial<Session> = {}
let timer: ReturnType<typeof setTimeout> | undefined

function flush(): void {
  for (const storage of [sessionStorage, localStorage]) {
    const merged = { ...read(storage), ...pending }
    try {
      storage.setItem(KEY, JSON.stringify(merged))
    } catch {
      // A full quota loses only persistence, never the page; the draft alone still fits.
      try {
        storage.setItem(KEY, JSON.stringify({ ...merged, plan: null }))
      } catch {
        storage.removeItem(KEY)
      }
    }
  }
  pending = {}
}

export function saveSession(patch: Partial<Session>): void {
  pending = { ...pending, ...patch }
  clearTimeout(timer)
  timer = setTimeout(flush, WRITE_DELAY_MS)
}
