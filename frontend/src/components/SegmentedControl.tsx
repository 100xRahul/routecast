import { useId } from 'react'

interface Option<T extends string | number> {
  value: T
  label: string
}

interface Props<T extends string | number> {
  legend: string
  options: readonly Option<T>[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
  hideLegend?: boolean
}

export function SegmentedControl<T extends string | number>({
  legend,
  options,
  value,
  onChange,
  disabled,
  hideLegend,
}: Props<T>) {
  const name = useId()
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className={hideLegend ? 'sr-only' : 'mb-1 text-xs font-medium text-slate-600'}>{legend}</legend>
      <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative cursor-pointer rounded-md px-3 py-1 text-sm font-medium text-slate-600 has-checked:bg-white has-checked:text-slate-900 has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-blue-600 has-disabled:cursor-not-allowed has-disabled:opacity-50"
          >
            <input
              type="radio"
              name={name}
              className="absolute inset-0 opacity-0"
              checked={option.value === value}
              onChange={() => {
                onChange(option.value)
              }}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
