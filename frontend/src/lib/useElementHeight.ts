import { useCallback, useState } from 'react'
import { flushSync } from 'react-dom'

/** Tracks an element's rendered height; attach the returned callback ref to it. */
export function useElementHeight(): [number, (element: HTMLElement | null) => void] {
  const [height, setHeight] = useState(0)
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) {
      return
    }
    const observer = new ResizeObserver(([entry]) => {
      // Synchronously, so what depends on the height is placed in the frame the element changed in.
      flushSync(() => {
        setHeight(Math.round(entry?.borderBoxSize[0]?.blockSize ?? element.getBoundingClientRect().height))
      })
    })
    observer.observe(element)
    setHeight(Math.round(element.getBoundingClientRect().height))
    return () => {
      observer.disconnect()
    }
  }, [])
  return [height, ref]
}
