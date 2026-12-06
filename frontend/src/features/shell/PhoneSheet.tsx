import { type ReactNode, useEffect, useRef } from 'react'
import { Sheet, type SheetRef } from 'react-modal-sheet'

import { SNAP, type SnapName, type SnapRequest } from './snap'

const SNAP_POINTS = [0, 148, 0.56, 1]

interface Props {
  children: ReactNode
  dock: ReactNode
  snapRequest: SnapRequest | null
  onSnap: (name: SnapName) => void
}

function DockSlot({ children }: { children: ReactNode }) {
  const { currentSnap } = Sheet.useContext()
  if (!children || currentSnap === SNAP.full) {
    return null
  }
  return <div className="absolute inset-x-0 bottom-full">{children}</div>
}

function SnapCycler() {
  const { currentSnap, snapTo } = Sheet.useContext()
  return (
    <button
      type="button"
      aria-label="Resize panel"
      className="flex h-6 w-full items-center justify-center"
      onClick={() => {
        snapTo(currentSnap === SNAP.full ? SNAP.peek : (currentSnap ?? SNAP.peek) + 1)
      }}
    >
      <span className="h-1 w-9 rounded-full bg-control" />
    </button>
  )
}

export function PhoneSheet({ children, dock, snapRequest, onSnap }: Props) {
  const sheet = useRef<SheetRef>(null)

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
      snapPoints={SNAP_POINTS}
      initialSnap={SNAP.full}
      onSnap={(index) => {
        const name = (Object.keys(SNAP) as SnapName[]).find((key) => SNAP[key] === index)
        if (name) {
          onSnap(name)
        }
      }}
      onClose={() => undefined}
    >
      <Sheet.Container
        unstyled
        className="rounded-t-float border border-b-0 border-line bg-surface shadow-float"
        aria-label="Trip panel"
      >
        <DockSlot>{dock}</DockSlot>
        <Sheet.Header unstyled>
          <SnapCycler />
        </Sheet.Header>
        <Sheet.Content unstyled className="min-h-0 flex-1">
          {children}
        </Sheet.Content>
      </Sheet.Container>
    </Sheet>
  )
}
