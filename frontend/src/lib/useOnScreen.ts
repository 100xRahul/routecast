import { useEffect, useState } from 'react'

/** Whether at least `ratio` of the element shows; clipping by a scroller counts, so a sheet's hidden part does not. */
export function useOnScreen(element: HTMLElement | null, ratio: number): boolean {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (!element) {
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setSeen(Boolean(entry?.isIntersecting) && (entry?.intersectionRatio ?? 0) >= ratio)
      },
      { threshold: [0, ratio] },
    )
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [element, ratio])
  return element !== null && seen
}
