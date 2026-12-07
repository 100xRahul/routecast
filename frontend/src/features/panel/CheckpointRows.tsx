import { useVirtualizer } from '@tanstack/react-virtual'
import clsx from 'clsx'
import { useEffect, useRef } from 'react'

import type { Checkpoint, RiskFactor } from '../../api/types'
import { Shape } from '../../components/ui/Shape'
import { factorValue } from '../../lib/factors'
import { formatNumber } from '../../lib/format'
import { LEVEL_LABEL } from '../../lib/risk'
import { formatClock } from '../../lib/time'
import { useElementWidth } from '../../lib/useElementWidth'

const ROW_PX = 44
// Narrower than this the mile and time share a line and the factors take the one under it; narrower still, the time
// takes a line of its own. Each step needs a taller row.
const STACKED_BELOW_PX = 272
const STACKED_ROW_PX = 66
const NARROWEST_BELOW_PX = 170
const NARROWEST_ROW_PX = 92
const SHORT_NAME = { wind: 'Wind', rain: 'Rain', snow: 'Snowfall' } as const

/** What set the level leads the row; a Low checkpoint has no driver, so it shows its sustained wind. */
function leadingFactors(checkpoint: Checkpoint): RiskFactor[] {
  const { drivers, factors } = checkpoint.risk
  const leading = factors.filter((factor) => drivers.includes(factor.condition))
  return leading.length ? leading : factors.filter((factor) => factor.condition === 'wind')
}

function rowHeight(width: number): number {
  if (width === 0) {
    return ROW_PX
  }
  if (width < NARROWEST_BELOW_PX) {
    return NARROWEST_ROW_PX
  }
  return width < STACKED_BELOW_PX ? STACKED_ROW_PX : ROW_PX
}

const MAX_VISIBLE_ROWS = 7

export interface CheckpointHover {
  onCheckpoint: (index: number | null) => void
}

interface Props {
  checkpoints: Checkpoint[]
  hover: CheckpointHover
  hoveredCheckpoint: number | null
  inspectedIndex: number | null
  referenceZone: string
  onInspect: (index: number) => void
}

export function CheckpointRows({
  checkpoints,
  hover,
  hoveredCheckpoint,
  inspectedIndex,
  referenceZone,
  onInspect,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const [width, widthRef] = useElementWidth()
  const rowPx = rowHeight(width)
  // eslint-disable-next-line react-hooks/incompatible-library -- the returned functions are only used inside this component's own render
  const virtual = useVirtualizer({
    count: checkpoints.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => rowPx,
    overscan: 6,
  })
  const { scrollToIndex, measure } = virtual
  useEffect(() => {
    measure()
  }, [rowPx, measure])
  useEffect(() => {
    const position = checkpoints.findIndex((checkpoint) => checkpoint.index === inspectedIndex)
    if (position >= 0) {
      scrollToIndex(position, { align: 'auto' })
    }
  }, [checkpoints, inspectedIndex, scrollToIndex])
  return (
    <div ref={widthRef} className="@container">
      <div
        ref={scroller}
        className="overflow-auto"
        style={{ height: Math.min(checkpoints.length, MAX_VISIBLE_ROWS) * rowPx }}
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
                style={{ height: rowPx, transform: `translateY(${item.start.toString()}px)` }}
              >
                <button
                  type="button"
                  data-checkpoint={cp.index}
                  aria-label={`Mile ${formatNumber(cp.mile, 1)}, ${LEVEL_LABEL[cp.risk.level]}`}
                  aria-current={inspectedIndex === cp.index ? 'true' : undefined}
                  className={clsx(
                    'grid h-full w-full grid-cols-[4.5rem_6.75rem_1fr] items-center gap-x-2 rounded-control px-2 text-left text-small hover:bg-hover focus-visible:-outline-offset-2 @max-[17rem]:flex @max-[17rem]:flex-wrap @max-[17rem]:content-center @max-[17rem]:gap-y-0',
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
                  <span className="whitespace-nowrap tabular-nums">
                    {formatNumber(cp.mile, 1)} <span className="text-caption text-ink-2">mi</span>
                  </span>
                  <span className="whitespace-nowrap tabular-nums text-ink-2">
                    {formatClock(cp.eta_utc, cp.timezone, { withZone: cp.timezone !== referenceZone })}
                  </span>
                  <span className="flex items-center gap-1.5 @max-[17rem]:basis-full">
                    <Shape level={cp.risk.level} size={12} />
                    <span className="line-clamp-2 tabular-nums">
                      {leadingFactors(cp)
                        .map(
                          (factor) =>
                            `${SHORT_NAME[factor.condition]} ${factorValue(factor.condition, factor.value, factor.unit)}`,
                        )
                        .join(', ')}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
