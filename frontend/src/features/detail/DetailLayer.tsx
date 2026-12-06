import type { Map as MapLibreMap } from 'maplibre-gl'
import { useEffect, useRef } from 'react'

import type { PlanResponse, Route } from '../../api/types'
import { MapPopup } from '../map/MapPopup'
import type { Inspection } from '../trip/inspection'
import { detailFor } from './detailFor'

interface Props {
  map: MapLibreMap | null
  plan: PlanResponse
  route: Route
  inspection: Inspection | null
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

/** The detail as a popup on the map; phones show it inside the sheet instead. */
export function DetailLayer({ map, plan, route, inspection, onClose }: Props) {
  useRestoreFocus(inspection !== null)
  const target = inspection && detailFor(plan, route, inspection)
  if (!target || !map) {
    return null
  }
  return (
    <MapPopup map={map} lngLat={target.lngLat} label={target.title} onClose={onClose}>
      {target.content}
    </MapPopup>
  )
}
