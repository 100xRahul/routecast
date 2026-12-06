import { useCallback, useState } from 'react'

import type { Inspection, MileSpan } from './inspection'

/** Hover and inspection state shared by the panel, the map and the timeline. */
export function useInspection(initial: Inspection | null = null) {
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null)
  const [hoveredCheckpoint, setHoveredCheckpoint] = useState<number | null>(null)
  const [hoveredSpan, setHoveredSpan] = useState<MileSpan | null>(null)
  const [inspection, setInspection] = useState<Inspection | null>(initial)
  const clearInspection = useCallback(() => {
    setInspection(null)
  }, [])
  return {
    hoveredRouteId,
    setHoveredRouteId,
    hoveredCheckpoint,
    setHoveredCheckpoint,
    hoveredSpan,
    setHoveredSpan,
    inspection,
    setInspection,
    clearInspection,
  }
}
