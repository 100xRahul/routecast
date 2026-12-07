import { TriangleAlert } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { Button } from '../../components/ui/Button'
import { scrollIntoScroller, scrollParent } from '../shell/scroll'
import type { PlanProblem as Problem } from '../trip/errors'

interface Props {
  problem: Problem
  onRetry: (() => void) | null
}

export function PlanProblem({ problem, onRetry }: Props) {
  const wait = problem.waitSeconds
  const root = useRef<HTMLElement>(null)
  useEffect(() => {
    const element = root.current
    const scroller = scrollParent(element)
    if (!element || !scroller) {
      return
    }
    // The sheet is still settling to its snap height and the form above is still laying out when the error
    // appears, so one scroll on mount measures a layout that is gone a frame later. Keep the error in view
    // through that, until the reader scrolls.
    const reveal = () => {
      scrollIntoScroller(element)
    }
    const resize = new ResizeObserver(reveal)
    resize.observe(scroller)
    if (scroller.firstElementChild) {
      resize.observe(scroller.firstElementChild)
    }
    const release = () => {
      resize.disconnect()
    }
    scroller.addEventListener('wheel', release, { once: true, passive: true })
    scroller.addEventListener('touchstart', release, { once: true, passive: true })
    scroller.addEventListener('keydown', release, { once: true })
    reveal()
    return () => {
      release()
      scroller.removeEventListener('wheel', release)
      scroller.removeEventListener('touchstart', release)
      scroller.removeEventListener('keydown', release)
    }
  }, [])
  return (
    <section ref={root} role="alert" className="border-t border-line px-4 py-4">
      <div className="flex items-start gap-3">
        <TriangleAlert
          size={16}
          strokeWidth={1.5}
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-danger"
        />
        <div className="min-w-0 space-y-1">
          <h2 className="text-title font-semibold">{problem.title}</h2>
          <p className="text-body text-ink-2">{problem.message}</p>
          {wait ? (
            <p className="text-body text-ink-2">
              Try again in {wait.toString()} {wait === 1 ? 'second' : 'seconds'}.
            </p>
          ) : null}
          {problem.saysInputsKept ? null : (
            <p className="text-small text-ink-3">Your trip details are still in the form.</p>
          )}
        </div>
      </div>
      {problem.retryable && onRetry ? (
        <Button className="mt-3" onPress={onRetry}>
          Try again
        </Button>
      ) : null}
    </section>
  )
}
