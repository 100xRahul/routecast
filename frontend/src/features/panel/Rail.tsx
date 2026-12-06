import clsx from 'clsx'
import type { ReactNode } from 'react'

export function Rail({ children, last }: { children: ReactNode; last?: boolean }) {
  return (
    <li className="relative pl-7">
      <span
        aria-hidden="true"
        className={clsx('absolute top-0 left-[11px] w-px bg-line', last ? 'h-5' : 'bottom-0')}
      />
      {children}
    </li>
  )
}

export function RailNode({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="absolute top-3 left-0 flex size-6 items-center justify-center rounded-full bg-surface"
    >
      {children}
    </span>
  )
}
