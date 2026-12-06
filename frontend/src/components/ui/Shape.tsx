import type { RiskLevel } from '../../api/types'
import { LEVEL_SHAPE, riskVar } from '../../lib/risk'

const PATHS = {
  circle: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z',
  triangle: 'M8 2 14.5 13.5h-13Z',
  diamond: 'M8 1.5 14.5 8 8 14.5 1.5 8Z',
  octagon: 'M5.2 1.8h5.6l4 4v4.4l-4 4H5.2l-4-4V5.8Z',
}

/** The level's outline in the level's colour: shape and colour carry the same information. */
export function Shape({ level, size = 12 }: { level: RiskLevel; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className="shrink-0">
      <path d={PATHS[LEVEL_SHAPE[level]]} fill={riskVar(level)} stroke="var(--surface)" strokeWidth="1.5" />
    </svg>
  )
}
