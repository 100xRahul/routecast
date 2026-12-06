import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button as AriaButton, Dialog, DialogTrigger, Popover } from 'react-aria-components'

interface Props {
  label: string
  children: ReactNode
}

export function InfoPopover({ label, children }: Props) {
  return (
    <DialogTrigger>
      <AriaButton
        aria-label={label}
        className="-m-2.5 inline-flex size-11 items-center justify-center rounded-control text-ink-2 hovered:text-ink lg:-m-1.5 lg:size-8"
      >
        <Info size={16} strokeWidth={1.5} aria-hidden="true" />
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
