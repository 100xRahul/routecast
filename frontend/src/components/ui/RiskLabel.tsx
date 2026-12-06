import clsx from 'clsx'

import type { RiskLevel } from '../../api/types'
import { LEVEL_LABEL } from '../../lib/risk'
import { Shape } from './Shape'

interface Props {
  level: RiskLevel
  className?: string
}

export function RiskLabel({ level, className }: Props) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 whitespace-nowrap font-medium', className)}>
      <Shape level={level} />
      {LEVEL_LABEL[level]}
    </span>
  )
}
