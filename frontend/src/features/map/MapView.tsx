import maplibregl from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'

import type { HeatmapResponse, PlanResponse } from '../../api/types'
import { useTheme } from '../../lib/theme'
import type { HeatmapModeConfig } from '../heatmap/ramps'
import type { CameraPadding } from '../shell/layout'
import { type MapHandlers } from './interactions'
import { carryOverlay } from './layers'
import { MapController } from './MapController'
import { BASEMAP_STYLE } from './mapTheme'
const US_CENTER: [number, number] = [-98.35, 39.5]

export interface RevealRequest {
  lon: number
  lat: number
  nonce: number
}

interface Props extends MapHandlers {
  plan: PlanResponse | null
  selectedRouteId: string | null
  hoveredRouteId: string | null
  hoveredCheckpoint: number | null
  selectedCheckpoint: number | null
  revealRequest: RevealRequest | null
  padding: CameraPadding
  onMap: (map: maplibregl.Map | null) => void
  heatmap: HeatmapResponse | undefined
  mode: HeatmapModeConfig
  heatmapVisible: boolean
}

export function MapView(props: Props) {
  const container = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  const theme = useTheme()
  const themeRef = useRef(theme)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [controller, setController] = useState<MapController | null>(null)

  useEffect(() => {
    latest.current = props
  })

  useEffect(() => {
    if (!container.current) {
      return
    }
    const compactAttribution = window.matchMedia('(max-width: 767px)').matches
    const map = new maplibregl.Map({
      container: container.current,
      style: BASEMAP_STYLE[themeRef.current],
      center: US_CENTER,
      zoom: 3.6,
      attributionControl: {
        compact: compactAttribution,
        customAttribution:
          '<a href="https://valhalla.github.io/valhalla/" target="_blank" rel="noreferrer">Valhalla</a> routing, <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> weather',
      },
    })
    mapRef.current = map
    latest.current.onMap(map)
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    const resizer = new ResizeObserver(() => {
      map.resize()
    })
    resizer.observe(container.current)
    let created: MapController | null = null
    map.on('load', () => {
      if (compactAttribution) {
        // MapLibre opens a compact credit once at start; collapse it so only the "i" button covers the map.
        map.getContainer().querySelector<HTMLElement>('.maplibregl-ctrl-attrib-button')?.click()
      }
      created = new MapController(
        map,
        {
          onSelectRoute: (id) => {
            latest.current.onSelectRoute(id)
          },
          onHoverRoute: (id) => {
            latest.current.onHoverRoute(id)
          },
          onHoverCheckpoint: (index) => {
            latest.current.onHoverCheckpoint(index)
          },
          onInspectCheckpoint: (index) => {
            latest.current.onInspectCheckpoint(index)
          },
          onInspectStop: (index) => {
            latest.current.onInspectStop(index)
          },
        },
        themeRef.current,
      )
      setController(created)
    })
    return () => {
      resizer.disconnect()
      created?.dispose()
      mapRef.current = null
      latest.current.onMap(null)
      map.remove()
    }
  }, [])

  const {
    plan,
    selectedRouteId,
    hoveredRouteId,
    hoveredCheckpoint,
    selectedCheckpoint,
    revealRequest,
    padding,
    heatmap,
    mode,
    heatmapVisible,
  } = props

  useEffect(() => {
    const map = mapRef.current
    if (!controller || !map || themeRef.current === theme) {
      return
    }
    themeRef.current = theme
    void map.once('style.load', () => {
      const { heatmap: data, mode: current, heatmapVisible: visible } = latest.current
      controller.restyle(theme, data ?? null, current, visible)
    })
    map.setStyle(BASEMAP_STYLE[theme], { transformStyle: carryOverlay })
  }, [controller, theme])

  useEffect(() => {
    controller?.setPadding(padding)
  }, [controller, padding])

  useEffect(() => {
    controller?.setPlan(plan, latest.current.selectedRouteId)
  }, [controller, plan])

  useEffect(() => {
    controller?.setSelected(selectedRouteId)
  }, [controller, selectedRouteId])

  useEffect(() => {
    controller?.setHoverRoute(hoveredRouteId)
  }, [controller, hoveredRouteId])

  useEffect(() => {
    controller?.setHoverCheckpoint(hoveredCheckpoint)
  }, [controller, hoveredCheckpoint])

  useEffect(() => {
    controller?.setSelectedCheckpoint(selectedCheckpoint)
  }, [controller, selectedCheckpoint])

  useEffect(() => {
    if (revealRequest) {
      controller?.reveal(revealRequest.lon, revealRequest.lat)
    }
  }, [controller, revealRequest])

  useEffect(() => {
    controller?.setHeatmap(heatmap ?? null, mode, latest.current.heatmapVisible)
  }, [controller, heatmap, mode])

  useEffect(() => {
    controller?.setHeatmapVisible(heatmapVisible)
  }, [controller, heatmapVisible])

  return <div ref={container} className="size-full" role="application" aria-label="Route map" />
}
