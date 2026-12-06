import type { RiskLevel } from '../../api/types'
import { riskVar } from '../../lib/risk'
import { RiskLabel } from './RiskLabel'

/** A level as neutral text on a light tint of its own colour, with its shape beside the name. */
export function LevelChip({ level }: { level: RiskLevel }) {
  return (
    <span
      className="inline-flex items-center rounded-control px-2 py-0.5 text-small"
      style={{ backgroundColor: `color-mix(in srgb, ${riskVar(level)} 14%, var(--surface))` }}
    >
      <RiskLabel level={level} />
    </span>
  )
}
