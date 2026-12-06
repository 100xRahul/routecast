import type { PlanResponse } from '../../api/types'
import { formatInt } from '../../lib/format'
import { shortPlace } from '../../lib/place'
import { formatWhen } from '../../lib/time'
import { ScoringDialog } from './ScoringDialog'

const PROVIDERS: Record<string, string> = { valhalla: 'Valhalla', 'open-meteo': 'Open-Meteo' }
const provider = (id: string) => PROVIDERS[id] ?? id

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-ink-3">{label}</dt>
      <dd>{children}</dd>
    </>
  )
}

export function ForecastBasis({ plan }: { plan: PlanResponse }) {
  const { inputs, meta } = plan
  const zone = inputs.origin.timezone
  return (
    <section aria-labelledby="basis-title" className="space-y-3 border-t border-line px-4 py-4">
      <h2 id="basis-title" className="text-title font-semibold">
        Forecast basis
      </h2>
      <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1 text-small">
        <Item label="Generated">{formatWhen(meta.generated_at, zone)}</Item>
        <Item label="Providers">
          {provider(meta.routing_provider)} routing, {provider(meta.weather_provider)} weather
        </Item>
        <Item label="Trip">
          {shortPlace(inputs.origin.label)} to {shortPlace(inputs.destination.label)}
        </Item>
        <Item label="Departure">{formatWhen(inputs.departure_utc, zone, { withOffset: true })}</Item>
        <Item label="Cargo weight">{formatInt(inputs.load_weight_lb)} lb</Item>
        <Item label="Gross weight">{formatInt(inputs.gross_weight_lb)} lb</Item>
        <Item label="Checkpoints">Every {inputs.interval_miles.toString()} mi</Item>
        <Item label="Hours of service">{inputs.apply_hos ? 'Breaks modelled' : 'Not modelled'}</Item>
      </dl>
      <p className="text-small text-ink-2">
        Forecast weather only. No observed road surface, closures, traffic or official advisories.
      </p>
      <ScoringDialog />
    </section>
  )
}
