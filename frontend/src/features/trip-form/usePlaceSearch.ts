import { useGeocode } from '../../api/hooks'
import { useDebouncedValue } from '../../lib/useDebouncedValue'

const DEBOUNCE_MS = 250
const MIN_QUERY_LENGTH = 3

export function usePlaceSearch(draft: string, selected: boolean, open: boolean) {
  const typed = draft.trim()
  const query = useDebouncedValue(selected ? '' : typed, DEBOUNCE_MS)
  const geocode = useGeocode(query)
  return {
    results: geocode.data?.results ?? [],
    visible: open && !selected && typed.length >= MIN_QUERY_LENGTH,
    waiting: typed !== query || geocode.isFetching,
    error: geocode.isError ? geocode.error.message : null,
  }
}
