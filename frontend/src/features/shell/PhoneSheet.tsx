import { animate, type AnimationPlaybackControls, motion, useMotionValue } from 'motion/react'
import { type PointerEvent, type ReactNode, useLayoutEffect, useRef, useState } from 'react'

import { MoreBelow } from '../../components/ui/MoreBelow'
import { useMediaQuery } from '../../lib/useMediaQuery'
import { type AnswerEnds, HANDLE_PX, nearestSnap, NEXT_SNAP, snapHeights, type SnapName } from './snap'
import { useViewport } from './useViewport'

interface Props {
  snap: SnapName
  onSnap: (name: SnapName) => void
  /** Reports the visible height the sheet is heading for, which the map camera pads for. */
  onHeight: (px: number) => void
  dock: (snap: SnapName) => ReactNode
  dockRef: (element: HTMLElement | null) => void
  /** The dock's measured height, which the half snap leaves room for. */
  dockPx: number
  /** Sticky actions at the bottom of the visible sheet at every snap; the bar takes no room while it renders nothing. */
  bar: ReactNode
  /** The bar steps aside while its next step is already on screen; the sheet keeps the height it measured for it. */
  barHidden: boolean
  children: ReactNode
}

const STATE_TEXT: Record<SnapName, string> = {
  peek: 'Panel collapsed. Show more',
  half: 'Panel half open. Show more',
  full: 'Panel fully open. Collapse',
}
const DRAG_START_PX = 6
const SNAP_MS = 0.2
// The action bar's own padding and button, before it has been measured.
const BAR_ESTIMATE_PX = 61
// The tallest phone dock (320 px wide), which the half snap returns to from the full one.
const DOCK_EXPANDED_PX = 149

interface Drag {
  startY: number
  startHeight: number
  lastY: number
  lastT: number
  velocity: number
  moved: boolean
}

interface Measured {
  /** Where the answer ends inside the content, or null before there is one: that is what the half snap shows. */
  answer: AnswerEnds | null
  /** The bar's height; null before it is measured, and while it is hidden, when the last one stands. */
  barPx: number | null
}

/**
 * Measured in the commit that brings the content, before paint, so the sheet is placed for the answer in the frame
 * the answer first shows rather than a frame later and again after each late change.
 */
function readMeasured(content: HTMLElement | null, bar: HTMLElement | null): Measured {
  const hazard = content?.querySelector('[data-answer-end]')
  const essential = content?.querySelector('[data-essential-end]')
  const from = content?.getBoundingClientRect().top ?? 0
  return {
    answer:
      hazard && essential
        ? {
            hazard: Math.round(hazard.getBoundingClientRect().bottom - from),
            essential: Math.round(essential.getBoundingClientRect().bottom - from),
          }
        : null,
    barPx: bar && !bar.hidden ? Math.round(bar.getBoundingClientRect().height) : null,
  }
}

const sameMeasured = (a: Measured, b: Measured) =>
  a.answer?.hazard === b.answer?.hazard && a.answer?.essential === b.answer?.essential && a.barPx === b.barPx

const keepBarPx = (current: Measured, next: Measured): Measured =>
  sameMeasured(current, { ...next, barPx: next.barPx ?? current.barPx })
    ? current
    : { ...next, barPx: next.barPx ?? current.barPx }

function useMeasured(children: ReactNode, bar: ReactNode, barHidden: boolean) {
  const content = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const [measured, setMeasured] = useState<Measured>({ answer: null, barPx: null })
  useLayoutEffect(() => {
    const apply = () => {
      const next = readMeasured(content.current, barRef.current)
      setMeasured((current) => keepBarPx(current, next))
    }
    apply()
  }, [children, bar, barHidden])
  useLayoutEffect(() => {
    const element = content.current
    if (!element) {
      return
    }
    let frame = 0
    const apply = () => {
      const next = readMeasured(element, barRef.current)
      setMeasured((current) => keepBarPx(current, next))
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(apply)
    }
    const resize = new ResizeObserver(schedule)
    resize.observe(element)
    // The bar changes height with what it offers (the frame's action comes and goes) without the content moving.
    if (barRef.current) {
      resize.observe(barRef.current)
    }
    const mutate = new MutationObserver(schedule)
    mutate.observe(element, { childList: true, subtree: true })
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      mutate.disconnect()
    }
  }, [])
  return { ...measured, content, barRef }
}

