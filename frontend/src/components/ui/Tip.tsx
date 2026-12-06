import type { ReactNode } from 'react'
import { Tooltip, TooltipTrigger } from 'react-aria-components'

export function Tip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <TooltipTrigger delay={400} closeDelay={0}>
      {children}
      <Tooltip
        offset={6}
        className="rounded-control border border-line bg-surface px-2 py-1 text-caption text-ink shadow-float"
      >
        {label}
      </Tooltip>
    </TooltipTrigger>
  )
}
