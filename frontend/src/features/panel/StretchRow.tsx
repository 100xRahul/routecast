import clsx from 'clsx'
import { ChevronRight } from 'lucide-react'

import { RiskLabel } from '../../components/ui/RiskLabel'
import { Shape } from '../../components/ui/Shape'
import { FACTOR_NAME, factorValue } from '../../lib/factors'
import { formatNumber } from '../../lib/format'
import { riskVar } from '../../lib/risk'
import type { Stretch } from '../../lib/stretches'
import { formatEtaRange } from '../../lib/time'
import { CheckpointRows } from './CheckpointRows'
import { Rail, RailNode } from './Rail'

const milesRange = (stretch: Stretch) =>
  `${formatNumber(Math.max(0, stretch.startMile), 1)}–${formatNumber(stretch.endMile, 1)}`

/** From the checkpoints the row lists: one that straddles a stop is reached after it, so it is no time for the stretch before. */
function etaText(stretch: Stretch): string {
  const first = stretch.listed[0]
  const last = stretch.listed[stretch.listed.length - 1]
  return first && last ? formatEtaRange(first.eta_utc, first.timezone, last.eta_utc, last.timezone) : ''
}

function StretchContent({
  stretch,
  open,
  expandable,
}: {
  stretch: Stretch
  open: boolean
  expandable: boolean
}) {
  const eta = etaText(stretch)
  const emphasised = stretch.levelIndex >= 2
  return (
    <>
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 pl-2">
        <span className="text-body font-medium whitespace-nowrap tabular-nums">
          {milesRange(stretch)} <span className="text-small font-normal text-ink-2">mi</span>
        </span>
        <RiskLabel
          level={stretch.level}
          className={clsx('text-body', emphasised ? 'font-semibold' : 'font-normal')}
        />
      </span>
      {expandable ? (
        <ChevronRight
          size={16}
          strokeWidth={1.5}
          aria-hidden="true"
          className={clsx(
            'mt-0.5 shrink-0 transition-transform duration-150 motion-reduce:transition-none',
            open && 'rotate-90',
          )}
        />
      ) : (
        <span />
      )}
      <span className="col-span-2 col-start-1 mt-0.5 block pl-2 text-small">
        {stretch.levelIndex === 0 ? null : (
          <span className="block">
            {stretch.driverMax.length
              ? stretch.driverMax.map((driver) => (
                  <span key={driver.condition} className="block tabular-nums">
                    {FACTOR_NAME[driver.condition]} up to{' '}
                    {factorValue(driver.condition, driver.value, driver.unit)}
                  </span>
                ))
              : stretch.worst.risk.summary}
          </span>
        )}
        {eta ? <span className="block text-ink-2 tabular-nums">Checkpoint ETAs {eta}</span> : null}
      </span>
    </>
  )
}

interface Props {
  stretch: Stretch
  open: boolean
  highlighted: boolean
  hoverStretch: (stretch: Stretch | null) => void
  hoverCheckpoint: (index: number | null) => void
  hoveredCheckpoint: number | null
  inspectedIndex: number | null
  onToggle: () => void
  onInspect: (index: number) => void
}

export function StretchRow({
  stretch,
  open,
  highlighted,
  hoverStretch,
  hoverCheckpoint,
  hoveredCheckpoint,
  inspectedIndex,
  onToggle,
  onInspect,
}: Props) {
  const emphasised = stretch.levelIndex >= 2
  // A sliver left beside a stop can have no checkpoint of its own to open.
  const expandable = stretch.listed.length > 0
  const className = clsx(
    'grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 rounded-control py-2 pr-2 text-left',
    expandable && 'hover:bg-hover',
    highlighted && 'bg-selected',
  )
  const style = emphasised
    ? { backgroundColor: `color-mix(in srgb, ${riskVar(stretch.level)} 8%, var(--surface))` }
    : undefined
  const hover = {
    onMouseEnter: () => {
      hoverStretch(stretch)
    },
    onMouseLeave: () => {
      hoverStretch(null)
    },
  }
  return (
    <Rail>
      <RailNode>
        <Shape level={stretch.level} size={emphasised ? 16 : 12} />
      </RailNode>
      {expandable ? (
        <button
          type="button"
          aria-expanded={open}
          className={className}
          style={style}
          onClick={onToggle}
          {...hover}
          onFocus={() => {
            hoverStretch(stretch)
          }}
          onBlur={() => {
            hoverStretch(null)
          }}
        >
          <StretchContent stretch={stretch} open={open} expandable={expandable} />
        </button>
      ) : (
        <div className={className} style={style} {...hover}>
          <StretchContent stretch={stretch} open={open} expandable={expandable} />
        </div>
      )}
      {open && expandable ? (
        <CheckpointRows
          checkpoints={stretch.listed}
          hover={{ onCheckpoint: hoverCheckpoint }}
          hoveredCheckpoint={hoveredCheckpoint}
          inspectedIndex={inspectedIndex}
          onInspect={onInspect}
        />
      ) : null}
    </Rail>
  )
}
