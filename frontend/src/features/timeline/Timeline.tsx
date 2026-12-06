import clsx from 'clsx'

import { useRules } from '../../api/hooks'
import type { HeatmapResponse, PlanResponse, Route } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { useMediaQuery } from '../../lib/useMediaQuery'
import type { HeatmapMode, HeatmapModeConfig } from '../heatmap/ramps'
import type { LayoutMode } from '../shell/layout'
import { CAPTION, FrameDetails, UseAsDeparture } from './FrameDetails'
import { LayerControl } from './LayerControl'
import { Legend } from './Legend'
import { Scrubber } from './Scrubber'
import { TimeReadout, Transport } from './Transport'
import { usePlayLoop } from './usePlayLoop'

interface Status {
  loading: boolean
  error: string | null
  onRetry: () => void
}

interface Props {
  plan: PlanResponse
  route: Route
  layout: LayoutMode
  /** At the full phone sheet only the scrubber stays, so the panel keeps the room. */
  condensed: boolean
  mode: HeatmapModeConfig
  modes: readonly HeatmapModeConfig[]
  onModeChange: (mode: HeatmapMode) => void
  visible: boolean
  onVisibleChange: (visible: boolean) => void
  heatmap: HeatmapResponse | undefined
  status: Status
  onUseAsDeparture: (localText: string) => void
}

function Progress({ active }: { active: boolean }) {
  return active ? (
    <>
      <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden" aria-hidden="true">
        <div className="rc-progress h-full w-1/3 bg-ink" />
      </div>
      <p role="status" className="sr-only">
        Loading the 48-hour corridor forecast
      </p>
    </>
  ) : null
}

function LoadError({ status }: { status: Status }) {
  return (
    <p role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-ink">
      <span>Corridor forecast unavailable. {status.error}</span>
      <Button className="h-11 px-3" onPress={status.onRetry}>
        Retry
      </Button>
    </p>
  )
}

export function Timeline(props: Props) {
  const { plan, route, layout, condensed, mode, modes, status, heatmap } = props
  const rules = useRules(plan.inputs.load_weight_lb)
  const play = usePlayLoop()
  // The one-row arrangement needs about 880 px beside the 400 px panel; between 1024 and 1279 the dock is too narrow for it.
  const roomy = useMediaQuery('(min-width: 1280px)')
  const compact = layout !== 'desktop' || !roomy
  const load = plan.inputs.load_weight_lb

  const scrubber = <Scrubber plan={plan} route={route} onScrub={play.pause} />
  const transport = <Transport playing={play.playing} onToggle={play.toggle} onStep={play.pause} />
  const layer = (
    <LayerControl
      mode={mode}
      modes={modes}
      loadWeightLb={load}
      onModeChange={props.onModeChange}
      visible={props.visible}
      onVisibleChange={props.onVisibleChange}
      disabled={status.loading || status.error !== null}
      compact={compact}
    />
  )
  const legend = status.error ? (
    <LoadError status={status} />
  ) : (
    <Legend mode={mode} rules={rules.data} loadWeightLb={load} compact={compact} />
  )
  const details = (
    <FrameDetails
      plan={plan}
      heatmap={heatmap}
      withExtras={compact}
      onUseAsDeparture={props.onUseAsDeparture}
    />
  )

  let body
  if (condensed) {
    body = scrubber
  } else if (compact) {
    body = (
      <div className="space-y-1">
        <div className="flex items-center gap-1">
          {transport}
          <div className="min-w-0 flex-1">
            <TimeReadout plan={plan} compact />
          </div>
          {layer}
        </div>
        {scrubber}
        <div className="flex h-7 items-center gap-2">
          <div className="min-w-0 flex-1">{legend}</div>
          {details}
        </div>
      </div>
    )
  } else {
    body = (
      <div className="space-y-2">
        <div className="flex items-center gap-4">
          {transport}
          <div className="w-44 shrink-0">
            <TimeReadout plan={plan} compact={false} />
          </div>
          <div className="min-w-0 flex-1">{scrubber}</div>
        </div>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
          {layer}
          <div className="min-w-0 flex-1">{legend}</div>
          {details}
        </div>
        <div className="flex items-center justify-between gap-4">
          <p className="text-caption text-ink-3">{CAPTION}</p>
          <UseAsDeparture plan={plan} onUse={props.onUseAsDeparture} />
        </div>
      </div>
    )
  }

  return (
    <section
      aria-label="Forecast timeline"
      className={clsx('relative px-3 lg:px-4', condensed ? 'py-0.5' : 'pt-2 pb-3')}
    >
      <Progress active={status.loading} />
      {body}
    </section>
  )
}
