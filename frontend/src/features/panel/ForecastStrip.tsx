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
        Forecast weather only. No observed road surface, visibility, closures, traffic or official advisories.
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
    <div className="flex flex-wrap items-center gap-x-3 border-t border-line bg-surface px-4 py-1">
      <DialogTrigger>
        <Button variant="quiet" size="text" className="min-w-0 grow basis-40 justify-start text-left">
          {/* One child, because the button's own gap would put 8 px between the two lines. */}
          <span className="block">
            <span className="block text-small font-normal text-ink">
              {online ? null : <span className="font-medium">Offline. </span>}
              Generated {formatWhen(meta.generated_at, zone)}
            </span>
            <span className="flex items-center gap-0.5 text-small font-normal text-ink-2">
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
                    <Button variant="quiet" aria-label="Close" size="icon" onPress={close}>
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
        <div className="shrink-0 text-right">
          <Button isDisabled={!online || updating} onPress={onUpdate}>
            {updating ? 'Updating' : 'Update forecast'}
          </Button>
          {online ? null : <p className="text-caption text-ink-2">Needs a connection</p>}
        </div>
      ) : null}
    </div>
  )
}
