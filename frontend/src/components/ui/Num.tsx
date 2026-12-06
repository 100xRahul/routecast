import clsx from 'clsx'

interface Props {
  value: string
  unit?: string
  className?: string
}

/** A figure with its unit set smaller and secondary beside it. */
export function Num({ value, unit, className }: Props) {
  return (
    <span className={clsx('whitespace-nowrap tabular-nums', className)}>
      {value}
      {unit ? <span className="ml-0.5 text-caption font-normal text-ink-2">{unit}</span> : null}
    </span>
  )
}
