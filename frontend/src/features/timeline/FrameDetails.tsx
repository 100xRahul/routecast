import clsx from 'clsx'
import { ChevronUp, Table2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Dialog, DialogTrigger, Popover } from 'react-aria-components'

import type { HeatmapResponse, PlanResponse } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { RiskLabel } from '../../components/ui/RiskLabel'
import { formatNumber } from '../../lib/format'
import { frameData } from '../../lib/frameData'
import { frameTimeMs } from '../../lib/frames'
import { formatUtcOffset, formatWeekdayClock } from '../../lib/time'
import { useHour } from '../heatmap/playback'
import { localTextOf } from '../trip-form/departure'

const SLOT_HEIGHT = 'min-h-9 max-lg:min-h-11 pointer-coarse:min-h-11'
// Wide enough for the longest label ("Use Wed 12:00 AM MST as departure"), so the slot never changes width either.
const SLOT_WIDTH = 'min-w-[32ch] max-w-full'

/**
 * Offered once the frame differs from departure; it fills the form and never submits. At the departure frame the
 * same slot holds a quiet line, so the dock keeps one size across all 49 frames.
 */
export function DepartureSlot({ plan, onUse }: { plan: PlanResponse; onUse: (localText: string) => void }) {
  const hour = useHour()
  if (hour === 0) {
    return (
      <p className={clsx('flex items-center px-3 text-ink-2', SLOT_HEIGHT, SLOT_WIDTH)}>
        Pick another hour to plan from it.
      </p>
    )
  }
  const zone = plan.inputs.origin.timezone
  const ms = frameTimeMs(plan.heatmap_start_utc, hour)
  return (
    <Button
      size="wrap"
      className={SLOT_WIDTH}
      onPress={() => {
        onUse(localTextOf(ms, zone))
      }}
    >
      Use {formatWeekdayClock(new Date(ms).toISOString(), zone)} as departure
    </Button>
  )
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-ink-2">{name}</dt>
      <dd className="text-right text-ink tabular-nums">{children}</dd>
    </div>
  )
}

export function FrameData({ plan, heatmap }: { plan: PlanResponse; heatmap: HeatmapResponse | undefined }) {
  const hour = useHour()
  const zone = plan.inputs.origin.timezone
  const ms = frameTimeMs(plan.heatmap_start_utc, hour)
  const data = heatmap ? frameData(heatmap, hour) : null
  return (
    <div className="space-y-2">
      <p className="text-body font-semibold text-ink tabular-nums">
        {formatWeekdayClock(new Date(ms).toISOString(), zone)}, +{hour.toString()} h,{' '}
        {formatUtcOffset(zone, ms)}
      </p>
      {data ? (
        <dl className="space-y-1 text-small">
          <Row name="Highest corridor risk">
            <RiskLabel level={data.riskLevel} />, score {formatNumber(data.riskScore, 1)} of 4
          </Row>
          <Row name="Maximum sustained wind">{formatNumber(data.windMph, 0)} mph</Row>
          <Row name="Maximum rain">{formatNumber(data.rainInHr, 2)} in/hr</Row>
          <Row name="Maximum snowfall rate">{formatNumber(data.snowInHr, 2)} in/hr</Row>
        </dl>
      ) : (
        <p className="text-small text-ink-2">Frame data appears once the corridor forecast has loaded.</p>
      )}
    </div>
  )
}

interface Props {
  plan: PlanResponse
  heatmap: HeatmapResponse | undefined
  /** An icon button named "Frame data" where the row has no room for its label; `tall` is 44 px high. */
  display: 'label' | 'icon' | 'tall-icon'
}

export function FrameDetails({ plan, heatmap, display }: Props) {
  return (
    <DialogTrigger>
      <Button
        variant="quiet"
        aria-label={display === 'label' ? undefined : 'Frame data'}
        className={clsx(
          'shrink-0 px-0',
          display === 'label' && 'h-9 gap-1 px-2 text-small',
          display === 'icon' && 'h-9 w-9',
          display === 'tall-icon' && 'size-11',
        )}
      >
        {display !== 'label' ? (
          <Table2 size={16} strokeWidth={1.5} aria-hidden="true" />
        ) : (
          <>
            Frame data
            <ChevronUp size={16} strokeWidth={1.5} aria-hidden="true" />
          </>
        )}
      </Button>
      <Popover
        placement="top end"
        className="w-[22rem] max-w-[calc(100vw-24px)] rounded-float border border-line bg-surface p-3 text-ink shadow-float"
      >
        <Dialog className="space-y-3 outline-none" aria-label="Frame data">
          <FrameData plan={plan} heatmap={heatmap} />
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}
