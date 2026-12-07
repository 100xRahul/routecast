import { useRules } from '../../api/hooks'
import type { Checkpoint, RiskCondition } from '../../api/types'
import { RiskLabel } from '../../components/ui/RiskLabel'
import { FACTOR_ORDER, factorValue } from '../../lib/factors'
import { formatNumber } from '../../lib/format'
import { firedRuleSentence, loadRuleForWind } from '../../lib/rules'
import { formatFullWhen, formatUtcOffset } from '../../lib/time'

interface Props {
  checkpoint: Checkpoint
  loadWeightLb: number
  zonesDiffer: boolean
}

const CONDITION_NAME: Record<RiskCondition, string> = {
  wind: 'Sustained wind',
  rain: 'Rain',
  snow: 'Snowfall rate',
}

const DRIVER_NAME: Record<RiskCondition, string> = { wind: 'sustained wind', rain: 'rain', snow: 'snowfall' }

/** Product nouns in one sentence-case list: "Sustained wind and snowfall", never backend tokens. */
function driverText(drivers: RiskCondition[]): string {
  if (drivers.length === 0) {
    return 'None'
  }
  const [first = '', ...rest] = drivers.map((condition) => DRIVER_NAME[condition])
  const names = [`${first.charAt(0).toUpperCase()}${first.slice(1)}`, ...rest]
  if (names.length <= 2) {
    return names.join(' and ')
  }
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`
}

const CONDITION_NOTE: Partial<Record<RiskCondition, string>> = {
  wind: 'Used for classification',
  snow: 'Rate, not accumulation',
}

type Factor = Checkpoint['risk']['factors'][number]

const isWind = (factor: Factor) => factor.condition === 'wind'

/** One factor. Wide, its name, value and level share a row; narrow, the level and note drop under name and value. */
function Row({
  name,
  value,
  level,
  note,
}: {
  name: string
  value: string
  level?: Checkpoint['risk']['level']
  note?: string
}) {
  return (
    <div
      role="row"
      className="col-span-3 grid grid-cols-subgrid items-start border-t border-line py-1.5 @max-[22rem]:col-span-2"
    >
      <div role="rowheader" className="min-w-0 pr-3 text-small text-ink-2">
        {name}
      </div>
      <div
        role="cell"
        className={`min-w-0 pr-3 text-body font-medium tabular-nums ${level || note ? '' : '@min-[22rem]:col-span-2'}`}
      >
        {value}
      </div>
      {level || note ? (
        <div role="cell" className="min-w-0 text-small @max-[22rem]:col-span-2 @max-[22rem]:pt-0.5">
          {level ? <RiskLabel level={level} className="font-normal" /> : null}
          {note ? <span className="block text-ink-2">{note}</span> : null}
        </div>
      ) : null}
    </div>
  )
}

export function CheckpointDetail({ checkpoint, loadWeightLb, zonesDiffer }: Props) {
  const { risk, weather } = checkpoint
  const { data: rules } = useRules(loadWeightLb)
  const factors = [...risk.factors].sort(
    (a, b) => FACTOR_ORDER.indexOf(a.condition) - FACTOR_ORDER.indexOf(b.condition),
  )
  const windFactor = factors.find(isWind)
  const factorRow = (factor: Factor) => (
    <Row
      key={factor.condition}
      name={CONDITION_NAME[factor.condition]}
      value={factorValue(factor.condition, factor.value, factor.unit)}
      level={factor.level}
      note={CONDITION_NOTE[factor.condition]}
    />
  )
  const rule = rules && windFactor?.load_rule_applied ? loadRuleForWind(rules, windFactor.value) : undefined
  const drivers = driverText(risk.drivers)
  const eta = Date.parse(checkpoint.eta_utc)

  return (
    <div className="@container space-y-3 text-body">
      <div className="space-y-1">
        <RiskLabel level={risk.level} className="text-title font-semibold" />
        <p>{risk.summary}</p>
        {risk.level === 'no_travel' ? (
          <p className="text-small text-ink-2">
            No Travel is modelled weather risk, not a legal prohibition or official closure.
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-x-4 text-small">
        <span>{weather.description}</span>
        <span className="whitespace-nowrap tabular-nums">{formatNumber(weather.temperature_f, 1)} °F</span>
      </div>
      <div
        role="table"
        aria-label="Weather factors at this checkpoint"
        className="grid grid-cols-[minmax(5rem,32%)_minmax(4.5rem,30%)_minmax(5rem,1fr)] @max-[22rem]:grid-cols-2"
      >
        {factors.filter(isWind).map(factorRow)}
        <Row name="Wind gust" value={`${formatNumber(weather.gust_mph, 1)} mph`} note="Context only" />
        {factors.filter((factor) => !isWind(factor)).map(factorRow)}
        <Row name="Drivers" value={drivers} />
      </div>
      {rule ? <p>{firedRuleSentence(rule, loadWeightLb)}</p> : null}
      <dl className="space-y-0.5 text-small">
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-ink-2">Represents</dt>
          <dd className="tabular-nums">
            miles {formatNumber(checkpoint.window_start_mile, 1)}–
            {formatNumber(checkpoint.window_end_mile, 1)}
          </dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-ink-2">Forecast at estimated arrival</dt>
          <dd className="tabular-nums">
            {formatFullWhen(checkpoint.eta_utc, checkpoint.timezone)}
            {zonesDiffer ? `, ${formatUtcOffset(checkpoint.timezone, eta)}` : ''}
          </dd>
        </div>
      </dl>
    </div>
  )
}
