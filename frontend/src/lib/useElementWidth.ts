import { useCallback, useState } from 'react'

/** Tracks an element's border-box width in px, so its own padding cannot flip a decision made from it. */
export function useElementWidth(): [number, (element: HTMLElement | null) => void] {
  const [width, setWidth] = useState(0)
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) {
      return
    }
    const observer = new ResizeObserver(([entry]) => {
      setWidth(entry?.borderBoxSize[0]?.inlineSize ?? element.getBoundingClientRect().width)
    })
    observer.observe(element)
    setWidth(element.getBoundingClientRect().width)
    return () => {
      observer.disconnect()
    }
  }, [])
  return [width, ref]
}
