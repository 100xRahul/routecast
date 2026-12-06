import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button as AriaButton, Dialog, DialogTrigger, Popover } from 'react-aria-components'

interface Props {
  label: string
  /** Show the label as text beside the icon instead of only naming the button. */
  showLabel?: boolean
  children: ReactNode
}

export function InfoPopover({ label, showLabel = false, children }: Props) {
  return (
    <DialogTrigger>
      <AriaButton
        aria-label={showLabel ? undefined : label}
        className={`inline-flex items-center justify-center gap-1 rounded-control text-ink-2 hovered:text-ink ${showLabel ? 'min-h-6 min-w-6' : '-m-2.5 size-11 lg:-m-1.5 lg:size-8'}`}
      >
        <Info size={16} strokeWidth={1.5} aria-hidden="true" />
        {showLabel ? <span className="text-small lg:sr-only">{label}</span> : null}
      </AriaButton>
      <Popover
        placement="bottom start"
        className="max-w-72 rounded-float border border-line bg-surface p-3 text-small text-ink shadow-float"
      >
        <Dialog className="outline-none" aria-label={label}>
          {children}
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}
