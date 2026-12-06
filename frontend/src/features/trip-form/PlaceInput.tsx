import { useId, useState } from 'react'

import type { GeocodeResult } from '../../api/types'
import { SuggestionList } from './SuggestionList'
import { usePlaceSearch } from './usePlaceSearch'
import type { Place } from './validation'

interface Props {
  label: string
  value: Place | null
  onChange: (place: Place | null) => void
  error?: string
}

export function PlaceInput({ label, value, onChange, error }: Props) {
  const id = useId()
  const [draft, setDraft] = useState('')
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  const search = usePlaceSearch(draft, value !== null, open)
  const { results } = search

  const select = (result: GeocodeResult) => {
    onChange({ lat: result.lat, lon: result.lon, label: result.label, timezone: result.timezone })
    setDraft('')
    setOpen(false)
    setActiveIndex(-1)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false)
    } else if (event.key === 'Enter' && search.visible && results[activeIndex]) {
      event.preventDefault()
      select(results[activeIndex])
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((current) => (results.length ? (current + step + results.length) % results.length : -1))
    }
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-600">
        {label}
      </label>
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={search.visible}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        aria-activedescendant={
          search.visible && activeIndex >= 0 ? `${id}-opt-${activeIndex.toString()}` : undefined
        }
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/30 focus:outline-none aria-invalid:border-red-600"
        placeholder="City, address or place"
        value={value?.label ?? draft}
        onChange={(event) => {
          setDraft(event.target.value)
          setOpen(true)
          setActiveIndex(-1)
          if (value) {
            onChange(null)
          }
        }}
        onFocus={() => {
          setOpen(true)
        }}
        onBlur={() => {
          setOpen(false)
        }}
        onKeyDown={onKeyDown}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-700">
          {error}
        </p>
      ) : null}
      <SuggestionList
        id={id}
        label={label}
        visible={search.visible}
        results={results}
        activeIndex={activeIndex}
        onActivate={setActiveIndex}
        onSelect={select}
        waiting={search.waiting}
        error={search.error}
      />
    </div>
  )
}
