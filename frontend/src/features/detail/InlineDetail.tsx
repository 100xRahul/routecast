import { ArrowLeft } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'

import type { PlanResponse, Route } from '../../api/types'
import { Button } from '../../components/ui/Button'
import type { Inspection } from '../trip/inspection'
import { detailFor } from './detailFor'

interface Props {
  plan: PlanResponse
  route: Route
  inspection: Inspection
  onBack: () => void
}

function scrollParent(element: HTMLElement | null): HTMLElement | null {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) {
      return node
    }
  }
  return null
}

/** The checkpoint detail in place of the itinerary, in the same sheet; Back restores scroll and focus. */
export function InlineDetail({ plan, route, inspection, onBack }: Props) {
  const root = useRef<HTMLElement>(null)
  const target = detailFor(plan, route, inspection)

  useLayoutEffect(() => {
    const scroller = scrollParent(root.current)
    const saved = scroller?.scrollTop ?? 0
    const opener = document.activeElement
    root.current?.scrollIntoView({ block: 'start' })
    return () => {
      requestAnimationFrame(() => {
        if (scroller) {
          scroller.scrollTop = saved
        }
        if (opener instanceof HTMLElement && opener.isConnected) {
          opener.focus()
        }
      })
    }
  }, [])

  if (!target) {
    return null
  }
  return (
    <section ref={root} aria-label={target.title} className="border-t border-line px-4 py-3">
      <Button variant="secondary" size="lg" className="mb-3 w-full justify-start" onPress={onBack}>
        <ArrowLeft size={16} strokeWidth={1.5} aria-hidden="true" />
        Back to itinerary
      </Button>
      <h2 className="mb-2 text-title font-semibold">{target.title}</h2>
      {target.content}
    </section>
  )
}
