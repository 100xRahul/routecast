import type { RiskLevel } from '../api/types'
import { LEVEL_COLOR, LEVEL_LABEL, LEVEL_TEXT_ON_COLOR } from '../lib/risk'

export function RiskPill({ level }: { level: RiskLevel }) {
  return (
    <span
      className="inline-block rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap"
      style={{ backgroundColor: LEVEL_COLOR[level], color: LEVEL_TEXT_ON_COLOR[level] }}
    >
      {LEVEL_LABEL[level]}
    </span>
  )
}
