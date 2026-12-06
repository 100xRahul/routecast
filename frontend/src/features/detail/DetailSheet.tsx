import { X } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import { Sheet } from 'react-modal-sheet'

import { Button } from '../../components/ui/Button'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

export function DetailSheet({ title, onClose, children }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus()
  }, [])
  return (
    <Sheet isOpen detent="content" disableScrollLocking onClose={onClose}>
      <Sheet.Container
        unstyled
        role="dialog"
        aria-label={title}
        className="rounded-t-float border border-b-0 border-line bg-surface shadow-float"
      >
        <Sheet.Header unstyled>
          <div className="flex items-center justify-between px-4 pt-2">
            <span className="h-1 w-9 rounded-full bg-control" aria-hidden="true" />
            <Button
              ref={closeRef}
              variant="quiet"
              aria-label="Close detail"
              className="size-11 px-0"
              onPress={onClose}
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </Button>
          </div>
        </Sheet.Header>
        <Sheet.Content unstyled>
          <div className="px-4 pb-6">{children}</div>
        </Sheet.Content>
      </Sheet.Container>
    </Sheet>
  )
}
