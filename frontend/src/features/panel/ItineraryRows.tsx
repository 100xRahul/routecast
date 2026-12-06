import { useVirtualizer } from '@tanstack/react-virtual'
import clsx from 'clsx'
import { ChevronRight, Flag, Pause } from 'lucide-react'
import { useRef } from 'react'

import type { Checkpoint, RestStop } from '../../api/types'
import { RiskLabel } from '../../components/ui/RiskLabel'
import { Shape } from '../../components/ui/Shape'
import { formatNumber } from '../../lib/format'
import { riskVar } from '../../lib/risk'
import type { Stretch } from '../../lib/stretches'
import { formatClock, formatTimeRange } from '../../lib/time'

const ROW_PX = 36
const MAX_VISIBLE_ROWS = 8

interface Hover {
  onCheckpoint: (index: number | null) => void
  onStretch: (stretch: Stretch | null) => void
}

export function Rail({ children, last }: { children: React.ReactNode; last?: boolean }) {
  return (
    <li className="relative pl-7">
      <span
        aria-hidden="true"
        className={clsx('absolute top-0 left-[11px] w-px bg-line', last ? 'h-5' : 'bottom-0')}
      />
      {children}
    </li>
  )
}

export function RailNode({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="absolute top-3 left-0 flex size-6 items-center justify-center rounded-full bg-surface"
    >
      {children}
    </span>
  )
}

const milesRange = (stretch: Stretch) =>
  `${Math.max(0, Math.round(stretch.startMile)).toString()}–${Math.round(stretch.endMile).toString()}`

function stretchTimes(stretch: Stretch): string {
  const first = stretch.checkpoints[0]
  const last = stretch.checkpoints[stretch.checkpoints.length - 1]
  if (!first || !last) {
    return ''
  }
  return first === last
    ? formatClock(first.eta_utc, first.timezone)
    : formatTimeRange(first.eta_utc, last.eta_utc, last.timezone)
}

interface StretchProps {
  stretch: Stretch
  open: boolean
  highlighted: boolean
  hover: Hover
  hoveredCheckpoint: number | null
  inspectedIndex: number | null
  onToggle: () => void
  onInspect: (index: number) => void
}

