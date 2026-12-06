import clsx from 'clsx'
import type { Ref } from 'react'
import { Button as AriaButton, type ButtonProps } from 'react-aria-components'

interface Props extends Omit<ButtonProps, 'className'> {
  variant?: 'primary' | 'secondary' | 'quiet'
  size?: 'md' | 'lg'
  className?: string
  ref?: Ref<HTMLButtonElement>
}

const VARIANT = {
  primary: 'bg-inverse text-on-inverse font-semibold hovered:opacity-90 pressed:opacity-80',
  secondary: 'border border-control text-ink font-medium hovered:bg-hover pressed:bg-selected',
  quiet: 'text-ink-2 font-medium hovered:bg-hover hovered:text-ink pressed:bg-selected',
}

const SIZE = { md: 'h-9 px-3', lg: 'h-11 px-4 text-title' }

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