/**
 * The phone's bottom sheet. Its height is the only geometry: the container is exactly as tall as what shows, so
 * the scroller and the action bar end where the screen ends, and nothing is translated out of an ancestor that
 * a focus call or a restored scroll position could move.
 */
export function PhoneSheet({
  snap,
  onSnap,
  onHeight,
  dock,
  dockRef,
  dockPx,
  bar,
  barHidden,
  children,
}: Props) {
  const viewport = useViewport()
  // motion's own hook keeps the preference it saw at first render, so a setting changed while the page is open
  // (or an emulated one) would still animate.
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const { answer, barPx, content, barRef } = useMeasured(children, bar, barHidden)
  // The full snap condenses the dock, but the half it returns to shows it whole, so that is the room to keep.
  const dockRoom = snap === 'full' ? Math.max(dockPx, DOCK_EXPANDED_PX) : dockPx
  const heights = snapHeights(
    viewport,
    answer,
    barPx ?? BAR_ESTIMATE_PX,
    dockRoom,
    snap === 'full' ? dockPx : 0,
  )
  const target = heights[snap]
  const height = useMotionValue(target)
  const playing = useRef<AnimationPlaybackControls | null>(null)
  const placedFor = useRef<typeof viewport | null>(null)
  const placedSnap = useRef(snap)
  const drag = useRef<Drag | null>(null)
  const suppressClick = useRef(false)

  const settle = (to: number, instant: boolean) => {
    playing.current?.stop()
    if (instant || reducedMotion) {
      height.set(to)
    } else {
      playing.current = animate(height, to, { duration: SNAP_MS, ease: [0.25, 1, 0.5, 1] })
    }
  }

  useLayoutEffect(() => {
    // A resize, a rotation, the first paint or a new answer to fit recomputes the position outright; only a snap
    // change travels.
    settle(target, placedFor.current !== viewport || placedSnap.current === snap)
    placedFor.current = viewport
    placedSnap.current = snap
    onHeight(target)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- settle only reads refs and the stable motion value
  }, [target, viewport, snap])

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    playing.current?.stop()
    drag.current = {
      startY: event.clientY,
      startHeight: height.get(),
      lastY: event.clientY,
      lastT: event.timeStamp,
      velocity: 0,
      moved: false,
    }
  }
  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const state = drag.current
    if (!state) {
      return
    }
    const delta = state.startY - event.clientY
    state.moved ||= Math.abs(delta) > DRAG_START_PX
    if (state.moved) {
      const dt = Math.max(1, event.timeStamp - state.lastT)
      state.velocity = ((state.lastY - event.clientY) / dt) * 1000
      state.lastY = event.clientY
      state.lastT = event.timeStamp
      height.set(Math.min(heights.full, Math.max(heights.peek, state.startHeight + delta)))
    }
  }
  const onPointerUp = () => {
    const state = drag.current
    drag.current = null
    if (!state?.moved) {
      return
    }
    suppressClick.current = true
    const next = nearestSnap(heights, height.get(), state.velocity)
    onSnap(next)
    settle(heights[next], false)
  }

  return (
    <motion.div className="rc-over-map absolute inset-x-0 bottom-0 z-10" style={{ height }}>
      <div
        ref={dockRef}
        className="absolute inset-x-0 bottom-full border-t border-line bg-surface empty:hidden"
      >
        {dock(snap)}
      </div>
      <aside aria-label="Trip panel" className="flex h-full flex-col border-t border-line bg-surface">
        <button
          type="button"
          aria-expanded={snap !== 'peek'}
          className="flex w-full shrink-0 touch-none items-center justify-center"
          style={{ height: HANDLE_PX }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onClick={() => {
            if (suppressClick.current) {
              suppressClick.current = false
              return
            }
            onSnap(NEXT_SNAP[snap])
          }}
        >
          <span className="h-1 w-10 rounded-full bg-control" aria-hidden="true" />
          <span className="sr-only">{STATE_TEXT[snap]}</span>
        </button>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div ref={content}>{children}</div>
          <MoreBelow size="h-4 -mt-4" />
        </div>
        <div
          ref={barRef}
          hidden={barHidden}
          className="shrink-0 border-t border-line bg-surface px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] empty:hidden"
        >
          {bar}
        </div>
      </aside>
    </motion.div>
  )
}
