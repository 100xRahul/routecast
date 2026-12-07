import { ArrowUpDown } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'

import { useHealth } from '../../api/hooks'
import type { PlanRequest } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { Tip } from '../../components/ui/Tip'
import { formatInt } from '../../lib/format'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { scrollIntoScroller } from '../shell/scroll'
import { currentLocalText } from './departure'
import { DepartureField } from './DepartureField'
import { TRIP_FORM_ID } from './form'
import { OptionsSection } from './OptionsSection'
import { PlaceField } from './PlaceField'
import {
  FIELD_NAMES,
  type FieldErrors,
  type FieldName,
  toPlanRequest,
  type TripFormValues,
  validateTrip,
} from './validation'
import { WeightField } from './WeightField'

const FOCUSABLE: Record<FieldName, string> = {
  origin: 'input',
  destination: 'input',
  departure_local: '[role="spinbutton"]',
  load_weight_lb: 'input',
  interval_miles: '[role="radio"][data-selected="true"]',
}

interface Props {
  values: TripFormValues
  onChange: (values: TripFormValues) => void
  onSubmit: (request: PlanRequest, keyboard: boolean) => void
  serverErrors: FieldErrors
  departureFocus: boolean
  onDepartureFocused: () => void
  /** Where Plan routes goes: the form's own end on wide layouts, none on phones, whose action bar holds it. */
  submit: ReactNode
}

export function TripForm({
  values,
  onChange,
  onSubmit,
  serverErrors,
  departureFocus,
  onDepartureFocused,
  submit,
}: Props) {
  const form = useRef<HTMLFormElement>(null)
  const id = useId()
  const [clientErrors, setClientErrors] = useState<FieldErrors | null>(null)
  const [quiet, setQuiet] = useState(false)
  const roomy = useMediaQuery('(min-width: 768px)')
  const limits = useHealth().data?.limits
  const errors = { ...serverErrors, ...clientErrors }

  useEffect(() => {
    const field = FIELD_NAMES.find((name) => serverErrors[name])
    if (!field) {
      return
    }
    let frame = requestAnimationFrame(() => {
      setQuiet(true)
      const root = form.current?.querySelector<HTMLElement>(`[data-field="${field}"]`)
      const error = root?.querySelector<HTMLElement>('[data-field-error]')
      if (!root || !error) {
        return
      }
      scrollIntoScroller(error)
      frame = requestAnimationFrame(() => {
        root.querySelector<HTMLElement>(FOCUSABLE[field])?.focus({ preventScroll: true })
      })
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [serverErrors])

  const set = (patch: Partial<TripFormValues>) => {
    const zone = patch.origin?.timezone
    const fillDeparture =
      zone && values.departureLocal === '' ? { departureLocal: currentLocalText(zone) } : {}
    const next = { ...values, ...patch, ...fillDeparture }
    onChange(next)
    if (clientErrors) {
      setClientErrors(validateTrip(next, Date.now()))
    }
  }

  const endQuiet = () => {
    setQuiet(false)
  }

  const handleSubmit = (event: React.SyntheticEvent) => {
    event.preventDefault()
    const found = validateTrip(values, Date.now())
    setClientErrors(found)
    const request = toPlanRequest(values)
    if (request && Object.keys(found).length === 0) {
      onSubmit(
        request,
        form.current?.contains(document.activeElement) === true &&
          Boolean(document.activeElement?.matches(':focus-visible')),
      )
      return
    }
    setQuiet(true)
    requestAnimationFrame(() => {
      form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    })
  }

  return (
    <form
      id={TRIP_FORM_ID}
      ref={form}
      onSubmit={handleSubmit}
      noValidate
      className="space-y-4"
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} className="sr-only">
        Trip details
      </h2>
      <div>
        <PlaceField
          kind="origin"
          label="Origin"
          value={values.origin}
          onChange={(origin) => {
            set({ origin })
          }}
          error={errors.origin}
          quiet={quiet}
          onEdit={endQuiet}
        />
        <div className="relative z-10 flex h-6 w-11 items-center justify-center">
          <Tip label="Swap origin and destination">
            <Button
              variant="secondary"
              aria-label="Swap origin and destination"
              size="icon"
              className="bg-surface"
              onPress={() => {
                set({ origin: values.destination, destination: values.origin })
              }}
            >
              <ArrowUpDown size={16} strokeWidth={1.5} aria-hidden="true" />
            </Button>
          </Tip>
        </div>
        <PlaceField
          kind="destination"
          label="Destination"
          value={values.destination}
          onChange={(destination) => {
            set({ destination })
          }}
          error={errors.destination}
          quiet={quiet}
          onEdit={endQuiet}
          hint={
            limits
              ? `Trips up to ${formatInt(limits.max_trip_miles)} miles apart in a straight line.`
              : undefined
          }
        />
      </div>
      <DepartureField
        value={values.departureLocal}
        timeZone={values.origin?.timezone}
        hasOrigin={values.origin !== null}
        onChange={(departureLocal) => {
          set({ departureLocal })
        }}
        error={errors.departure_local}
        wantsFocus={departureFocus}
        onFocused={onDepartureFocused}
      />
      <div data-field="load_weight_lb">
        <WeightField
          value={values.loadWeightLb}
          onChange={(loadWeightLb) => {
            set({ loadWeightLb })
          }}
          error={errors.load_weight_lb}
        />
      </div>
      <div data-field="interval_miles">
        <OptionsSection
          defaultOpen={roomy}
          error={errors.interval_miles}
          intervalMiles={values.intervalMiles}
          applyHos={values.applyHos}
          onInterval={(intervalMiles) => {
            set({ intervalMiles })
          }}
          onHos={(applyHos) => {
            set({ applyHos })
          }}
        />
      </div>
      {submit}
    </form>
  )
}
