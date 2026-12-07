import type { ReactNode } from 'react'

import type { RiskCondition, RulesResponse } from '../../api/types'
import { InfoPopover } from '../../components/ui/InfoPopover'
import { formatInt } from '../../lib/format'
import { LEVEL_LABEL, RISK_LEVELS, riskVar } from '../../lib/risk'
import { bandEdges, formatEdge } from '../../lib/rules'
import { type HeatmapModeConfig, rampGradientCss } from '../heatmap/ramps'

export const CAPTION = 'Corridor weather at this hour, not at checkpoint ETAs.'

interface Props {
  mode: HeatmapModeConfig
  rules: RulesResponse | undefined
  loadWeightLb: number
  /** Shown in place of the scale when the corridor forecast could not load. */
  fallback?: ReactNode
}

const SEGMENT_PERCENT = 100 / RISK_LEVELS.length
const RISK_BAR = `linear-gradient(to right, ${RISK_LEVELS.map(
  (level, i) => `${riskVar(level)} ${((i + 0.5) * SEGMENT_PERCENT).toString()}%`,
).join(', ')})`
const SCORE_TICKS = [1, 2, 3, 4]

/** One segment per level; ticks at the scores where a level hands over to the next. */
function RiskScale() {
  return (
    <div role="group" aria-label="Risk levels by score">
      <div className="relative h-1.5 rounded-full" style={{ backgroundImage: RISK_BAR }}>
        {SCORE_TICKS.map((score) => (
          <span
            key={score}
            className="absolute -top-0.5 h-2.5 w-px bg-surface"
            style={{ left: `${(score * SEGMENT_PERCENT).toString()}%` }}
          />
        ))}
      </div>
      <ul className="mt-0.5 grid grid-cols-[repeat(auto-fit,minmax(3.5rem,1fr))] text-center text-caption text-ink-2">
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

function RampScale({ mode, rules, loadWeightLb }: Omit<Props, 'fallback'>) {
  const condition = mode.id === 'risk' ? null : mode.id
  if (!condition) {
    return null
  }
  const { ramp } = mode
  const bands = rules?.conditions[condition].bands ?? []
  const edges = bandEdges(bands).filter((edge) => edge <= ramp.max)
  const name =
    condition === 'wind'
      ? `${CONDITION_NAME.wind}, levels for ${formatInt(loadWeightLb)} lb cargo`
      : CONDITION_NAME[condition]
  // Only edges the rules return get a number. The ramp's far end is where the colours stop, not a threshold, so it
  // has none, and the last edge reads open-ended because its band has no upper limit.
  const ticks = bands.length > 0 ? [ramp.min, ...edges] : []
  const openFrom = bands.at(-1)?.to === null ? edges.at(-1) : undefined
  const percent = (value: number) => `${(((value - ramp.min) / (ramp.max - ramp.min)) * 100).toString()}%`
  return (
    <div role="group" aria-label={`${name}, ${ramp.unit}`}>
      <p className="truncate text-caption text-ink-2">
        {name} ({ramp.unit})
      </p>
      <div
        className="relative mx-3 mb-4 h-2 rounded-full border border-line"
        style={{ backgroundImage: rampGradientCss(ramp) }}
      >
        {ticks.map((value) => (
          <span key={value} className="absolute top-0 h-2" style={{ left: percent(value) }}>
            <span className="absolute -top-0.5 h-3 w-px bg-ink-3" />
            <span className="absolute top-3 -translate-x-1/2 text-caption text-ink-2 tabular-nums">
              {formatEdge(value, condition)}
              {value === openFrom ? '+' : null}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

function Help({ mode }: { mode: HeatmapModeConfig }) {
  return (
    <InfoPopover label="About this legend">
      <div className="space-y-2">
        <p>Covers the area around all routes. The chevron shows this plan&rsquo;s estimated position.</p>
        {mode.id === 'risk' ? (
          <p>
            Ticks mark scores 1, 2, 3 and 4. No Travel is modelled weather risk, not a legal prohibition or
            official closure.
          </p>
        ) : (
          <p>Ticks mark the thresholds where the risk level changes.</p>
        )}
      </div>
    </InfoPopover>
  )
}

/** The scale for the active layer, the caption that says what a frame is, and the longer note behind a help button. */
export function Legend({ mode, rules, loadWeightLb, fallback }: Props) {
  let scale: ReactNode = fallback
  if (!fallback) {
    scale =
      mode.id === 'risk' ? <RiskScale /> : <RampScale mode={mode} rules={rules} loadWeightLb={loadWeightLb} />
  }
  return (
    <div className="max-w-[26rem] min-w-0">
      {scale}
      <div className="flex min-h-4 items-center gap-1">
        <p className="min-w-0 text-caption text-pretty text-ink-2">{CAPTION}</p>
        <span className="-my-1 size-6 shrink-0">
          <Help mode={mode} />
        </span>
      </div>
    </div>
  )
}
