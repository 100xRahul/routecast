import type { RiskLevel } from '../api/types'
import { LEVEL_LABEL, riskVar } from '../lib/risk'

export function RiskPill({ level }: { level: RiskLevel }) {
  return (
    <span
      className="inline-block rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap"
      style={{ backgroundColor: riskVar(level), color: 'var(--surface)' }}
    >
      {LEVEL_LABEL[level]}
    </span>
  )
}
