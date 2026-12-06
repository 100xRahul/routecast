import { useVirtualizer } from '@tanstack/react-virtual'
import clsx from 'clsx'
import { useRef } from 'react'

import type { Checkpoint } from '../../api/types'
import { Shape } from '../../components/ui/Shape'
import { formatNumber } from '../../lib/format'
import { LEVEL_LABEL } from '../../lib/risk'
import { formatClock } from '../../lib/time'

const ROW_PX = 44
const MAX_VISIBLE_ROWS = 7

export interface CheckpointHover {
  onCheckpoint: (index: number | null) => void
}

interface Props {
  checkpoints: Checkpoint[]
  hover: CheckpointHover
  hoveredCheckpoint: number | null
  inspectedIndex: number | null
  onInspect: (index: number) => void
}

export function CheckpointRows({ checkpoints, hover, hoveredCheckpoint, inspectedIndex, onInspect }: Props) {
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
                aria-label={`Mile ${formatNumber(cp.mile, 1)}, ${LEVEL_LABEL[cp.risk.level]}`}
                aria-current={inspectedIndex === cp.index ? 'true' : undefined}
                className={clsx(
                  'grid h-full w-full grid-cols-[3.25rem_6.5rem_1fr] items-center gap-x-2 rounded-control px-2 text-left text-small hover:bg-hover focus-visible:-outline-offset-2',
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
                  <Shape level={cp.risk.level} size={12} />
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
