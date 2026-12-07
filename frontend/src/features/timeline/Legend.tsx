import { useCallback, useState } from 'react'

import type { PlanResponse, RiskCondition, RulesResponse } from '../../api/types'
import { InfoPopover } from '../../components/ui/InfoPopover'
import { formatInt } from '../../lib/format'
import { frameTimeMs } from '../../lib/frames'
import { LEVEL_LABEL, RISK_LEVELS } from '../../lib/risk'
import { bandEdges, formatEdge, openEdgeLabel } from '../../lib/rules'
import { formatUtcOffset, formatZoneName } from '../../lib/time'
import { LAST_HOUR } from '../heatmap/playback'
import { type HeatmapModeConfig, rampGradientCss } from '../heatmap/ramps'

export const CAPTION = 'Corridor weather at this hour, not at checkpoint ETAs.'

interface Props {
  mode: HeatmapModeConfig
  rules: RulesResponse | undefined
  loadWeightLb: number
  plan: PlanResponse
  /** Phones leave the explanatory sentence inside help, so the dock can be one row shorter. */
  compactCaption?: boolean
}

const SEGMENT_PERCENT = 100 / RISK_LEVELS.length
const SCORE_TICKS = [1, 2, 3, 4]

/**
 * The names sit under their own segments while each fits the segment's width at the current text size. When one
 * does not, a name would drift under another band's colour, so they become a wrapped list of swatch and name.
 * An invisible row of the same names measures them, since the visible ones change with the choice.
 */
function useNamesFit() {
  const [fit, setFit] = useState(true)
  const ref = useCallback((group: HTMLElement | null) => {
    const bar = group?.firstElementChild
    const measure = group?.lastElementChild
    if (!bar || !measure) {
      return
    }
    const update = () => {
      const segment = bar.getBoundingClientRect().width / RISK_LEVELS.length
      setFit([...measure.children].every((name) => name.getBoundingClientRect().width <= segment))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(bar)
    for (const name of measure.children) {
      observer.observe(name)
    }
    return () => {
      observer.disconnect()
    }
  }, [])
  return [fit, ref] as const
}

/** One segment per level; ticks at the scores where a level hands over to the next. */
function RiskScale({ mode }: { mode: HeatmapModeConfig }) {
  const [fit, ref] = useNamesFit()
  return (
    <div ref={ref} role="group" aria-label="Risk levels by score">
      <div className="relative h-1.5 rounded-full" style={{ backgroundImage: rampGradientCss(mode.ramp) }}>
        {SCORE_TICKS.map((score) => (
          <span
            key={score}
            className="absolute -top-0.5 h-2.5 w-px bg-surface"
            style={{ left: `${(score * SEGMENT_PERCENT).toString()}%` }}
          />
        ))}
      </div>
      {fit ? (
        <ul className="mt-0.5 grid grid-cols-5 text-center text-caption text-ink-2">
          {RISK_LEVELS.map((level) => (
            <li key={level}>{LEVEL_LABEL[level]}</li>
          ))}
        </ul>
      ) : (
        <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-caption text-ink-2">
          {RISK_LEVELS.map((level, index) => (
            <li key={level} className="flex items-center gap-1">
              <span
                aria-hidden="true"
                className="h-1.5 w-4 rounded-full"
                style={{
                  backgroundImage: rampGradientCss(mode.ramp),
                  backgroundSize: `${(RISK_LEVELS.length * 100).toString()}% 100%`,
                  backgroundPosition: `${((index / (RISK_LEVELS.length - 1)) * 100).toString()}% 0`,
                }}
              />
              {LEVEL_LABEL[level]}
            </li>
          ))}
        </ul>
      )}
      <ul aria-hidden="true" className="invisible flex h-0 overflow-hidden text-caption whitespace-nowrap">
        {RISK_LEVELS.map((level) => (
          <li key={level} className="px-0.5">
            {LEVEL_LABEL[level]}
          </li>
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

function RampScale({ mode, rules, loadWeightLb }: Pick<Props, 'mode' | 'rules' | 'loadWeightLb'>) {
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
  const openLabel = openEdgeLabel(bands, condition)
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
              {value === openFrom && openLabel ? openLabel : formatEdge(value, condition)}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

function Help({ mode, plan }: { mode: HeatmapModeConfig; plan: PlanResponse }) {
  const zone = plan.inputs.origin.timezone
  const startMs = Date.parse(plan.heatmap_start_utc)
  const endMs = frameTimeMs(plan.heatmap_start_utc, LAST_HOUR)
  const startOffset = formatUtcOffset(zone, startMs)
  const endOffset = formatUtcOffset(zone, endMs)
  const offset = startOffset === endOffset ? startOffset : `${startOffset} to ${endOffset}`
  return (
    <InfoPopover label="About this legend">
      <div className="space-y-2">
        <p>{CAPTION}</p>
        <p>
          Times use the origin&rsquo;s local time, {formatZoneName(zone, startMs)} ({offset}). Covers the area
          around all routes. The chevron shows this plan&rsquo;s estimated position.
        </p>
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

/** The scale for the active layer; phones keep the caption inside the help button so the dock stays short. */
export function Legend({ mode, rules, loadWeightLb, plan, compactCaption = false }: Props) {
  return (
    <div className="max-w-[26rem] min-w-0">
      {mode.id === 'risk' ? (
        <RiskScale mode={mode} />
      ) : (
        <RampScale mode={mode} rules={rules} loadWeightLb={loadWeightLb} />
      )}
      <div className="flex min-h-4 items-center gap-1">
        {compactCaption ? null : <p className="min-w-0 text-caption text-pretty text-ink-2">{CAPTION}</p>}
        <span className="-my-1 flex h-4 w-6 shrink-0 items-center justify-center">
          <Help mode={mode} plan={plan} />
        </span>
      </div>
    </div>
  )
}
