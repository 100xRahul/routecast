import { TriangleAlert } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { Button } from '../../components/ui/Button'
import { scrollIntoScroller } from '../shell/scroll'
import type { PlanProblem as Problem } from '../trip/errors'

interface Props {
  problem: Problem
  onRetry: (() => void) | null
}

export function PlanProblem({ problem, onRetry }: Props) {
  const wait = problem.waitSeconds
  const root = useRef<HTMLElement>(null)
  useEffect(() => {
    if (root.current) {
      scrollIntoScroller(root.current)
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
          <p className="text-small text-ink-3">Your trip details are still in the form.</p>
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
