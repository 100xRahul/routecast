import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { type CSSProperties, lazy, type ReactNode, Suspense, useState } from 'react'

import { Button } from '../../components/ui/Button'
import { useElementHeight } from '../../lib/useElementHeight'
import { type CameraPadding, type LayoutMode } from './layout'
import { snapHeights, type SnapName, type SnapRequest } from './snap'
import { usePanelCollapsed } from './usePanelCollapsed'
import { useViewport } from './useViewport'

// Only phones need the sheet and the animation library behind it.
const PhoneSheet = lazy(() => import('./PhoneSheet').then((module) => ({ default: module.PhoneSheet })))

const DESKTOP_PANEL_PX = 400
const TABLET_PANEL_PX = 340
const TABLET_PANEL_SHARE = 0.42
const EDGE_PX = 24
// Below this much visible map the credit control would land on the zoom buttons; the panel footer repeats the credit.
const MIN_CREDIT_ROOM_PX = 140
// The compact credit button sits in the bottom corner of the visible map, so pins keep clear of it.
const CREDIT_CLEAR_PX = 44

interface Props {
  layout: LayoutMode
  initialSnap: SnapName
  snapRequest: SnapRequest | null
  renderMap: (padding: CameraPadding) => ReactNode
  renderPanel: () => ReactNode
  renderDock: (snap: SnapName | null) => ReactNode
  strip: ReactNode
}

function WidePanel({
  tablet,
  collapsed,
  onToggle,
  strip,
  children,
}: {
  tablet: boolean
  collapsed: boolean
  onToggle: () => void
  strip: ReactNode
  children: ReactNode
}) {
  const width = tablet ? 'w-[min(340px,42vw)]' : 'w-[400px]'
  return (
    <>
      <aside
        aria-label="Trip panel"
        hidden={collapsed}
        className={`absolute inset-y-0 left-0 z-10 flex ${width} flex-col border-r border-line bg-surface`}
      >
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {strip}
      </aside>
      {tablet ? (
        <Button
          variant="secondary"
          aria-label={collapsed ? 'Show trip panel' : 'Hide trip panel'}
          aria-expanded={!collapsed}
          size="icon"
          className={`absolute top-3 z-20 bg-surface shadow-float ${collapsed ? 'left-3' : 'left-[min(352px,calc(42vw+12px))]'}`}
          onPress={onToggle}
        >
          {collapsed ? (
            <PanelLeftOpen size={16} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <PanelLeftClose size={16} strokeWidth={1.5} aria-hidden="true" />
          )}
        </Button>
      ) : null}
    </>
  )
}

export function Shell({
  layout,
  initialSnap,
  snapRequest,
  renderMap,
  renderPanel,
  renderDock,
  strip,
}: Props) {
  const viewport = useViewport()
  const [snap, setSnap] = useState<SnapName>(initialSnap)
  const [collapsed, setCollapsed] = usePanelCollapsed()
  const [dockHeight, dockRef] = useElementHeight()
  const phone = layout === 'phone'
  const panelPx =
    layout === 'desktop' ? DESKTOP_PANEL_PX : Math.min(TABLET_PANEL_PX, viewport.width * TABLET_PANEL_SHARE)
  const hiddenPanel = layout === 'tablet' && collapsed
  const leftInset = phone || hiddenPanel ? 0 : panelPx

  const coveredBottom = phone ? snapHeights(viewport)[snap] + dockHeight : dockHeight
  const padding: CameraPadding = phone
    ? { top: 56, right: EDGE_PX, left: EDGE_PX, bottom: coveredBottom + CREDIT_CLEAR_PX }
    : {
        top: 56,
        right: EDGE_PX,
        left: leftInset + (hiddenPanel ? 56 : 32),
        bottom: coveredBottom + EDGE_PX + 16,
      }

  return (
    <div className="relative h-dvh overflow-hidden bg-canvas">
      <div
        className="absolute inset-0"
        style={
          {
            '--map-covered-bottom': `${(viewport.height - coveredBottom < MIN_CREDIT_ROOM_PX ? viewport.height : coveredBottom).toString()}px`,
            '--map-covered-left': `${leftInset.toString()}px`,
          } as CSSProperties
        }
      >
        {renderMap(padding)}
      </div>
      {phone ? (
        <Suspense fallback={null}>
          <PhoneSheet
            dock={renderDock}
            dockRef={dockRef}
            initialSnap={initialSnap}
            snapRequest={snapRequest}
            onSnap={setSnap}
          >
            {renderPanel()}
          </PhoneSheet>
        </Suspense>
      ) : (
        <>
          <WidePanel
            tablet={layout === 'tablet'}
            collapsed={hiddenPanel}
            strip={strip}
            onToggle={() => {
              setCollapsed(!collapsed)
            }}
          >
            {renderPanel()}
          </WidePanel>
          <div
            ref={dockRef}
            className="absolute right-0 bottom-0 z-10 border-t border-line bg-surface"
            style={{ left: leftInset }}
          >
            {renderDock(null)}
          </div>
        </>
      )}
    </div>
  )
}
