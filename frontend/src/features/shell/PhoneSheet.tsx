import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react'
import { Sheet, type SheetRef } from 'react-modal-sheet'

import { FULL_GAP_PX, SNAP, type SnapName, snapPoints, type SnapRequest } from './snap'
import { useViewport } from './useViewport'

interface Props {
  children: ReactNode
  dock: (snap: SnapName) => ReactNode
  dockRef: (element: HTMLElement | null) => void
  initialSnap: SnapName
  snapRequest: SnapRequest | null
  onSnap: (name: SnapName) => void
}

const NAME_BY_INDEX: Partial<Record<number, SnapName>> = { 1: 'peek', 2: 'half', 3: 'full' }
const NEXT: Record<SnapName, SnapName> = { peek: 'half', half: 'full', full: 'peek' }
const STATE_TEXT: Record<SnapName, string> = {
  peek: 'Panel collapsed. Show more',
  half: 'Panel half open. Show more',
  full: 'Panel fully open. Collapse',
}

function SnapHandle() {
  const { currentSnap, snapTo } = Sheet.useContext()
  const name = NAME_BY_INDEX[currentSnap ?? SNAP.full] ?? 'full'
  return (
    <button
      type="button"
      aria-expanded={name !== 'peek'}
      className="flex h-11 w-full items-center justify-center"
      onClick={() => {
        snapTo(SNAP[NEXT[name]])
      }}
    >
      <span className="h-1 w-10 rounded-full bg-control" aria-hidden="true" />
      <span className="sr-only">{STATE_TEXT[name]}</span>
    </button>
  )
}

function DockSlot({ dock, dockRef }: Pick<Props, 'dock' | 'dockRef'>) {
  const { currentSnap } = Sheet.useContext()
  const name = NAME_BY_INDEX[currentSnap ?? SNAP.full] ?? 'full'
  return (
    <div ref={dockRef} className="absolute inset-x-0 bottom-full border-t border-line bg-surface">
      {dock(name)}
    </div>
  )
}

export function PhoneSheet({ children, dock, dockRef, initialSnap, snapRequest, onSnap }: Props) {
  const sheet = useRef<SheetRef>(null)
  const viewport = useViewport()

  useEffect(() => {
    if (snapRequest) {
      sheet.current?.snapTo(SNAP[snapRequest.name])
    }
  }, [snapRequest])

  return (
    <Sheet
      ref={sheet}
      isOpen
      disableDismiss
      disableScrollLocking
      snapPoints={snapPoints(viewport)}
      // The sheet loads lazily, so a plan can already have asked for a snap by the time it mounts.
      initialSnap={SNAP[snapRequest?.name ?? initialSnap]}
      onSnap={(index) => {
        const name = NAME_BY_INDEX[index]
        if (name) {
          onSnap(name)
        }
      }}
      onClose={() => undefined}
    >
      <Sheet.Container
        unstyled
        // The library sets its own container height inline, so only an important rule can fix the gap.
        className="h-(--sheet-h)! max-h-none! border-t border-line bg-surface"
        style={{ '--sheet-h': `calc(100dvh - ${FULL_GAP_PX.toString()}px)` } as CSSProperties}
        aria-label="Trip panel"
      >
        <DockSlot dock={dock} dockRef={dockRef} />
        <Sheet.Header unstyled>
          <SnapHandle />
        </Sheet.Header>
        <Sheet.Content unstyled className="min-h-0 flex-1">
          {children}
        </Sheet.Content>
      </Sheet.Container>
    </Sheet>
  )
}
