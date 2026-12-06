import clsx from 'clsx'
import { ChevronRight } from 'lucide-react'

import type { RiskCondition } from '../../api/types'
import { RiskLabel } from '../../components/ui/RiskLabel'
import { Shape } from '../../components/ui/Shape'
import { formatNumber } from '../../lib/format'
import { riskVar } from '../../lib/risk'
import type { Stretch } from '../../lib/stretches'
import { formatEtaRange } from '../../lib/time'
import { CheckpointRows } from './CheckpointRows'
import { Rail, RailNode } from './Rail'

const CAUSE: Record<RiskCondition, { text: string; digits: number }> = {
  wind: { text: 'Sustained wind', digits: 0 },
  rain: { text: 'Rain', digits: 2 },
  snow: { text: 'Snowfall', digits: 1 },
}

const milesRange = (stretch: Stretch) =>
  `${Math.max(0, Math.round(stretch.startMile)).toString()}–${Math.round(stretch.endMile).toString()}`

function etaText(stretch: Stretch): string {
  const first = stretch.checkpoints[0]
  const last = stretch.checkpoints[stretch.checkpoints.length - 1]
  return first && last ? formatEtaRange(first.eta_utc, first.timezone, last.eta_utc, last.timezone) : ''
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
          'grid min-h-11 w-full grid-cols-[4.25rem_1fr_auto] items-start gap-x-2 rounded-control py-2 pr-2 text-left hover:bg-hover',
          highlighted && 'bg-selected',
        )}
        style={
          emphasised
            ? { backgroundColor: `color-mix(in srgb, ${riskVar(stretch.level)} 8%, var(--surface))` }
            : undefined
        }
        onClick={onToggle}
        onMouseEnter={() => {
          hoverStretch(stretch)
        }}
        onMouseLeave={() => {
          hoverStretch(null)
        }}
        onFocus={() => {
          hoverStretch(stretch)
        }}
        onBlur={() => {
          hoverStretch(null)
        }}
      >
        <span className="pl-2 text-body font-medium tabular-nums">
          {milesRange(stretch)} <span className="text-small font-normal text-ink-2">mi</span>
        </span>
        <RiskLabel
          level={stretch.level}
          className={clsx('text-body', emphasised ? 'font-semibold' : 'font-normal')}
        />
        <ChevronRight
          size={16}
          strokeWidth={1.5}
          aria-hidden="true"
          className={clsx('mt-0.5 shrink-0 transition-transform duration-150', open && 'rotate-90')}
        />
        <span className="col-span-3 col-start-1 mt-0.5 block pl-2 text-small">
          {calm ? null : (
            <span className="block">
              {stretch.driverMax.length
                ? stretch.driverMax.map((driver) => (
                    <span key={driver.condition} className="block tabular-nums">
                      {CAUSE[driver.condition].text} up to{' '}
                      {formatNumber(driver.value, CAUSE[driver.condition].digits)} {driver.unit}
                    </span>
                  ))
                : stretch.worst.risk.summary}
            </span>
          )}
          <span className="block text-ink-2 tabular-nums">Checkpoint ETAs {etaText(stretch)}</span>
        </span>
      </button>
      {open ? (
        <CheckpointRows
          checkpoints={stretch.checkpoints}
          hover={{ onCheckpoint: hoverCheckpoint }}
          hoveredCheckpoint={hoveredCheckpoint}
          inspectedIndex={inspectedIndex}
          onInspect={onInspect}
        />
      ) : null}
    </Rail>
  )
}
