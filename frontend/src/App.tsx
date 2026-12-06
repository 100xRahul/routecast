import type { Map as MapLibreMap } from 'maplibre-gl'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useHeatmap } from './api/hooks'
import { playback } from './features/heatmap/playback'
import { type HeatmapMode, heatmapModes } from './features/heatmap/ramps'
import type { RevealRequest } from './features/map/MapView'
import { Panel } from './features/panel/Panel'
import { useLayoutMode } from './features/shell/layout'
import { Shell } from './features/shell/Shell'
import type { SnapName, SnapRequest } from './features/shell/snap'
import { restoreSession, saveSession } from './features/trip/session'
import { useInspection } from './features/trip/useInspection'
import { useTrip } from './features/trip/useTrip'
import { EXAMPLE_TRIP } from './features/trip-form/exampleTrips'
import { useTheme } from './lib/theme'

const MapView = lazy(() => import('./features/map/MapView').then((module) => ({ default: module.MapView })))
const DetailLayer = lazy(() =>
  import('./features/detail/DetailLayer').then((module) => ({ default: module.DetailLayer })),
)
const ForecastStrip = lazy(() =>
  import('./features/panel/ForecastStrip').then((module) => ({ default: module.ForecastStrip })),
)
const Timeline = lazy(() =>
  import('./features/timeline/Timeline').then((module) => ({ default: module.Timeline })),
)

export function App() {
  const [snapRequest, setSnapRequest] = useState<SnapRequest | null>(null)
  const requestSnap = useCallback((name: SnapName) => {
    setSnapRequest((current) => ({ name, nonce: (current?.nonce ?? 0) + 1 }))
  }, [])
  const [restored] = useState(restoreSession)
  const inspect = useInspection(restored.session.inspection ?? null)
  const { clearInspection } = inspect
  const trip = useTrip(
    useCallback(() => {
      requestSnap('half')
      clearInspection()
    }, [requestSnap, clearInspection]),
    restored,
  )
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const [revealRequest, setRevealRequest] = useState<RevealRequest | null>(null)
  const [wantsDepartureFocus, setWantsDepartureFocus] = useState(false)
  const [modeId, setModeId] = useState<HeatmapMode>(restored.session.mode ?? 'risk')
  const [heatmapVisible, setHeatmapVisible] = useState(true)
  const comparison = useRef<HTMLElement>(null)
  const layout = useLayoutMode()
  const phone = layout === 'phone'
  const theme = useTheme()
  const modes = useMemo(() => heatmapModes(theme), [theme])
  const mode = modes.find((candidate) => candidate.id === modeId) ?? modes[0]
  if (!mode) {
    throw new Error('No heatmap modes configured')
  }
  const { plan, selectedRouteId } = trip

  useEffect(() => {
    playback.setHour(restored.session.hour ?? 0)
    return playback.subscribe(() => {
      saveSession({ hour: playback.hour })
    })
  }, [restored])
  useEffect(() => {
    saveSession({ mode: modeId })
  }, [modeId])
  useEffect(() => {
    saveSession({ inspection: inspect.inspection })
  }, [inspect.inspection])
  const heatmap = useHeatmap(plan)
  const route = plan?.routes.find((r) => r.id === selectedRouteId)

  const { setInspection } = inspect
  const inspectCheckpoint = useCallback(
    (routeId: string, index: number) => {
      const checkpoint = plan?.routes.find((r) => r.id === routeId)?.checkpoints[index]
      setInspection({ kind: 'checkpoint', index })
      if (checkpoint) {
        setRevealRequest((current) => ({
          lon: checkpoint.lon,
          lat: checkpoint.lat,
          nonce: (current?.nonce ?? 0) + 1,
        }))
      }
    },
    [plan, setInspection],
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
  const choose = (routeId: string, index: number) => {
    trip.setSelectedRouteId(routeId)
    inspectCheckpoint(routeId, index)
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
  const fillExample = () => {
    trip.setValues((current) => ({
      ...current,
      origin: EXAMPLE_TRIP.origin,
      destination: EXAMPLE_TRIP.destination,
    }))
  }

  const useAsDeparture = (localText: string) => {
    trip.setValues((current) => ({ ...current, departureLocal: localText }))
    changeDeparture()
  }

  const renderDock = (snap: SnapName | null) =>
    plan && route ? (
      <Suspense fallback={null}>
        <Timeline
          plan={plan}
          route={route}
          condensed={phone && snap === 'full'}
          mode={mode}
          modes={modes}
          onModeChange={setModeId}
          visible={heatmapVisible}
          onVisibleChange={setHeatmapVisible}
          heatmap={heatmap.data}
          status={{
            loading: heatmap.isFetching,
            error: heatmap.isError ? heatmap.error.message : null,
            onRetry: () => void heatmap.refetch(),
          }}
          onUseAsDeparture={useAsDeparture}
        />
      </Suspense>
    ) : null

  const strip = plan ? (
    <Suspense fallback={null}>
      <ForecastStrip plan={plan} updating={trip.updating} onUpdate={trip.update} />
    </Suspense>
  ) : null

  const renderPanel = () => (
    <Panel
      trip={trip}
      inspect={inspect}
      comparisonRef={comparison}
      phone={phone}
      strip={strip}
      departureFocus={wantsDepartureFocus}
      onDepartureFocused={() => {
        setWantsDepartureFocus(false)
      }}
      onChangeDeparture={changeDeparture}
      onCompare={compare}
      onChoose={choose}
      onFillExample={layout === 'desktop' ? fillExample : undefined}
    />
  )

  return (
    <>
      <Shell
        layout={layout}
        initialSnap={restored.session.plan ? 'half' : 'full'}
        snapRequest={snapRequest}
        renderPanel={renderPanel}
        renderDock={renderDock}
        strip={phone ? null : strip}
        renderMap={(padding) => (
          <Suspense fallback={null}>
            <MapView
              plan={plan}
              selectedRouteId={selectedRouteId}
              hoveredRouteId={inspect.hoveredRouteId}
              hoveredCheckpoint={inspect.hoveredCheckpoint}
              selectedCheckpoint={inspect.inspection?.kind === 'checkpoint' ? inspect.inspection.index : null}
              revealRequest={revealRequest}
              padding={padding}
              heatmap={heatmap.data}
              mode={mode}
              heatmapVisible={heatmapVisible}
              onMap={setMap}
              onSelectRoute={trip.setSelectedRouteId}
              onHoverRoute={inspect.setHoveredRouteId}
              onHoverCheckpoint={inspect.setHoveredCheckpoint}
              onInspectCheckpoint={(index) => {
                if (selectedRouteId) {
                  inspectCheckpoint(selectedRouteId, index)
                }
              }}
              onInspectStop={inspectStop}
            />
          </Suspense>
        )}
      />
      {plan && route && !phone ? (
        <Suspense fallback={null}>
          <DetailLayer
            map={map}
            plan={plan}
            route={route}
            inspection={inspect.inspection}
            onClose={clearInspection}
          />
        </Suspense>
      ) : null}
    </>
  )
}
