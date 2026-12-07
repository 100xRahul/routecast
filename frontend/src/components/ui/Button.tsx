import clsx from 'clsx'
import type { Ref } from 'react'
import { Button as AriaButton, type ButtonProps } from 'react-aria-components'

interface Props extends Omit<ButtonProps, 'className'> {
  variant?: 'primary' | 'secondary' | 'quiet'
  size?: 'sm' | 'md' | 'lg' | 'icon' | 'text' | 'wrap' | 'stack' | 'bar'
  className?: string
  ref?: Ref<HTMLButtonElement>
}

const VARIANT = {
  primary: 'bg-inverse text-on-inverse font-semibold hovered:opacity-90 pressed:opacity-80',
  secondary: 'border border-control text-ink font-medium hovered:bg-hover pressed:bg-selected',
  quiet: 'text-ink-2 font-medium hovered:bg-hover hovered:text-ink pressed:bg-selected',
}

// Sizes that drop `md`'s padding or height are variants of their own: overriding it with a class loses to source order.
const SIZE = {
  sm: 'h-7 px-2 text-small',
  md: 'h-9 px-3 max-lg:h-11 pointer-coarse:h-11',
  lg: 'h-11 px-4 text-title',
  icon: 'size-11 shrink-0 px-0',
  text: 'min-h-9 px-0 py-1 max-lg:min-h-11 pointer-coarse:min-h-11',
  // A 44 px target whose label sets the height once the text outgrows it, in rems so two lines never overlap. Half the
  // bar is the basis and the label's longest word the floor: in a wrapping row a button that needs more than half
  // pushes its neighbour to the next line.
  bar: 'min-h-[44px] min-w-min grow basis-[calc(50%-0.5rem)] px-3 py-0.5 text-center text-body/[1.125rem]',
  stack: 'h-11 shrink-0 flex-col gap-0 px-1 text-small leading-4',
  wrap: 'min-h-9 px-3 py-1.5 text-left max-lg:min-h-11 pointer-coarse:min-h-11',
}

export function Button({ variant = 'secondary', size = 'md', className, ...props }: Props) {
  return (
    <AriaButton
      {...props}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-control transition-colors duration-150 ease-out-quart unavailable:cursor-not-allowed unavailable:opacity-50',
        VARIANT[variant],
        SIZE[size],
        className,
      )}
    />
  )
}
