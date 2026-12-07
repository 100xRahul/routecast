import { useEffect, useState } from 'react'

import { Button } from '../../components/ui/Button'

const SLOW_AFTER_MS = 8000

function Skeleton({ className }: { className: string }) {
  return <div className={`rc-skeleton ${className}`} />
}

/** What a running request says and the way out of it. It sits where Plan routes was, so it is where the eyes are. */
export function PlanningStatus({ onCancel }: { onCancel: () => void }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => {
      setSlow(true)
    }, SLOW_AFTER_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [])

  return (
    <div className="flex items-center justify-between gap-3">
      <p role="status" className="min-w-0 text-body text-ink">
        Planning truck routes and sampling weather at each checkpoint.
        {slow ? <span className="block text-ink-2">Long trips sample more weather points.</span> : null}
      </p>
      <Button className="shrink-0" onPress={onCancel}>
        Cancel
      </Button>
    </div>
  )
}

/** The answer's layout in outline, so it arrives where the skeleton was. */
export function PlanningSkeleton() {
  return (
    <section aria-label="Planning" aria-busy="true" className="border-t border-line px-4 py-4">
      <div className="space-y-3" aria-hidden="true">
        <Skeleton className="h-6 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-10 w-full" />
        <div className="space-y-2 pt-3">
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-28 w-full" />
          ))}
        </div>
      </div>
    </section>
  )
}
