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
  /** 44 px options for controls that are used while scrubbing. */
  tall?: boolean
}

const SIZE = { tall: 'h-11 min-w-12 px-2', normal: 'h-9 min-w-12 px-2' } as const

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  isDisabled,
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
      className="inline-flex max-w-full rounded-control border border-control p-0.5"
    >
      {options.map((option) => (
        <ToggleButton
          key={option.value}
          id={option.value}
          className={clsx(
            'rounded-[4px] font-medium',
            SIZE[tall ? 'tall' : 'normal'],
            'text-ink-2 transition-colors duration-150 not-selected:hovered:text-ink selected:bg-inverse selected:text-on-inverse unavailable:opacity-50',
          )}
        >
          {option.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}
