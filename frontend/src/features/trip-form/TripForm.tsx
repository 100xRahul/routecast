import { ArrowUpDown } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import type { PlanRequest } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { Tip } from '../../components/ui/Tip'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { DepartureField } from './DepartureField'
import { OptionsSection } from './OptionsSection'
import { PlaceField } from './PlaceField'
import { type FieldErrors, toPlanRequest, type TripFormValues, validateTrip } from './validation'
import { WeightField } from './WeightField'

interface Props {
  values: TripFormValues
  onChange: (values: TripFormValues) => void
  onSubmit: (request: PlanRequest) => void
  serverErrors: FieldErrors
  pending: boolean
  departureFocus: boolean
  onDepartureFocused: () => void
}

export function TripForm({
  values,
  onChange,
  onSubmit,
  serverErrors,
  pending,
  departureFocus,
  onDepartureFocused,
}: Props) {
  const form = useRef<HTMLFormElement>(null)
  const id = useId()
  const [clientErrors, setClientErrors] = useState<FieldErrors | null>(null)
  const roomy = useMediaQuery('(min-width: 640px)')
  const errors = { ...serverErrors, ...clientErrors }

  const set = (patch: Partial<TripFormValues>) => {
    const next = { ...values, ...patch }
    onChange(next)
    if (clientErrors) {
      setClientErrors(validateTrip(next, Date.now()))
    }
  }

  const handleSubmit = (event: React.SyntheticEvent) => {
    event.preventDefault()
    const found = validateTrip(values, Date.now())
    setClientErrors(found)
    const request = toPlanRequest(values)
    if (request && Object.keys(found).length === 0) {
      onSubmit(request)
      return
    }
    requestAnimationFrame(() => {
      form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    })
  }

  return (
    <form ref={form} onSubmit={handleSubmit} noValidate className="space-y-4" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="sr-only">
        Trip details
      </h2>
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1 space-y-3">
          <PlaceField
            kind="origin"
            label="Origin"
            value={values.origin}
            onChange={(origin) => {
              set({ origin })
            }}
            error={errors.origin}
          />
          <PlaceField
            kind="destination"
            label="Destination"
            value={values.destination}
            onChange={(destination) => {
              set({ destination })
            }}
            error={errors.destination}
          />
        </div>
        <Tip label="Swap origin and destination">
          <Button
            variant="quiet"
            aria-label="Swap origin and destination"
            className="size-11 shrink-0 self-center px-0"
            onPress={() => {
              set({ origin: values.destination, destination: values.origin })
            }}
          >
            <ArrowUpDown size={16} strokeWidth={1.5} aria-hidden="true" />
          </Button>
        </Tip>
      </div>
      <DepartureField
        value={values.departureLocal}
        timeZone={values.origin?.timezone}
        onChange={(departureLocal) => {
          set({ departureLocal })
        }}
        error={errors.departure_local}
        wantsFocus={departureFocus}
        onFocused={onDepartureFocused}
      />
      <WeightField
        value={values.loadWeightLb}
        onChange={(loadWeightLb) => {
          set({ loadWeightLb })
        }}
        error={errors.load_weight_lb}
      />
      <OptionsSection
        defaultOpen={roomy}
        intervalMiles={values.intervalMiles}
        applyHos={values.applyHos}
        onInterval={(intervalMiles) => {
          set({ intervalMiles })
        }}
        onHos={(applyHos) => {
          set({ applyHos })
        }}
      />
      <div>
        <Button type="submit" variant="primary" size="lg" className="w-full" isDisabled={pending}>
          Plan routes
        </Button>
        <p className="mt-2 text-small text-ink-3">
          Plan while parked. RouteCast is not turn-by-turn navigation. Place search covers the United States.
        </p>
      </div>
    </form>
  )
}
