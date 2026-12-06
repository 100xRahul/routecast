import { useId, useState } from 'react'

import type { PlanRequest } from '../../api/types'
import { SegmentedControl } from '../../components/SegmentedControl'
import { describeZone } from '../../lib/format'
import { zonedLocalToUtcMs } from '../../lib/tz'
import { LoadWeightField } from './LoadWeightField'
import { PlaceInput } from './PlaceInput'
import {
  type FieldErrors,
  type IntervalMiles,
  toPlanRequest,
  type TripFormValues,
  validateTrip,
} from './validation'

interface Props {
  values: TripFormValues
  onChange: (values: TripFormValues) => void
  onSubmit: (request: PlanRequest) => void
  serverErrors: FieldErrors
  pending: boolean
}

const INTERVAL_OPTIONS = [
  { value: 10, label: '10 mi' },
  { value: 25, label: '25 mi' },
  { value: 50, label: '50 mi' },
] as const satisfies readonly { value: IntervalMiles; label: string }[]

export function TripForm({ values, onChange, onSubmit, serverErrors, pending }: Props) {
  const id = useId()
  const [clientErrors, setClientErrors] = useState<FieldErrors | null>(null)
  const errors = { ...serverErrors, ...clientErrors }
  const set = (patch: Partial<TripFormValues>) => {
    const next = { ...values, ...patch }
    onChange(next)
    if (clientErrors) {
      setClientErrors(validateTrip(next, Date.now()))
    }
  }

  const originZone = values.origin?.timezone
  const departureMs = originZone ? zonedLocalToUtcMs(values.departureLocal, originZone) : null
  const zoneHelp =
    originZone && departureMs !== null
      ? `Local time at origin · ${describeZone(originZone, departureMs)}`
      : 'Local time at origin'

  const handleSubmit = (event: React.SyntheticEvent) => {
    event.preventDefault()
    const found = validateTrip(values, Date.now())
    setClientErrors(found)
    const request = toPlanRequest(values)
    if (request && Object.keys(found).length === 0) {
      onSubmit(request)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3">
      <PlaceInput
        label="Origin"
        value={values.origin}
        onChange={(origin) => {
          set({ origin })
        }}
        error={errors.origin}
      />
      <div className="flex justify-center">
        <button
          type="button"
          aria-label="Swap origin and destination"
          className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-sm text-slate-600 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none"
          onClick={() => {
            set({ origin: values.destination, destination: values.origin })
          }}
        >
          ⇅ Swap
        </button>
      </div>
      <PlaceInput
        label="Destination"
        value={values.destination}
        onChange={(destination) => {
          set({ destination })
        }}
        error={errors.destination}
      />
      <div>
        <label htmlFor={`${id}-dep`} className="mb-1 block text-xs font-medium text-slate-600">
          Departure
        </label>
        <input
          id={`${id}-dep`}
          type="datetime-local"
          aria-invalid={errors.departure_local ? true : undefined}
          aria-describedby={`${id}-dep-help`}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30 aria-invalid:border-red-600"
          value={values.departureLocal}
          onChange={(event) => {
            set({ departureLocal: event.target.value })
          }}
        />
        <p
          id={`${id}-dep-help`}
          className={errors.departure_local ? 'mt-1 text-xs text-red-700' : 'mt-1 text-xs text-slate-500'}
        >
          {errors.departure_local ?? zoneHelp}
        </p>
      </div>
      <LoadWeightField
        value={values.loadWeightLb}
        onChange={(loadWeightLb) => {
          set({ loadWeightLb })
        }}
        error={errors.load_weight_lb}
      />
      <SegmentedControl
        legend="Checkpoint interval"
        options={INTERVAL_OPTIONS}
        value={values.intervalMiles}
        onChange={(intervalMiles) => {
          set({ intervalMiles })
        }}
      />
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-blue-700"
          checked={values.applyHos}
          onChange={(event) => {
            set({ applyHos: event.target.checked })
          }}
        />
        Include HOS breaks (30 min after 8 h, 10 h rest after 11 h)
      </label>
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? 'Planning routes…' : 'Plan routes'}
      </button>
    </form>
  )
}
