import { ChevronRight, X } from 'lucide-react'
import { Dialog, DialogTrigger, Heading, Modal, ModalOverlay } from 'react-aria-components'

import type { PlanResponse } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { formatInt } from '../../lib/format'
import { shortPlace } from '../../lib/place'
import { formatWhen } from '../../lib/time'
import { useOnline } from '../../lib/useOnline'
import { ScoringDialog } from './ScoringDialog'

const PROVIDERS: Record<string, string> = { valhalla: 'Valhalla', 'open-meteo': 'Open-Meteo' }
const provider = (id: string) => PROVIDERS[id] ?? id

interface Props {
  plan: PlanResponse
  updating: boolean
  onUpdate: (() => void) | null
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-ink-2">{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </>
  )
}

function Snapshot({ plan }: { plan: PlanResponse }) {
  const { inputs, meta } = plan
  const zone = inputs.origin.timezone
  return (
    <>
      <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5 text-small">
        <Item label="Trip">
          {shortPlace(inputs.origin.label)} to {shortPlace(inputs.destination.label)}
        </Item>
        <Item label="Departure">{formatWhen(inputs.departure_utc, zone, { withOffset: true })}</Item>
        <Item label="Cargo weight">{formatInt(inputs.load_weight_lb)} lb</Item>
        <Item label="Gross weight">{formatInt(inputs.gross_weight_lb)} lb</Item>
        <Item label="Checkpoints">Every {inputs.interval_miles.toString()} mi</Item>
        <Item label="Hours of service">{inputs.apply_hos ? 'Breaks modelled' : 'Not modelled'}</Item>
        <Item label="Generated">{formatWhen(meta.generated_at, zone, { withOffset: true })}</Item>
        <Item label="Routing">{provider(meta.routing_provider)}</Item>
        <Item label="Weather">{provider(meta.weather_provider)}</Item>
      </dl>
      <p className="text-small text-ink-2">
        Forecast weather only. No observed road surface, closures, traffic or official advisories.
      </p>
    </>
  )
}

/** The plan's provenance, always in view: when it was generated, from what, and how to refresh it. */
export function ForecastStrip({ plan, updating, onUpdate }: Props) {
  const online = useOnline()
  const { meta, inputs } = plan
  const zone = inputs.origin.timezone

  return (
    <div className="relative border-t border-line bg-surface">
      <DialogTrigger>
        <Button
          variant="quiet"
          className="h-auto min-h-11 w-full flex-col items-stretch gap-0 px-4 py-2 text-left text-small font-normal hovered:bg-transparent"
        >
          <span className={`block text-ink ${onUpdate ? 'pr-36' : ''}`}>
            {online ? null : <span className="font-medium">Offline. </span>}
            Generated {formatWhen(meta.generated_at, zone)}
          </span>
          <span className="flex items-center justify-between gap-2 text-ink-2">
            <span>
              {provider(meta.routing_provider)} and {provider(meta.weather_provider)}
            </span>
            <span className="flex shrink-0 items-center gap-0.5">
              Forecast basis
              <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
            </span>
          </span>
        </Button>
        <ModalOverlay
          isDismissable
          className="fixed inset-0 z-[10000] flex items-end justify-center bg-[var(--map-scrim)] sm:items-center"
        >
          <Modal className="max-h-[90dvh] w-full overflow-auto rounded-t-float border border-line bg-surface shadow-float outline-none sm:max-w-md sm:rounded-float">
            <Dialog className="space-y-4 p-5 outline-none" aria-label="Forecast basis">
              {({ close }) => (
                <>
                  <div className="flex items-start justify-between gap-4">
                    <Heading slot="title" className="text-heading font-semibold">
                      Forecast basis
                    </Heading>
                    <Button
                      variant="quiet"
                      aria-label="Close"
                      className="size-11 shrink-0 px-0"
                      onPress={close}
                    >
                      <X size={16} strokeWidth={1.5} aria-hidden="true" />
                    </Button>
                  </div>
                  <Snapshot plan={plan} />
                  <ScoringDialog loadWeightLb={inputs.load_weight_lb} />
                </>
              )}
            </Dialog>
          </Modal>
        </ModalOverlay>
      </DialogTrigger>
      {onUpdate ? (
        <div className="absolute top-1 right-4 text-right">
          <Button isDisabled={!online || updating} className="h-9" onPress={onUpdate}>
            {updating ? 'Updating' : 'Update forecast'}
          </Button>
          {online ? null : <p className="mt-0.5 text-caption text-ink-2">Needs a connection</p>}
        </div>
      ) : null}
    </div>
  )
}
