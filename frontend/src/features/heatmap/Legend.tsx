import { LEVEL_COLOR, LEVEL_LABEL, RISK_LEVELS } from '../../lib/risk'
import { type HeatmapModeConfig, rampGradientCss } from './ramps'

export function Legend({ mode }: { mode: HeatmapModeConfig }) {
  if (mode.id === 'risk') {
    return (
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-700" aria-label="Risk legend">
        {RISK_LEVELS.map((level) => (
          <li key={level} className="flex items-center gap-1.5">
            <span className="size-3 rounded-sm" style={{ backgroundColor: LEVEL_COLOR[level] }} />
            {LEVEL_LABEL[level]}
          </li>
        ))}
      </ul>
    )
  }
  const { ramp } = mode
  return (
    <div className="flex items-center gap-2 text-xs text-slate-700" aria-label={`${mode.label} legend`}>
      <span className="tabular-nums">{ramp.min}</span>
      <span
        className="h-2.5 w-40 rounded-full border border-slate-200"
        style={{ backgroundImage: rampGradientCss(ramp) }}
      />
      <span className="tabular-nums">
        {ramp.max} {ramp.unit}
      </span>
    </div>
  )
}
