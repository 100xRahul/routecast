import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { lazy, type ReactNode, Suspense, useEffect, useState } from 'react'

import { Button } from '../../components/ui/Button'
import { useElementHeight } from '../../lib/useElementHeight'
import { type CameraPadding, type CoveredArea, type LayoutMode, panelWidth } from './layout'
import { expectedCover, type SnapName } from './snap'
import { useViewport } from './useViewport'

// Only phones need the sheet and the animation library behind it.
const loadPhoneSheet = () => import('./PhoneSheet')
const PhoneSheet = lazy(() => loadPhoneSheet().then((module) => ({ default: module.PhoneSheet })))

const EDGE_PX = 24
const TOP_PX = 56
// The strip of map above a phone's dock is short, so it gives up no more than the pin needs.
const PHONE_TOP_PX = 12
// Past the panel and its collapse button, or past the button alone when the panel is hidden.
const PANEL_GAP_PX = 32
const COLLAPSED_GAP_PX = 56
const SHEET_GAP_PX = 16

interface Props {
  layout: LayoutMode
  snap: SnapName
  onSnap: (name: SnapName) => void
  collapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
  renderMap: (padding: CameraPadding, covered: CoveredArea) => ReactNode
  renderPanel: () => ReactNode
  renderBar: () => ReactNode
  /** The comparison is on screen, so its rows are the next step; the sheet keeps the bar's room. */
  barHidden: boolean
  renderDock: (snap: SnapName | null) => ReactNode
  strip: ReactNode
  /** On a phone, shown alone at the bottom instead of the sheet while a shared link is still planning. */
  pending: ReactNode
}

function CollapseButton({
  collapsed,
  left,
  onToggle,
}: {
  collapsed: boolean
  left: number
  onToggle: () => void
}) {
  return (
    <Button
      variant="secondary"
      aria-label={collapsed ? 'Show trip panel' : 'Hide trip panel'}
      aria-expanded={!collapsed}
      size="icon"
      className="absolute top-3 z-20 bg-surface shadow-float"
      style={{ left }}
      onPress={onToggle}
    >
      {collapsed ? (
        <PanelLeftOpen size={16} strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <PanelLeftClose size={16} strokeWidth={1.5} aria-hidden="true" />
      )}
    </Button>
  )
}

/**
 * What the bottom of the screen hides. Until the sheet exists the credit control waits where the answer will leave
 * room for it, so it moves little when the answer arrives instead of travelling from the bottom of the screen.
 */
function coveredPx(phone: boolean, holdingSheet: boolean, sheetPx: number, dockPx: number, height: number) {
  if (holdingSheet) {
    return expectedCover(height)
  }
  return phone ? sheetPx + dockPx : dockPx
}

export function Shell({
  layout,
  snap,
  onSnap,
  collapsed,
  onCollapsedChange,
  renderMap,
  renderPanel,
  renderBar,
  barHidden,
  renderDock,
  strip,
  pending,
}: Props) {
  const viewport = useViewport()
  const [sheetPx, setSheetPx] = useState(0)
  const [dockHeight, dockRef] = useElementHeight()
  const phone = layout === 'phone'
  const panelPx = panelWidth(layout, viewport.width)
  const hiddenPanel = !phone && collapsed
  const leftInset = phone || hiddenPanel ? 0 : panelPx
  const holdingSheet = phone && pending !== null

  useEffect(() => {
    if (holdingSheet) {
      void loadPhoneSheet()
    }
  }, [holdingSheet])

  const coveredBottom = coveredPx(phone, holdingSheet, sheetPx, dockHeight, viewport.height)
  const padding: CameraPadding = phone
    ? { top: PHONE_TOP_PX, right: EDGE_PX, left: EDGE_PX, bottom: coveredBottom + SHEET_GAP_PX }
    : {
        top: TOP_PX,
        right: EDGE_PX,
        left: leftInset + (hiddenPanel ? COLLAPSED_GAP_PX : PANEL_GAP_PX),
        bottom: coveredBottom + EDGE_PX,
      }

  return (
    <div className="relative h-dvh overflow-clip bg-canvas">
      {phone ? (
        <Suspense fallback={null}>
          {pending ? (
            <div className="absolute inset-x-0 bottom-0 z-10 bg-surface pb-[env(safe-area-inset-bottom)]">
              {pending}
            </div>
          ) : (
            <PhoneSheet
              snap={snap}
              onSnap={onSnap}
              onHeight={setSheetPx}
              dock={renderDock}
              dockRef={dockRef}
              dockPx={dockHeight}
              bar={renderBar()}
              barHidden={barHidden}
            >
              {renderPanel()}
            </PhoneSheet>
          )}
        </Suspense>
      ) : (
        <>
          <aside
            aria-label="Trip panel"
            hidden={hiddenPanel}
            className="rc-over-map absolute inset-y-0 left-0 z-10 flex flex-col border-r border-line bg-surface"
            style={{ width: panelPx }}
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{renderPanel()}</div>
            {strip}
          </aside>
          <CollapseButton
            collapsed={hiddenPanel}
            left={hiddenPanel ? 12 : panelPx + 12}
            onToggle={() => {
              onCollapsedChange(!collapsed)
            }}
          />
          <div
            ref={dockRef}
            className="rc-over-map absolute right-0 bottom-0 z-10 border-t border-line bg-surface empty:hidden"
            style={{ left: leftInset }}
          >
            {renderDock(null)}
          </div>
        </>
      )}
      <div className="absolute inset-0 z-0">
        {renderMap(padding, { left: leftInset, bottom: coveredBottom })}
      </div>
    </div>
  )
}
