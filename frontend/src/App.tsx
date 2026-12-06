import type { Map as MapLibreMap } from 'maplibre-gl'
import { useCallback, useMemo, useRef, useState } from 'react'

import { useHeatmap } from './api/hooks'
import { DetailLayer } from './features/detail/DetailLayer'
import { type HeatmapMode, heatmapModes } from './features/heatmap/ramps'
import { MapView, type RevealRequest } from './features/map/MapView'
import { Panel } from './features/panel/Panel'
import { PhoneSheet } from './features/shell/PhoneSheet'
import type { SnapName, SnapRequest } from './features/shell/snap'
import { Timeline } from './features/timeline/Timeline'
import { useInspection } from './features/trip/useInspection'
import { useTrip } from './features/trip/useTrip'
import type { ExampleTrip } from './features/trip-form/exampleTrips'
import { useTheme } from './lib/theme'
import { useMediaQuery } from './lib/useMediaQuery'

export function App() {
  const [snapRequest, setSnapRequest] = useState<SnapRequest | null>(null)
  const requestSnap = useCallback((name: SnapName) => {
    setSnapRequest((current) => ({ name, nonce: (current?.nonce ?? 0) + 1 }))
  }, [])
  const trip = useTrip(
    useCallback(() => {
      requestSnap('half')
    }, [requestSnap]),
  )
  const inspect = useInspection()
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const [revealRequest, setRevealRequest] = useState<RevealRequest | null>(null)
  const [wantsDepartureFocus, setWantsDepartureFocus] = useState(false)
  const [modeId, setModeId] = useState<HeatmapMode>('risk')
  const [heatmapVisible, setHeatmapVisible] = useState(true)
  const comparison = useRef<HTMLElement>(null)
  const wide = useMediaQuery('(min-width: 640px)')
  const theme = useTheme()
  const modes = useMemo(() => heatmapModes(theme), [theme])
  const mode = modes.find((candidate) => candidate.id === modeId) ?? modes[0]
  if (!mode) {
    throw new Error('No heatmap modes configured')
  }
  const { plan, selectedRouteId } = trip
  const heatmap = useHeatmap(plan)
  const route = plan?.routes.find((r) => r.id === selectedRouteId)

  const { setInspection, clearInspection } = inspect
  const inspectCheckpoint = useCallback(
    (index: number) => {
      const checkpoint = route?.checkpoints[index]
      setInspection({ kind: 'checkpoint', index })
      if (checkpoint) {
        setRevealRequest((current) => ({
          lon: checkpoint.lon,
          lat: checkpoint.lat,
          nonce: (current?.nonce ?? 0) + 1,
        }))
      }
    },
    [route, setInspection],
  )
  const inspectStop = useCallback(
    (index: number) => {
      const stop = route?.rest_stops[index]
      setInspection({ kind: 'stop', index })
      if (stop) {
        setRevealRequest((current) => ({ lon: stop.lon, lat: stop.lat, nonce: (current?.nonce ?? 0) + 1 }))
      }
    },
    [route, setInspection],
  )

  const changeDeparture = () => {
    trip.setEditing(true)
    setWantsDepartureFocus(true)
    requestSnap('full')
  }
  const compare = () => {
    requestSnap('full')
    requestAnimationFrame(() => {
      comparison.current?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start',
      })
    })
  }
  const useExample = (example: ExampleTrip) => {
    trip.setValues((current) => ({ ...current, origin: example.origin, destination: example.destination }))
  }

  const dock = plan ? (
    <Timeline
      plan={plan}
      mode={mode}
      modes={modes}
      onModeChange={setModeId}
      visible={heatmapVisible}
      onVisibleChange={setHeatmapVisible}
      status={{
        loading: heatmap.isFetching,
        error: heatmap.isError ? heatmap.error.message : null,
        onRetry: () => void heatmap.refetch(),
      }}
    />
  ) : null

  const panel = (
    <Panel
      trip={trip}
      inspect={inspect}
      comparisonRef={comparison}
      departureFocus={wantsDepartureFocus}
      onDepartureFocused={() => {
        setWantsDepartureFocus(false)
      }}
      onChangeDeparture={changeDeparture}
      onCompare={compare}
      onExample={useExample}
    />
  )

  return (
    <div className="flex h-dvh bg-canvas">
      {wide ? (
        <aside className="w-[360px] shrink-0 overflow-y-auto border-r border-line bg-surface lg:w-[400px]">
          {panel}
        </aside>
      ) : null}
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1">
          <MapView
            plan={plan}
            selectedRouteId={selectedRouteId}
            hoveredRouteId={inspect.hoveredRouteId}
            hoveredCheckpoint={inspect.hoveredCheckpoint}
            revealRequest={revealRequest}
            heatmap={heatmap.data}
            mode={mode}
            heatmapVisible={heatmapVisible}
            onMap={setMap}
            onSelectRoute={trip.setSelectedRouteId}
            onHoverRoute={inspect.setHoveredRouteId}
            onHoverCheckpoint={inspect.setHoveredCheckpoint}
            onInspectCheckpoint={inspectCheckpoint}
            onInspectStop={inspectStop}
          />
        </div>
        {wide ? dock : null}
      </main>
      {wide ? null : (
        <PhoneSheet dock={dock} snapRequest={snapRequest} onSnap={() => undefined}>
          {panel}
        </PhoneSheet>
      )}
      {plan && route ? (
        <DetailLayer
          map={map}
          plan={plan}
          route={route}
          inspection={inspect.inspection}
          phone={!wide}
          onClose={clearInspection}
        />
      ) : null}
    </div>
  )
}
