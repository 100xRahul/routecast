import type { Map as MapLibreMap } from 'maplibre-gl'
import { useEffect, useRef } from 'react'

import type { PlanResponse, Route } from '../../api/types'
import { MapPopup } from '../map/MapPopup'
import type { Inspection } from '../trip/inspection'
import { CheckpointDetail } from './CheckpointDetail'
import { DetailSheet } from './DetailSheet'
import { StopDetail } from './StopDetail'

interface Props {
  map: MapLibreMap | null
  plan: PlanResponse
  route: Route
  inspection: Inspection | null
  phone: boolean
  onClose: () => void
}

/** Hands focus back to whatever opened the detail once it closes. */
function useRestoreFocus(open: boolean) {
  const opener = useRef<Element | null>(null)
  useEffect(() => {
    if (!open) {
      return
    }
    opener.current = document.activeElement
    return () => {
      if (opener.current instanceof HTMLElement && opener.current.isConnected) {
        opener.current.focus()
      }
    }
  }, [open])
}

export function DetailLayer({ map, plan, route, inspection, phone, onClose }: Props) {
  useRestoreFocus(inspection !== null)
  if (!inspection) {
    return null
  }
  const checkpoint = inspection.kind === 'checkpoint' ? route.checkpoints[inspection.index] : undefined
  const stop = inspection.kind === 'stop' ? route.rest_stops[inspection.index] : undefined
  const point = checkpoint ?? stop
  if (!point) {
    return null
  }
  const title = checkpoint ? `Checkpoint at mile ${checkpoint.mile.toFixed(1)}` : 'Modelled stop'
  const content = checkpoint ? (
    <CheckpointDetail
      checkpoint={checkpoint}
      routeId={route.id}
      loadWeightLb={plan.inputs.load_weight_lb}
      zonesDiffer={checkpoint.timezone !== plan.inputs.origin.timezone}
    />
  ) : (
    stop && <StopDetail stop={stop} routeId={route.id} />
  )

  if (phone) {
    return (
      <DetailSheet title={title} onClose={onClose}>
        {content}
      </DetailSheet>
    )
  }
  return map ? (
    <MapPopup map={map} lngLat={[point.lon, point.lat]} label={title} onClose={onClose}>
      {content}
    </MapPopup>
  ) : null
}
