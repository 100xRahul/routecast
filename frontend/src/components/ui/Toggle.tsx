import clsx from 'clsx'
import type { ReactNode } from 'react'
import { SwitchButton, SwitchField } from 'react-aria-components'

interface Props {
  isSelected: boolean
  onChange: (selected: boolean) => void
  compact?: boolean
  className?: string
  children: ReactNode
}

export function Toggle({ isSelected, onChange, compact = false, className, children }: Props) {
  return (
    <SwitchField isSelected={isSelected} onChange={onChange} className={className}>
      <SwitchButton
        className={clsx(
          'group flex cursor-pointer text-ink',
          compact ? 'min-h-6 items-center gap-2 text-small' : 'items-start gap-3 text-body',
        )}
      >
        <span
          className={clsx(
            'flex shrink-0 items-center rounded-full border border-control p-0.5 group-data-[selected]:border-transparent group-data-[selected]:bg-inverse',
            compact ? 'h-5 w-8' : 'mt-0.5 h-6 w-10',
          )}
        >
          <span
            className={clsx(
              'rounded-full bg-control transition-transform duration-150 group-data-[selected]:bg-on-inverse',
              compact
                ? 'size-3 group-data-[selected]:translate-x-3'
                : 'size-4 group-data-[selected]:translate-x-4',
            )}
          />
        </span>
        <span>{children}</span>
      </SwitchButton>
    </SwitchField>
  )
}
