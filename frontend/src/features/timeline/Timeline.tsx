import clsx from 'clsx'
import type { ReactNode } from 'react'

import { useRules } from '../../api/hooks'
import type { HeatmapResponse, PlanResponse, Route } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { InfoPopover } from '../../components/ui/InfoPopover'
import { Toggle } from '../../components/ui/Toggle'
import { useElementWidth } from '../../lib/useElementWidth'
import type { HeatmapMode, HeatmapModeConfig } from '../heatmap/ramps'
import { useViewport } from '../shell/useViewport'
import { DepartureSlot, FrameData, FrameDetails } from './FrameDetails'
import { LayerControl } from './LayerControl'
import { Legend } from './Legend'
import { Scrubber } from './Scrubber'
import { TimeReadout, Transport } from './Transport'
import { usePlayLoop } from './usePlayLoop'

/**
 * Wide enough for transport, time and scrubber on one row; narrower docks give the scrubber its own row. The
 * widths are for 16 px text and grow with the text size, since the time readout and the labels do.
 */
const INLINE_MIN_PX = 600
/** At this width and below a phone row has no room for the zone name beside the transport, Layer and Frame data. */
const NARROW_MAX_PX = 360
/** Wide enough for the heatmap switch and the "Frame data" label beside the legend and the departure action. */
const ROOMY_MIN_PX = 1000
const BASE_REM_PX = 16
/** Below this viewport height, in rems, three stacked rows plus a sheet do not fit. */
const SHORT_REM = 30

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
  /** Phones carry the frame-to-departure action in the sheet's action bar instead, so their dock has no slot. */
  departureSlot: boolean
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

/** One line with the cause in its help, so a failed forecast does not grow the dock. */
function LoadError({ status }: { status: Status }) {
  return (
    <div role="alert" className="flex items-center gap-x-2 text-small text-ink">
      <span className="min-w-0">
        Corridor forecast unavailable<span className="sr-only">. {status.error}</span>
      </span>
      <span className="size-6">
        <InfoPopover label="About this error">{status.error}</InfoPopover>
      </span>
      <Button onPress={status.onRetry}>Retry</Button>
    </div>
  )
}

interface Parts {
  plan: PlanResponse
  scrubber: ReactNode
  transport: ReactNode
  layer: ReactNode
  legend: ReactNode
  details: ReactNode
  departure: ReactNode
  /** A failed forecast's retry, which a short dock cannot leave inside the menu it disables. */
  compactError: ReactNode
}

function InlineBody({ parts, children }: { parts: Parts; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-4">
        {parts.transport}
        <div className="w-44 shrink-0">
          <TimeReadout plan={parts.plan} layout="inline" />
        </div>
        <div className="min-w-0 flex-1">{parts.scrubber}</div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {parts.layer}
        {children}
        <div className="min-w-0 flex-1 basis-72">{parts.legend}</div>
        {parts.departure}
        {parts.details}
      </div>
    </div>
  )
}

function StackedBody({ parts, compact, narrow }: { parts: Parts; compact: boolean; narrow: boolean }) {
  return (
    <div>
      {/* Wider than the dock's padding, so transport, time, layer and frame data share one row at every width. */}
      <div className={clsx('flex flex-wrap items-center', narrow ? '-mx-3' : '-mx-2')}>
        {parts.transport}
        <div className="min-w-min flex-1">
          <TimeReadout plan={parts.plan} layout={narrow ? 'narrow' : 'stacked'} />
        </div>
        {parts.layer}
        {compact ? null : parts.details}
      </div>
      {parts.scrubber}
      {compact ? parts.compactError : parts.legend}
      {parts.departure}
    </div>
  )
}

/** The dock picks its arrangement from its own width, since the panel takes room from it, and from the viewport height. */
function useArrangement() {
  const [width, sectionRef] = useElementWidth()
  // An element one rem wide reports a change of text size, which no resize of the dock would.
  const [remPx, remRef] = useElementWidth()
  const textScale = (remPx || BASE_REM_PX) / BASE_REM_PX
  const inline = width >= INLINE_MIN_PX * textScale
  const roomy = width >= ROOMY_MIN_PX * textScale
  // Three stacked rows plus a sheet cannot fit a viewport this short (200% text on a phone, a phone on its side):
  // the legend and the frame data move into the layer menu, and the time and hour stepping stay. In rems of the
  // root's own size, because a media query's rem is the browser's default and ignores a page-set size.
  const { height } = useViewport()
  const short = height < SHORT_REM * (remPx || BASE_REM_PX)
  const frameDisplay = roomy ? 'label' : (inline && 'icon') || 'tall-icon'
  return {
    sectionRef,
    remRef,
    inline,
    roomy,
    narrow: width <= NARROW_MAX_PX,
    compact: short && !inline,
    frameDisplay,
  } as const
}

export function Timeline(props: Props) {
  const { plan, route, mode, modes, status, heatmap } = props
  const rules = useRules(plan.inputs.load_weight_lb)
  const play = usePlayLoop()
  const { sectionRef, remRef, inline, roomy, narrow, compact, frameDisplay } = useArrangement()
  const load = plan.inputs.load_weight_lb

  const scrubber = <Scrubber plan={plan} route={route} onScrub={play.pause} />
  const transport = <Transport playing={play.playing} onToggle={play.toggle} onStep={play.pause} />
  const legend = (
    <Legend mode={mode} rules={rules.data} loadWeightLb={load} plan={plan} compactCaption={!inline} />
  )
  // The legend stays laid out, unseen, under the error: whatever its height at this width and text size, the dock keeps it.
  const failed = status.error ? <LoadError status={status} /> : null
  const legendSlot = failed ? (
    <div className="relative">
      <div className="invisible">{legend}</div>
      <div className="absolute inset-0 flex items-center">{failed}</div>
    </div>
  ) : (
    legend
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
      legend={compact ? legend : undefined}
      extra={compact ? <FrameData plan={plan} heatmap={heatmap} /> : undefined}
    />
  )
  const details = <FrameDetails plan={plan} heatmap={heatmap} display={frameDisplay} />
  const departure = props.departureSlot ? <DepartureSlot plan={plan} onUse={props.onUseAsDeparture} /> : null

  const parts: Parts = {
    plan,
    scrubber,
    transport,
    layer,
    legend: legendSlot,
    details,
    departure,
    compactError: compact ? failed : null,
  }
  let body
  if (props.condensed) {
    body = scrubber
  } else if (inline) {
    body = (
      <InlineBody parts={parts}>
        {roomy ? (
          <Toggle compact isSelected={props.visible} onChange={props.onVisibleChange}>
            Show heatmap
          </Toggle>
        ) : null}
      </InlineBody>
    )
  } else {
    body = <StackedBody parts={parts} compact={compact} narrow={narrow} />
  }

  return (
    <section
      ref={sectionRef}
      aria-label="Forecast timeline"
      className={clsx('relative py-0.5', inline ? 'px-4' : 'px-3')}
    >
      <Progress active={status.loading} />
      <span ref={remRef} aria-hidden="true" className="absolute top-0 left-0 h-0 w-4" />
      {body}
    </section>
  )
}
