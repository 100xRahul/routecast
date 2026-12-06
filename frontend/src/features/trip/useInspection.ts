import { useCallback, useState } from 'react'

import type { Inspection, MileSpan } from './inspection'

/**
 * Hover and selection state shared by the panel, the map and the timeline. The selection outlives the detail
 * view: going back to the itinerary closes the detail and keeps the checkpoint selected everywhere.
 */
export function useInspection(initial: { inspection: Inspection | null; detailOpen: boolean }) {
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null)
  const [hoveredCheckpoint, setHoveredCheckpoint] = useState<number | null>(null)
  const [hoveredSpan, setHoveredSpan] = useState<MileSpan | null>(null)
  const [inspection, setSelection] = useState<Inspection | null>(initial.inspection)
  const [detailOpen, setDetailOpen] = useState(initial.inspection !== null && initial.detailOpen)
  const setInspection = useCallback((next: Inspection) => {
    setSelection(next)
    setDetailOpen(true)
  }, [])
  const closeDetail = useCallback(() => {
    setDetailOpen(false)
  }, [])
  const clearInspection = useCallback(() => {
    setSelection(null)
    setDetailOpen(false)
  }, [])
  return {
    hoveredRouteId,
    setHoveredRouteId,
    hoveredCheckpoint,
    setHoveredCheckpoint,
    hoveredSpan,
    setHoveredSpan,
    inspection,
    detailOpen,
    setInspection,
    closeDetail,
    clearInspection,
  }
}
