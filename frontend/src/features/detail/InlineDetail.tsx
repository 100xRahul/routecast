import { ArrowLeft } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'

import type { PlanResponse, Route } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { scrollToTop } from '../shell/scroll'
import type { Inspection } from '../trip/inspection'
import { detailFor } from './detailFor'

interface Props {
  plan: PlanResponse
  route: Route
  inspection: Inspection
  onBack: () => void
}

/** The checkpoint or stop detail in place of the itinerary, in the panel or sheet at every width. */
export function InlineDetail({ plan, route, inspection, onBack }: Props) {
  const root = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const target = detailFor(plan, route, inspection)

  useLayoutEffect(() => {
    // Only the panel's own scroller moves: scrollIntoView would also slide any clipped ancestor.
    if (root.current) {
      scrollToTop(root.current)
    }
    heading.current?.focus({ preventScroll: true })
  }, [inspection.kind, inspection.index])

  if (!target) {
    return null
  }
  return (
    <section ref={root} aria-labelledby="detail-title" className="border-t border-line px-4 py-3">
      <Button variant="secondary" size="lg" className="mb-3 w-full justify-start" onPress={onBack}>
        <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
        Back to itinerary
      </Button>
      <h2
        ref={heading}
        id="detail-title"
        tabIndex={-1}
        className="mb-2 text-title font-semibold outline-none"
      >
        {target.title}
      </h2>
      {target.content}
    </section>
  )
}
