import { useCallback, useState } from 'react'

import { useHeatmap } from './api/hooks'
import { CopyLinkButton } from './components/CopyLinkButton'
import { HEATMAP_MODES, type HeatmapMode } from './features/heatmap/ramps'
import { type FocusRequest, MapView } from './features/map/MapView'
import { ResultsPanel } from './features/routes/ResultsPanel'
import { Timeline } from './features/timeline/Timeline'
import { TripForm } from './features/trip-form/TripForm'
import { useTrip } from './features/trip-form/useTrip'

const LINK = 'underline underline-offset-2 hover:text-blue-700'

export function App() {
  const { values, setValues, plan, selectedRouteId, setSelectedRouteId, fieldErrors, mutation, submit } =
    useTrip()
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null)
  const [hoveredCheckpoint, setHoveredCheckpoint] = useState<number | null>(null)
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null)
  const [modeId, setModeId] = useState<HeatmapMode>('risk')
  const [heatmapVisible, setHeatmapVisible] = useState(true)
  const focusCheckpoint = useCallback((index: number) => {
    setFocusRequest((current) => ({ index, nonce: (current?.nonce ?? 0) + 1 }))
  }, [])
  const heatmap = useHeatmap(plan)
  const mode = HEATMAP_MODES.find((candidate) => candidate.id === modeId) ?? HEATMAP_MODES[0]
  if (!mode) {
    throw new Error('No heatmap modes configured')
  }

  return (
    <div className="flex h-dvh flex-col min-[900px]:flex-row">
      <main className="order-1 flex h-[55vh] min-w-0 flex-col min-[900px]:order-2 min-[900px]:h-auto min-[900px]:flex-1">
        <div className="relative min-h-0 flex-1">
          <MapView
            plan={plan}
            selectedRouteId={selectedRouteId}
            hoveredRouteId={hoveredRouteId}
            hoveredCheckpoint={hoveredCheckpoint}
            focusRequest={focusRequest}
            heatmap={heatmap.data}
            mode={mode}
            heatmapVisible={heatmapVisible}
            onSelectRoute={setSelectedRouteId}
            onHoverRoute={setHoveredRouteId}
            onHoverCheckpoint={setHoveredCheckpoint}
          />
        </div>
        {plan ? (
          <Timeline
            plan={plan}
            mode={mode}
            onModeChange={setModeId}
            visible={heatmapVisible}
            onVisibleChange={setHeatmapVisible}
            status={{
              loading: heatmap.isFetching,
              error: heatmap.isError ? heatmap.error.message : null,
              onRetry: () => void heatmap.refetch(),
            }}
          />
        ) : null}
      </main>
      <aside className="order-2 min-h-0 flex-1 overflow-y-auto border-slate-200 bg-slate-50 min-[900px]:order-1 min-[900px]:w-[420px] min-[900px]:flex-none min-[900px]:border-r">
        <div className="space-y-4 p-4">
          <header>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">RouteCast</h1>
            <p className="text-sm text-slate-600">Weather-aware truck routing</p>
          </header>
          <TripForm
            values={values}
            onChange={setValues}
            onSubmit={submit}
            serverErrors={fieldErrors}
            pending={mutation.isPending}
          />
          <div className="flex justify-end">
            <CopyLinkButton values={values} />
          </div>
          {mutation.isError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {mutation.error.message}
            </div>
          ) : null}
          {plan && selectedRouteId ? (
            <div
              className={mutation.isPending ? 'opacity-50 transition-opacity' : 'transition-opacity'}
              aria-busy={mutation.isPending}
            >
              <ResultsPanel
                plan={plan}
                selectedRouteId={selectedRouteId}
                hoveredCheckpoint={hoveredCheckpoint}
                onSelectRoute={setSelectedRouteId}
                onHoverRoute={setHoveredRouteId}
                onHoverCheckpoint={setHoveredCheckpoint}
                onFocusCheckpoint={focusCheckpoint}
              />
            </div>
          ) : null}
          <footer className="border-t border-slate-200 pt-3 text-[11px] leading-relaxed text-slate-500">
            Map data ©{' '}
            <a
              className={LINK}
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              OpenStreetMap
            </a>{' '}
            contributors · Basemap{' '}
            <a className={LINK} href="https://openfreemap.org" target="_blank" rel="noreferrer">
              OpenFreeMap
            </a>{' '}
            · Routing{' '}
            <a className={LINK} href="https://valhalla.github.io/valhalla/" target="_blank" rel="noreferrer">
              Valhalla
            </a>{' '}
            · Weather{' '}
            <a className={LINK} href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo
            </a>
          </footer>
        </div>
      </aside>
    </div>
  )
}