function CheckpointRows({
  checkpoints,
  hover,
  hoveredCheckpoint,
  inspectedIndex,
  onInspect,
}: Pick<StretchProps, 'hover' | 'hoveredCheckpoint' | 'inspectedIndex' | 'onInspect'> & {
  checkpoints: Checkpoint[]
}) {
  const scroller = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line react-hooks/incompatible-library -- the returned functions are only used inside this component's own render
  const virtual = useVirtualizer({
    count: checkpoints.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_PX,
    overscan: 6,
  })
  return (
    <div
      ref={scroller}
      className="overflow-auto"
      style={{ height: Math.min(checkpoints.length, MAX_VISIBLE_ROWS) * ROW_PX }}
    >
      <ul className="relative" style={{ height: virtual.getTotalSize() }}>
        {virtual.getVirtualItems().map((item) => {
          const cp = checkpoints[item.index]
          if (!cp) {
            return null
          }
          return (
            <li
              key={cp.index}
              className="absolute inset-x-0"
              style={{ height: ROW_PX, transform: `translateY(${item.start.toString()}px)` }}
            >
              <button
                type="button"
                data-checkpoint={cp.index}
                aria-label={`Mile ${formatNumber(cp.mile, 1)}, ${cp.risk.level.replace('_', ' ')}`}
                aria-current={inspectedIndex === cp.index ? 'true' : undefined}
                className={clsx(
                  'grid h-full w-full grid-cols-[3.25rem_6.25rem_1fr] items-center gap-x-2 rounded-control px-2 text-left text-small hover:bg-hover focus-visible:-outline-offset-2',
                  (hoveredCheckpoint === cp.index || inspectedIndex === cp.index) && 'bg-selected',
                )}
                onClick={() => {
                  onInspect(cp.index)
                }}
                onMouseEnter={() => {
                  hover.onCheckpoint(cp.index)
                }}
                onMouseLeave={() => {
                  hover.onCheckpoint(null)
                }}
                onFocus={() => {
                  hover.onCheckpoint(cp.index)
                }}
                onBlur={() => {
                  hover.onCheckpoint(null)
                }}
              >
                <span className="tabular-nums">
                  {formatNumber(cp.mile, 0)} <span className="text-caption text-ink-2">mi</span>
                </span>
                <span className="tabular-nums text-ink-2">{formatClock(cp.eta_utc, cp.timezone)}</span>
                <span className="flex items-center gap-1.5 truncate">
                  <Shape level={cp.risk.level} size={10} />
                  <span className="tabular-nums">
                    {formatNumber(cp.weather.wind_mph, 0)}{' '}
                    <span className="text-caption text-ink-2">mph wind</span>
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function StretchRow({ stretch, open, highlighted, hover, onToggle, ...rest }: StretchProps) {
  const emphasised = stretch.levelIndex >= 2
  const calm = stretch.levelIndex === 0
  return (
    <Rail>
      <RailNode>
        <Shape level={stretch.level} size={emphasised ? 16 : 12} />
      </RailNode>
      <button
        type="button"
        aria-expanded={open}
        className={clsx(
          'grid w-full grid-cols-[3.75rem_6.25rem_1fr] items-center gap-x-2 rounded-control py-2 pr-2 text-left hover:bg-hover',
          highlighted && 'bg-selected',
          calm && 'text-ink-2',
        )}
        style={
          emphasised
            ? { backgroundColor: `color-mix(in srgb, ${riskVar(stretch.level)} 8%, var(--surface))` }
            : undefined
        }
        onClick={onToggle}
        onMouseEnter={() => {
          hover.onStretch(stretch)
        }}
        onMouseLeave={() => {
          hover.onStretch(null)
        }}
        onFocus={() => {
          hover.onStretch(stretch)
        }}
        onBlur={() => {
          hover.onStretch(null)
        }}
      >
        <span className="pl-2 text-body font-medium tabular-nums">
          {milesRange(stretch)} <span className="text-caption font-normal text-ink-2">mi</span>
        </span>
        <RiskLabel
          level={stretch.level}
          className={clsx('text-body', emphasised ? 'font-semibold' : 'font-normal')}
        />
        <span className="flex items-center justify-between gap-1 text-small text-ink-2 tabular-nums">
          <span className="truncate">{stretchTimes(stretch)}</span>
          <ChevronRight
            size={14}
            strokeWidth={1.5}
            aria-hidden="true"
            className={clsx('shrink-0 transition-transform duration-150', open && 'rotate-90')}
          />
        </span>
        {calm ? null : (
          <span className="col-span-3 col-start-2 pt-0.5 pr-4 text-small text-ink">
            {stretch.worst.risk.summary}
          </span>
        )}
      </button>
      {open ? <CheckpointRows checkpoints={stretch.checkpoints} hover={hover} {...rest} /> : null}
    </Rail>
  )
}

interface StopProps {
  stop: RestStop
  index: number
  active: boolean
  onInspect: (index: number) => void
}

export function StopRow({ stop, index, active, onInspect }: StopProps) {
  const long = stop.type === 'rest'
  return (
    <Rail>
      <RailNode>
        <span className="flex size-5 items-center justify-center rounded-full border border-control text-ink-2">
          <Pause size={10} strokeWidth={2} aria-hidden="true" />
        </span>
      </RailNode>
      <button
        type="button"
        data-stop={index}
        aria-current={active ? 'true' : undefined}
        className={clsx(
          'w-full rounded-control py-2 pr-2 pl-2 text-left hover:bg-hover',
          active && 'bg-selected',
        )}
        onClick={() => {
          onInspect(index)
        }}
      >
        <span className="block text-body font-medium">
          {long ? 'Modelled 10-hour rest' : 'Modelled 30-minute break'}
        </span>
        <span className="block text-small text-ink-2 tabular-nums">
          {formatTimeRange(stop.start_utc, stop.end_utc, stop.timezone)} at mile {formatNumber(stop.mile, 0)}.
          Not verified parking.
        </span>
      </button>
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
