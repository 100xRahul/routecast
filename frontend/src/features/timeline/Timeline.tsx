import clsx from 'clsx'

import { useRules } from '../../api/hooks'
import type { HeatmapResponse, PlanResponse, Route } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { Toggle } from '../../components/ui/Toggle'
import { useElementWidth } from '../../lib/useElementWidth'
import { useMediaQuery } from '../../lib/useMediaQuery'
import type { HeatmapMode, HeatmapModeConfig } from '../heatmap/ramps'
import { FrameDetails, UseAsDeparture } from './FrameDetails'
import { LayerControl } from './LayerControl'
import { Legend } from './Legend'
import { Scrubber } from './Scrubber'
import { TimeReadout, Transport } from './Transport'
import { usePlayLoop } from './usePlayLoop'

/** Wide enough for transport, time and scrubber on one row; narrower docks give the scrubber its own row. */
const INLINE_MIN_PX = 600
/** Wide enough for the heatmap switch and the "Frame data" label beside the legend and the departure action. */
const ROOMY_MIN_PX = 1000

interface Status {
  loading: boolean
  error: string | null
  onRetry: () => void
}

interface Props {
  plan: PlanResponse
  route: Route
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
  const { plan, route, mode, modes, status, heatmap } = props
  const rules = useRules(plan.inputs.load_weight_lb)
  const play = usePlayLoop()
  const [width, sectionRef] = useElementWidth()
  const inline = width >= INLINE_MIN_PX
  const roomy = width >= ROOMY_MIN_PX
  // Three stacked rows plus a sheet cannot fit a viewport this short (200% zoom, a phone on its side).
  const short = useMediaQuery('(max-height: 479px)')
  const condensed = props.condensed || (short && !inline)
  const frameDisplay = roomy ? 'label' : (inline && 'icon') || 'tall-icon'
  const load = plan.inputs.load_weight_lb

  const scrubber = <Scrubber plan={plan} route={route} onScrub={play.pause} />
  const transport = (
    <Transport playing={play.playing} onToggle={play.toggle} onStep={play.pause} narrow={!inline} />
  )
  const layer = (
    <LayerControl
      mode={mode}
      modes={modes}
      loadWeightLb={load}
      onModeChange={props.onModeChange}
      visible={props.visible}
      onVisibleChange={props.onVisibleChange}
      disabled={status.loading || status.error !== null}
      stacked={!inline}
      withToggle={!roomy}
    />
  )
  const legend = (
    <Legend
      mode={mode}
      rules={rules.data}
      loadWeightLb={load}
      fallback={status.error ? <LoadError status={status} /> : undefined}
    />
  )
  const details = <FrameDetails plan={plan} heatmap={heatmap} display={frameDisplay} />
  const departure = <UseAsDeparture plan={plan} onUse={props.onUseAsDeparture} dense={!inline} />

  let body
  if (condensed) {
    body = scrubber
  } else if (inline) {
    body = (
      <div className="space-y-1">
        <div className="flex items-center gap-4">
          {transport}
          <div className="w-44 shrink-0">
            <TimeReadout plan={plan} compact={false} />
          </div>
          <div className="min-w-0 flex-1">{scrubber}</div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {layer}
          {roomy ? (
            <Toggle compact isSelected={props.visible} onChange={props.onVisibleChange}>
              Show heatmap
            </Toggle>
          ) : null}
          <div className="min-w-0 flex-1 basis-72">{legend}</div>
          {departure}
          {details}
        </div>
      </div>
    )
  } else {
    body = (
      <div>
        <div className="flex flex-wrap items-center">
          {transport}
          <div className="min-w-[6.5rem] flex-1">
            <TimeReadout plan={plan} compact />
          </div>
          {layer}
          {details}
        </div>
        {scrubber}
        {legend}
        {departure}
      </div>
    )
  }

  return (
    <section
      ref={sectionRef}
      aria-label="Forecast timeline"
      className={clsx('relative py-0.5', inline ? 'px-4' : 'px-1.5')}
    >
      <Progress active={status.loading} />
      {body}
    </section>
  )
}
