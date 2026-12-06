import type { ReactNode } from 'react'

import type { PlanResponse, Route } from '../../api/types'
import { formatNumber } from '../../lib/format'
import type { Inspection } from '../trip/inspection'
import { CheckpointDetail } from './CheckpointDetail'
import { StopDetail } from './StopDetail'

export interface DetailTarget {
  title: string
  content: ReactNode
  lngLat: [number, number]
}

/** What to show for the inspected checkpoint or stop, or undefined when the selection no longer exists. */
export function detailFor(
  plan: PlanResponse,
  route: Route,
  inspection: Inspection,
): DetailTarget | undefined {
  if (inspection.kind === 'checkpoint') {
    const checkpoint = route.checkpoints[inspection.index]
    return (
      checkpoint && {
        title: `Checkpoint at mile ${formatNumber(checkpoint.mile, 1)}`,
        lngLat: [checkpoint.lon, checkpoint.lat],
        content: (
          <CheckpointDetail
            checkpoint={checkpoint}
            loadWeightLb={plan.inputs.load_weight_lb}
            zonesDiffer={checkpoint.timezone !== plan.inputs.origin.timezone}
          />
        ),
      }
    )
  }
  const stop = route.rest_stops[inspection.index]
  return (
    stop && {
      title: 'Modelled stop',
      lngLat: [stop.lon, stop.lat],
      content: <StopDetail stop={stop} routeId={route.id} />,
    }
  )
}
