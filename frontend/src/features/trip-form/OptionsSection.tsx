import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { Button, Disclosure, DisclosurePanel, Heading } from 'react-aria-components'

import { ERROR, LABEL } from '../../components/ui/field'
import { Segmented } from '../../components/ui/Segmented'
import { Toggle } from '../../components/ui/Toggle'
import type { IntervalMiles } from './validation'

interface Props {
  intervalMiles: IntervalMiles
  applyHos: boolean
  onInterval: (value: IntervalMiles) => void
  onHos: (value: boolean) => void
  defaultOpen: boolean
  error?: string
}

const INTERVALS = [
  { value: 10, label: '10 mi' },
  { value: 25, label: '25 mi' },
  { value: 50, label: '50 mi' },
] as const satisfies readonly { value: IntervalMiles; label: string }[]

export function OptionsSection({ intervalMiles, applyHos, onInterval, onHos, defaultOpen, error }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <Disclosure isExpanded={open || Boolean(error)} onExpandedChange={setOpen} className="group">
      <Heading className="m-0">
        <Button
          slot="trigger"
          className="flex h-9 w-full items-center justify-between rounded-control text-body font-medium text-ink hovered:bg-hover"
        >
          Options
          <ChevronDown
            size={16}
            strokeWidth={1.5}
            aria-hidden="true"
            className="transition-transform duration-150 motion-reduce:transition-none group-data-[expanded]:rotate-180"
          />
        </Button>
      </Heading>
      <DisclosurePanel>
        <div className="space-y-4 pt-3 pb-1">
          <div>
            <span className={LABEL} id="spacing-label">
              Checkpoint spacing
            </span>
            <Segmented
              label="Checkpoint spacing"
              options={INTERVALS}
              value={intervalMiles}
              onChange={onInterval}
            />
            {error ? (
              <p role="alert" className={ERROR}>
                {error}
              </p>
            ) : null}
          </div>
          <Toggle isSelected={applyHos} onChange={onHos}>
            <span className="block font-medium">Hours of service breaks</span>
            <span className="block text-small text-ink-3">
              Simplified fresh-driver estimate, not compliance proof. 30-minute break after 8 driving hours,
              10-hour rest after 11.
            </span>
          </Toggle>
        </div>
      </DisclosurePanel>
    </Disclosure>
  )
}
