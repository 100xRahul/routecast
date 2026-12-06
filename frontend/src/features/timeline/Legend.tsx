import clsx from 'clsx'

import type { RiskCondition, RulesResponse } from '../../api/types'
import { Shape } from '../../components/ui/Shape'
import { formatInt, formatNumber } from '../../lib/format'
import { LEVEL_LABEL, RISK_LEVELS, riskVar } from '../../lib/risk'
import { bandEdges } from '../../lib/rules'
import { type HeatmapModeConfig, rampGradientCss } from '../heatmap/ramps'

interface Props {
  mode: HeatmapModeConfig
  rules: RulesResponse | undefined
  loadWeightLb: number
  compact: boolean
}

const SEGMENT_PERCENT = 100 / RISK_LEVELS.length
const RISK_BAR = `linear-gradient(to right, ${RISK_LEVELS.map(
  (level, i) => `${riskVar(level)} ${((i + 0.5) * SEGMENT_PERCENT).toString()}%`,
).join(', ')})`

/** One segment per level; ticks at the scores where a level hands over to the next. */
function RiskScale({ compact }: { compact: boolean }) {
  if (compact) {
    return (
      <ul className="flex items-center gap-3" aria-label="Risk levels">
        {RISK_LEVELS.map((level) => (
          <li key={level} className="flex items-center gap-1 whitespace-nowrap">
            <Shape level={level} size={12} />
            {LEVEL_LABEL[level]}
          </li>
        ))}
      </ul>
    )
  }
  return (
    <div className="w-full max-w-md" role="group" aria-label="Risk levels by score">
      <div className="relative h-4 text-caption text-ink-3 tabular-nums" aria-hidden="true">
        {[1, 2, 3, 4].map((score) => (
          <span
            key={score}
            className="absolute -translate-x-1/2"
            style={{ left: `${(score * SEGMENT_PERCENT).toString()}%` }}
          >
            {score}
          </span>
        ))}
      </div>
      <div className="relative h-2 rounded-full" style={{ backgroundImage: RISK_BAR }}>
        {[1, 2, 3, 4].map((score) => (
          <span
            key={score}
            className="absolute -top-0.5 h-3 w-px bg-surface"
            style={{ left: `${(score * SEGMENT_PERCENT).toString()}%` }}
          />
        ))}
      </div>
      <ul className="grid grid-cols-5 text-center text-caption text-ink-2">
        {RISK_LEVELS.map((level) => (
          <li key={level}>{LEVEL_LABEL[level]}</li>
        ))}
      </ul>
    </div>
  )
}

const CONDITION_NAME: Record<RiskCondition, string> = {
  wind: 'Sustained wind',
  rain: 'Rain',
  snow: 'Snowfall rate',
}

function RampScale({ mode, rules, loadWeightLb, compact }: Props) {
  const condition = mode.id === 'risk' ? null : mode.id
  if (!condition) {
    return null
  }
  const { ramp } = mode
  const edges = rules ? bandEdges(rules.conditions[condition].bands).filter((edge) => edge <= ramp.max) : []
  const name =
    condition === 'wind'
      ? `${CONDITION_NAME.wind}, levels for ${formatInt(loadWeightLb)} lb cargo`
      : CONDITION_NAME[condition]
  const percent = (value: number) => `${(((value - ramp.min) / (ramp.max - ramp.min)) * 100).toString()}%`
  return (
    <div
      className={clsx('flex', compact ? 'items-center gap-x-3' : 'flex-col gap-y-1')}
      role="group"
      aria-label={`${name}, ${ramp.unit}`}
    >
      <span className="whitespace-nowrap text-caption text-ink-2">
        {name} ({ramp.unit})
      </span>
      <div
        className={clsx(
          'relative mb-4 h-2 shrink-0 rounded-full border border-line',
          compact ? 'order-first w-28' : 'w-80',
        )}
        style={{ backgroundImage: rampGradientCss(ramp) }}
      >
        {[ramp.min, ...edges, ramp.max].map((value) => (
          <span key={value} className="absolute top-0 h-2" style={{ left: percent(value) }}>
            <span className="absolute -top-0.5 h-3 w-px bg-ink-3" />
            <span className="absolute top-3 -translate-x-1/2 text-caption text-ink-2 tabular-nums">
              {formatNumber(value, condition === 'rain' ? 2 : 0)}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

export function Legend(props: Props) {
  return (
    <div className={clsx('text-caption text-ink-2', props.compact && 'overflow-x-auto whitespace-nowrap')}>
      {props.mode.id === 'risk' ? <RiskScale compact={props.compact} /> : <RampScale {...props} />}
    </div>
  )
}
