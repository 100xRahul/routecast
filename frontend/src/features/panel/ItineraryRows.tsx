import clsx from 'clsx'
import { Flag, Pause } from 'lucide-react'

import type { RestStop } from '../../api/types'
import { InfoPopover } from '../../components/ui/InfoPopover'
import { formatNumber } from '../../lib/format'
import { formatTimeRange } from '../../lib/time'
import { Rail, RailNode } from './Rail'

interface StopProps {
  stop: RestStop
  index: number
  active: boolean
  referenceZone: string
  onInspect: (index: number) => void
}

export function StopRow({ stop, index, active, referenceZone, onInspect }: StopProps) {
  const long = stop.type === 'rest'
  return (
    <Rail>
      <RailNode>
        <span className="flex size-5 items-center justify-center rounded-full border border-control text-ink-2">
          <Pause size={10} strokeWidth={2} aria-hidden="true" />
        </span>
      </RailNode>
      <div className="flex items-start">
        <button
          type="button"
          data-stop={index}
          aria-current={active ? 'true' : undefined}
          className={clsx(
            'min-h-11 min-w-0 flex-1 rounded-control py-2 pr-2 pl-2 text-left hover:bg-hover',
            active && 'bg-selected',
          )}
          onClick={() => {
            onInspect(index)
          }}
        >
          <span className="block text-body font-medium">
            {long ? 'Modelled 10-hour rest' : 'Modelled 30-minute break'}, mile {formatNumber(stop.mile, 1)}
          </span>
          <span className="block text-small text-ink-2 tabular-nums">
            {formatTimeRange(stop.start_utc, stop.end_utc, stop.timezone, {
              withZone: stop.timezone !== referenceZone,
            })}
          </span>
        </button>
        <span className="flex min-h-11 items-center">
          <InfoPopover label="About this stop">
            Simplified HOS estimate, not compliance proof. Not verified parking.
          </InfoPopover>
        </span>
      </div>
    </Rail>
  )
}

export function EndRow({
  label,
  time,
  place,
  last,
}: {
  label: string
  time: string
  place: string
  last?: boolean
}) {
  return (
    <Rail last={last}>
      <RailNode>
        {last ? (
          <Flag size={14} strokeWidth={1.5} aria-hidden="true" />
        ) : (
          <span className="size-3 rounded-full bg-ink" />
        )}
      </RailNode>
      <div className="py-2 pl-2">
        <p className="text-body">
          <span className="font-semibold">{label}</span> <span className="tabular-nums">{time}</span>
        </p>
        <p className="text-small text-ink-2">{place}</p>
      </div>
    </Rail>
  )
}

export function DayHeader({ children }: { children: string }) {
  return (
    <li className="pt-2 pl-7">
      <h3 className="py-1 pl-2 text-small font-semibold text-ink-2">{children}</h3>
    </li>
  )
}
