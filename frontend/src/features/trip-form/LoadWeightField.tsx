import { useId } from 'react'

import { formatInt } from '../../lib/format'
import { MAX_LOAD_LB } from './validation'

interface Props {
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

const PRESETS = [15_000, 30_000, 35_000, 42_000, 45_000]

function hintFor(load: number | null): string | null {
  if (load !== null && load > 40_000) {
    return 'Over 40,000 lb: wind of 35 mph or more triggers load rules (Severe at 35-44 mph, No Travel from 45 mph).'
  }
  if (load !== null && load > 30_000) {
    return 'Over 30,000 lb: wind of 45 mph or more is No Travel.'
  }
  return null
}

export function LoadWeightField({ value, onChange, error }: Props) {
  const id = useId()
  const hint = hintFor(value)
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-600">
        Load weight (lb)
      </label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-help`}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30 aria-invalid:border-red-600"
        value={value === null ? '' : formatInt(value)}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '').slice(0, String(MAX_LOAD_LB).length + 1)
          onChange(digits ? Number(digits) : null)
        }}
      />
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            aria-pressed={value === preset}
            className="rounded-full border border-slate-300 px-2.5 py-0.5 text-xs text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none aria-pressed:border-blue-700 aria-pressed:bg-blue-50 aria-pressed:text-blue-800"
            onClick={() => {
              onChange(preset)
            }}
          >
            {formatInt(preset)}
          </button>
        ))}
      </div>
      <p id={`${id}-help`} className={error ? 'mt-1 text-xs text-red-700' : 'mt-1 text-xs text-slate-500'}>
        {error ?? hint ?? 'Cargo weight, excluding the tractor and trailer.'}
      </p>
    </div>
  )
}
