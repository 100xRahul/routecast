import type { Checkpoint, RiskCondition, RiskFactor } from '../../api/types'
import { RiskLabel } from '../../components/ui/RiskLabel'
import { formatInt, formatNumber } from '../../lib/format'
import { loadRuleForWind } from '../../lib/rules'
import { formatWhen } from '../../lib/time'

interface Props {
  checkpoint: Checkpoint
  routeId: string
  loadWeightLb: number
  zonesDiffer: boolean
}

const CONDITION_NAME: Record<RiskCondition, string> = {
  wind: 'Sustained wind',
  rain: 'Rain rate',
  snow: 'Snowfall rate',
}

function factorValue(factor: RiskFactor): string {
  return `${formatNumber(factor.value, factor.condition === 'wind' ? 0 : 2)} ${factor.unit}`
}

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

export function CheckpointDetail({ checkpoint, routeId, loadWeightLb, zonesDiffer }: Props) {
  const { risk, weather } = checkpoint
  const windFactor = risk.factors.find((factor) => factor.condition === 'wind')
  const rule = windFactor?.load_rule_applied ? loadRuleForWind(windFactor.value) : undefined
  const drivers = risk.drivers.map((condition) => CONDITION_NAME[condition].toLowerCase())

  return (
    <div className="space-y-3 text-body">
      <div className="space-y-1">
        <RiskLabel level={risk.level} className="text-title font-semibold" />
        <p>{risk.summary}</p>
        <p className="text-small text-ink-2">{weather.description}</p>
        {risk.level === 'no_travel' ? (
          <p className="text-small text-ink-2">
            No Travel is modelled weather risk, not a legal prohibition or official closure.
          </p>
        ) : null}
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
              note={factor.condition === 'wind' ? 'Used for classification' : undefined}
            />
          ))}
          <Row name="Wind gust" value={`${formatNumber(weather.gust_mph, 0)} mph`} note="Context only" />
          <Row name="Temperature" value={`${formatNumber(weather.temperature_f, 0)} °F`} />
        </tbody>
      </table>
      {drivers.length ? (
        <p className="text-small text-ink-2">Sets the level: {drivers.join(' and ')}.</p>
      ) : null}
      {rule ? (
        <p>
          Load rule applied: cargo {formatInt(loadWeightLb)} lb is above the {formatInt(rule.aboveLb)} lb
          limit for {rule.fromMph.toString()} to {rule.toMph.toString()} mph sustained wind.
        </p>
      ) : null}
      <dl className="space-y-0.5 text-small">
        <div className="flex gap-2">
          <dt className="text-ink-2">Route {routeId}, mile</dt>
          <dd className="tabular-nums">
            {formatNumber(checkpoint.mile, 1)}, covering {formatNumber(checkpoint.window_start_mile, 1)} to{' '}
            {formatNumber(checkpoint.window_end_mile, 1)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-ink-2">Forecast at estimated arrival</dt>
          <dd className="tabular-nums">
            {formatWhen(checkpoint.eta_utc, checkpoint.timezone, { withOffset: zonesDiffer })}
          </dd>
        </div>
      </dl>
    </div>
  )
}
