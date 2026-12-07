import clsx from 'clsx'
import { useCallback, useState } from 'react'

import { scrollParent } from '../../features/shell/scroll'

interface Props {
  /** The fade's height, a Tailwind `h-` class; the same value pulls it back over the content with `-mt-`. */
  size: 'h-4 -mt-4' | 'h-8 -mt-8'
}

/**
 * A fade at the bottom of a scroller while it holds more than shows, so the rest is not left unseen. It sits last
 * inside the scroller, takes no room, and finds the scroller that holds it.
 */
export function MoreBelow({ size }: Props) {
  const [more, setMore] = useState(false)
  const ref = useCallback((fade: HTMLElement | null) => {
    const scroller = scrollParent(fade)
    if (!scroller) {
      return
    }
    const update = () => {
      setMore(scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 1)
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    const resize = new ResizeObserver(update)
    resize.observe(scroller)
    if (scroller.firstElementChild) {
      resize.observe(scroller.firstElementChild)
    }
    return () => {
      scroller.removeEventListener('scroll', update)
      resize.disconnect()
    }
  }, [])
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={clsx(
        'pointer-events-none sticky bottom-0 bg-linear-to-t from-surface to-transparent',
        size,
        more ? 'opacity-100' : 'opacity-0',
      )}
    />
  )
}
