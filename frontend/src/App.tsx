import type { Map as MapLibreMap } from 'maplibre-gl'
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'

import { useHeatmap } from './api/hooks'
import { playback } from './features/heatmap/playback'
import { type HeatmapMode, heatmapModes } from './features/heatmap/ramps'
import type { RevealRequest } from './features/map/MapView'
import { Announcer } from './features/panel/Announcer'
import { Panel } from './features/panel/Panel'
import { PhoneActions } from './features/panel/PhoneActions'
import { PlanningStatus } from './features/panel/PlanningStatus'
import { ForecastStrip, Timeline, usePreloadPlanViews } from './features/planViews'
import { useLayoutMode } from './features/shell/layout'
import { scrollToTop } from './features/shell/scroll'
import { Shell } from './features/shell/Shell'
import type { SnapName } from './features/shell/snap'
import { usePanelCollapsed } from './features/shell/usePanelCollapsed'
import { type Restored, restoreSession, saveSession } from './features/trip/session'
import { useInspection } from './features/trip/useInspection'
import { useTrip } from './features/trip/useTrip'
import { EXAMPLE_TRIP } from './features/trip-form/exampleTrips'
import { useTheme } from './lib/theme'
import { decodePlanRequest } from './lib/urlState'
import { useOnScreen } from './lib/useOnScreen'

const MapView = lazy(() => import('./features/map/MapView').then((module) => ({ default: module.MapView })))

// Enough of the comparison on screen that its own rows, not the action bar, are the next step.
const COMPARISON_SEEN_RATIO = 0.25

/** A plan to show, or a link about to plan, opens the sheet at the answer; an empty form opens it for typing. */
function startingSnap(restored: Restored): SnapName {
  return restored.session.plan || decodePlanRequest(window.location.search) ? 'half' : 'full'
}

/** With results (not the form) showing, the comparison on screen is the next step, so the action bar steps aside. */
function comparisonRulesBar(comparisonSeen: boolean, { editing, plan }: ReturnType<typeof useTrip>) {
  return comparisonSeen && !editing && plan !== null
}

