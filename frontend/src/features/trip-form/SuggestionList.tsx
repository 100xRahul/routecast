import type { GeocodeResult } from '../../api/types'

interface Props {
  id: string
  label: string
  visible: boolean
  results: readonly GeocodeResult[]
  activeIndex: number
  onActivate: (index: number) => void
  onSelect: (result: GeocodeResult) => void
  waiting: boolean
  error: string | null
}

function StatusRow({ waiting, error, empty }: { waiting: boolean; error: string | null; empty: boolean }) {
  if (waiting) {
    return (
      <li role="status" className="px-3 py-2 text-sm text-slate-500">
        Searching…
      </li>
    )
  }
  if (error) {
    return (
      <li role="alert" className="px-3 py-2 text-sm text-red-700">
        {error}
      </li>
    )
  }
  return empty ? <li className="px-3 py-2 text-sm text-slate-500">No matches</li> : null
}

export function SuggestionList({
  id,
  label,
  visible,
  results,
  activeIndex,
  onActivate,
  onSelect,
  waiting,
  error,
}: Props) {
  return (
    <ul
      id={`${id}-list`}
      role="listbox"
      aria-label={`${label} suggestions`}
      hidden={!visible}
      className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
      onMouseDown={(event) => {
        event.preventDefault()
      }}
    >
      {results.map((result, index) => (
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events -- keyboard selection is handled on the combobox input
        <li
          key={`${result.label}-${result.lat.toString()}-${result.lon.toString()}`}
          id={`${id}-opt-${index.toString()}`}
          role="option"
          aria-selected={index === activeIndex}
          className="cursor-pointer px-3 py-2 text-sm aria-selected:bg-blue-50"
          onMouseEnter={() => {
            onActivate(index)
          }}
          onClick={() => {
            onSelect(result)
          }}
        >
          {result.label}
        </li>
      ))}
      <StatusRow waiting={waiting} error={error} empty={results.length === 0} />
    </ul>
  )
}
