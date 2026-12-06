import { useRules } from '../../api/hooks'
import type { Checkpoint, RiskCondition, RiskFactor } from '../../api/types'
import { RiskLabel } from '../../components/ui/RiskLabel'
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
  snow: 'Snowfall rate, not accumulation',
}

const DRIVER_NAME: Record<RiskCondition, string> = { wind: 'wind', rain: 'rain', snow: 'snow' }

const CONDITION_NOTE: Partial<Record<RiskCondition, string>> = { wind: 'Used for classification' }

const factorValue = (factor: RiskFactor) =>
  `${formatNumber(factor.value, factor.condition === 'wind' ? 0 : 2)} ${factor.unit}`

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
    <tr className="border-t border-line align-top">
      <th scope="row" className="py-1.5 pr-3 text-left text-small font-normal text-ink-2">
        {name}
      </th>
      <td className="py-1.5 pr-3 text-body font-medium tabular-nums">{value}</td>
      <td className="py-1.5 text-small">
        {level ? <RiskLabel level={level} className="font-normal" /> : null}
        {note ? <span className="block text-ink-2">{note}</span> : null}
      </td>
    </tr>
  )
}

export function CheckpointDetail({ checkpoint, loadWeightLb, zonesDiffer }: Props) {
  const { risk, weather } = checkpoint
  const { data: rules } = useRules(loadWeightLb)
  const windFactor = risk.factors.find((factor) => factor.condition === 'wind')
  const rule = rules && windFactor?.load_rule_applied ? loadRuleForWind(rules, windFactor.value) : undefined
  const drivers = risk.drivers.map((condition) => DRIVER_NAME[condition])
  const eta = Date.parse(checkpoint.eta_utc)

  return (
    <div className="space-y-3 text-body">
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
        <span className="tabular-nums">{formatNumber(weather.temperature_f, 0)} °F</span>
      </div>
      <table className="w-full">
        <caption className="sr-only">Weather factors at this checkpoint</caption>
        <tbody>
          {risk.factors.map((factor) => (
            <Row
              key={factor.condition}
              name={CONDITION_NAME[factor.condition]}
              value={factorValue(factor)}
              level={factor.level}
              note={CONDITION_NOTE[factor.condition]}
            />
          ))}
          <Row name="Wind gust" value={`${formatNumber(weather.gust_mph, 0)} mph`} note="Context only" />
          <Row name="Drivers" value={drivers.length ? drivers.join(' and ') : 'None'} />
        </tbody>
      </table>
      {rule ? <p>{firedRuleSentence(rule, loadWeightLb)}</p> : null}
      <dl className="space-y-0.5 text-small">
        <div className="flex gap-2">
          <dt className="text-ink-2">Represents</dt>
          <dd className="tabular-nums">
            miles {formatNumber(checkpoint.window_start_mile, 0)} to{' '}
            {formatNumber(checkpoint.window_end_mile, 0)}
          </dd>
        </div>
        <div className="flex gap-2">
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
