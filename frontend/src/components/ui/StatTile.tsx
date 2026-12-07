import clsx from 'clsx'
import type { ReactNode } from 'react'

import type { RiskLevel } from '../../api/types'
import { riskVar } from '../../lib/risk'

interface Props {
  label: string
  value: ReactNode
  icon?: ReactNode
  /** A risk-tinted tile; neutral tiles use the quiet surface. */
  tone?: RiskLevel
  /** A small affordance belonging to the label, usually an info button. */
  action?: ReactNode
  className?: string
}

/** One labelled value, large enough to scan and narrow enough to wrap as text grows. */
export function StatTile({ label, value, icon, tone, action, className }: Props) {
  const tint = tone ? riskVar(tone) : null
  return (
    <div
      className={clsx(
        'min-w-0 flex-1 basis-[5rem] rounded-control border px-2 py-1.5',
        tone ? 'border-transparent' : 'border-line bg-hover',
        className,
      )}
      style={
        tint
          ? {
              backgroundColor: `color-mix(in srgb, ${tint} 10%, var(--surface))`,
              borderColor: `color-mix(in srgb, ${tint} 32%, var(--line))`,
            }
          : undefined
      }
    >
      <span className="flex items-center gap-1 text-caption text-ink-2">
        {icon}
        <span className="min-w-0 flex-1">{label}</span>
        {action}
      </span>
      <span className="mt-0.5 block text-title font-semibold break-words tabular-nums">{value}</span>
    </div>
  )
}
