import { useGeocode } from '../../api/hooks'
import { useDebouncedValue } from '../../lib/useDebouncedValue'

const DEBOUNCE_MS = 250
export const MIN_QUERY_LENGTH = 3

export function usePlaceSearch(draft: string) {
  const typed = draft.trim()
  const query = useDebouncedValue(typed.length >= MIN_QUERY_LENGTH ? typed : '', DEBOUNCE_MS)
  const geocode = useGeocode(query)
  const searching = typed.length >= MIN_QUERY_LENGTH
  return {
    searching,
    results: searching ? (geocode.data?.results ?? []) : [],
    waiting: searching && (typed !== query || geocode.isFetching),
    error: searching && geocode.isError ? geocode.error.message : null,
  }
}