export function App() {
  const [restored] = useState(restoreSession)
  const [snap, setSnap] = useState<SnapName>(() => startingSnap(restored))
  const requestSnap = setSnap
  const inspect = useInspection({
    inspection: restored.session.inspection ?? null,
    detailOpen: restored.session.detailOpen ?? true,
  })
  const { clearInspection } = inspect
  const trip = useTrip(
    useCallback(() => {
      requestSnap('half')
      clearInspection()
    }, [requestSnap, clearInspection]),
    restored,
  )
  const [, setMap] = useState<MapLibreMap | null>(null)
  const [revealRequest, setRevealRequest] = useState<RevealRequest | null>(null)
  const [wantsDepartureFocus, setWantsDepartureFocus] = useState(false)
  const [modeId, setModeId] = useState<HeatmapMode>(restored.session.mode ?? 'risk')
  const [heatmapVisible, setHeatmapVisible] = useState(true)
  const [comparison, setComparison] = useState<HTMLElement | null>(null)
  const comparisonSeen = useOnScreen(comparison, COMPARISON_SEEN_RATIO)
  const [collapsed, setCollapsed] = usePanelCollapsed()
  const layout = useLayoutMode()
  const phone = layout === 'phone'
  const theme = useTheme()
  const modes = useMemo(() => heatmapModes(theme), [theme])
  const mode = modes.find((candidate) => candidate.id === modeId) ?? modes[0]
  if (!mode) {
    throw new Error('No heatmap modes configured')
  }
  const { plan, selectedRouteId } = trip
  usePreloadPlanViews(trip)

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
    saveSession({ inspection: inspect.inspection, detailOpen: inspect.detailOpen })
  }, [inspect.inspection, inspect.detailOpen])
  const heatmap = useHeatmap(plan)
  const route = plan?.routes.find((r) => r.id === selectedRouteId)

  const { setInspection } = inspect
  /** The detail opens in the panel, so a panel that is hidden or at its smallest has to make room first. */
  const showDetail = useCallback(
    (lon: number, lat: number) => {
      setCollapsed(false)
      if (snap === 'peek') {
        requestSnap('half')
      }
      setRevealRequest((current) => ({ lon, lat, nonce: (current?.nonce ?? 0) + 1 }))
    },
    [setCollapsed, snap, requestSnap],
  )
  const inspectCheckpoint = useCallback(
    (routeId: string, index: number) => {
      const checkpoint = plan?.routes.find((r) => r.id === routeId)?.checkpoints[index]
      setInspection({ kind: 'checkpoint', index })
      if (checkpoint) {
        showDetail(checkpoint.lon, checkpoint.lat)
      }
    },
    [plan, setInspection, showDetail],
  )
  const inspectStop = useCallback(
    (index: number) => {
      const stop = route?.rest_stops[index]
      setInspection({ kind: 'stop', index })
      if (stop) {
        showDetail(stop.lon, stop.lat)
      }
    },
    [route, setInspection, showDetail],
  )

  const { setSelectedRouteId } = trip
  const selectRoute = useCallback(
    (routeId: string) => {
      if (routeId !== selectedRouteId) {
        clearInspection()
      }
      setSelectedRouteId(routeId)
    },
    [selectedRouteId, clearInspection, setSelectedRouteId],
  )
  const choose = (routeId: string, index: number) => {
    setSelectedRouteId(routeId)
    inspectCheckpoint(routeId, index)
  }

  const changeDeparture = () => {
    trip.setEditing(true)
    setWantsDepartureFocus(true)
    requestSnap('full')
  }
  const compare = () => {
    requestSnap('full')
    if (comparison) {
      scrollToTop(comparison)
    }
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

  const renderDock = (dockSnap: SnapName | null) => (
    <Suspense fallback={null}>
      {plan && route ? (
        <Timeline
          plan={plan}
          route={route}
          condensed={phone && dockSnap === 'full'}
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
          departureSlot={!phone}
          onUseAsDeparture={useAsDeparture}
        />
      ) : null}
    </Suspense>
  )

  const strip = (
    <Suspense fallback={null}>
      {plan ? <ForecastStrip plan={plan} updating={trip.updating} onUpdate={trip.update} /> : null}
    </Suspense>
  )

  const renderPanel = () => (
    <Panel
      trip={trip}
      inspect={inspect}
      comparisonRef={setComparison}
      phone={phone}
      strip={strip}
      departureFocus={wantsDepartureFocus}
      onDepartureFocused={() => {
        setWantsDepartureFocus(false)
      }}
      onChangeDeparture={changeDeparture}
      onSelectRoute={selectRoute}
      onChoose={choose}
      onFillExample={layout === 'desktop' ? fillExample : undefined}
    />
  )

  const inspectedCheckpoint = inspect.inspection?.kind === 'checkpoint' ? inspect.inspection.index : null

  return (
    <>
      <Announcer trip={trip} />
      <Shell
        layout={layout}
        snap={snap}
        onSnap={setSnap}
        collapsed={collapsed}
        onCollapsedChange={setCollapsed}
        renderPanel={renderPanel}
        renderBar={() => (
          <PhoneActions
            trip={trip}
            onCompare={compare}
            onChangeDeparture={changeDeparture}
            onUseAsDeparture={useAsDeparture}
          />
        )}
        barHidden={comparisonRulesBar(comparisonSeen, trip)}
        renderDock={renderDock}
        strip={strip}
        pending={
          trip.awaiting ? (
            <section aria-label="Planning" aria-busy="true" className="border-t border-line px-4 py-4">
              <PlanningStatus onCancel={trip.cancel} />
            </section>
          ) : null
        }
        renderMap={(padding, covered) => (
          <Suspense fallback={null}>
            <MapView
              plan={plan}
              selectedRouteId={selectedRouteId}
              hoveredRouteId={inspect.hoveredRouteId}
              hoveredCheckpoint={inspect.hoveredCheckpoint}
              selectedCheckpoint={inspectedCheckpoint}
              revealRequest={revealRequest}
              padding={padding}
              covered={covered}
              heatmap={heatmap.data}
              mode={mode}
              heatmapVisible={heatmapVisible}
              onMap={setMap}
              onSelectRoute={selectRoute}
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
    </>
  )
}
