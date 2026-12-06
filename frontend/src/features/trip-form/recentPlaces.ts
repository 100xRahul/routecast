import type { Place } from './validation'

const KEY = 'routecast-recent-places'
const LIMIT = 5

export function readRecentPlaces(): Place[] {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
    return Array.isArray(stored) ? (stored as Place[]) : []
  } catch {
    return []
  }
}

export function rememberPlace(place: Place): void {
  const next = [place, ...readRecentPlaces().filter((p) => p.label !== place.label)].slice(0, LIMIT)
  sessionStorage.setItem(KEY, JSON.stringify(next))
}
