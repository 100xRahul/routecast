import clsx from 'clsx'
import { ChevronRight, Clock3, CloudRain, Snowflake, Wind } from 'lucide-react'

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
function etaText(stretch: Stretch, originZone: string): string {
  const first = stretch.listed[0]
  const last = stretch.listed[stretch.listed.length - 1]
  return first && last
    ? formatEtaRange(first.eta_utc, first.timezone, last.eta_utc, last.timezone, originZone)
    : ''
}

const CONDITION_ICON = { wind: Wind, rain: CloudRain, snow: Snowflake } as const

function StretchContent({
  stretch,
  open,
  expandable,
  originZone,
}: {
  stretch: Stretch
  open: boolean
  expandable: boolean
  originZone: string
}) {
  const eta = etaText(stretch, originZone)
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
          <span className="block space-y-0.5">
            {stretch.driverMax.length
              ? stretch.driverMax.map((driver) => {
                  const Icon = CONDITION_ICON[driver.condition]
                  return (
                    <span key={driver.condition} className="flex items-center gap-1.5 tabular-nums">
                      <Icon size={13} strokeWidth={1.5} aria-hidden="true" className="shrink-0 text-ink-2" />
                      <span>
                        {FACTOR_NAME[driver.condition]} up to{' '}
                        {factorValue(driver.condition, driver.value, driver.unit)}
                      </span>
                    </span>
                  )
                })
              : stretch.worst.risk.summary}
          </span>
        )}
        {eta ? (
          <span className="mt-0.5 flex items-center gap-1.5 text-ink-2 tabular-nums">
            <Clock3 size={13} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
            <span>ETA {eta}</span>
          </span>
        ) : null}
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
  originZone: string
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
  originZone,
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
          <StretchContent stretch={stretch} open={open} expandable={expandable} originZone={originZone} />
        </button>
      ) : (
        <div className={className} style={style} {...hover}>
          <StretchContent stretch={stretch} open={open} expandable={expandable} originZone={originZone} />
        </div>
      )}
      {open && expandable ? (
        <CheckpointRows
          checkpoints={stretch.listed}
          hover={{ onCheckpoint: hoverCheckpoint }}
          hoveredCheckpoint={hoveredCheckpoint}
          inspectedIndex={inspectedIndex}
          referenceZone={originZone}
          onInspect={onInspect}
        />
      ) : null}
    </Rail>
  )
}
