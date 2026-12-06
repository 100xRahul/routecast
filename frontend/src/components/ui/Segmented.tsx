import clsx from 'clsx'
import { ToggleButton, ToggleButtonGroup } from 'react-aria-components'

interface Option<T extends string | number> {
  value: T
  label: string
}

interface Props<T extends string | number> {
  label: string
  options: readonly Option<T>[]
  value: T
  onChange: (value: T) => void
  isDisabled?: boolean
  compact?: boolean
  /** 44 px options for controls that are used while scrubbing. */
  tall?: boolean
}

const SIZE = {
  tall: 'h-11 min-w-14 px-3',
  compact: 'h-7 min-w-12 px-2 text-small',
  normal: 'h-9 min-w-14 px-3',
} as const

function sizeOf(tall: boolean, compact: boolean): keyof typeof SIZE {
  if (tall) {
    return 'tall'
  }
  return compact ? 'compact' : 'normal'
}

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  isDisabled,
  compact = false,
  tall = false,
}: Props<T>) {
  return (
    <ToggleButtonGroup
      aria-label={label}
      selectionMode="single"
      disallowEmptySelection
      isDisabled={isDisabled}
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const [key] = keys
        const match = options.find((option) => option.value === key)
        if (match) {
          onChange(match.value)
        }
      }}
      className="inline-flex rounded-control border border-control p-0.5"
    >
      {options.map((option) => (
        <ToggleButton
          key={option.value}
          id={option.value}
          className={clsx(
            'rounded-[4px] font-medium',
            SIZE[sizeOf(tall, compact)],
            'text-ink-2 transition-colors duration-150 not-selected:hovered:text-ink selected:bg-inverse selected:text-on-inverse unavailable:opacity-50',
          )}
        >
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}
