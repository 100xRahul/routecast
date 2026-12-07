import {
  animate,
  type AnimationPlaybackControls,
  motion,
  useMotionValue,
  useReducedMotion,
} from 'motion/react'
import { type PointerEvent, type ReactNode, useLayoutEffect, useRef, useState } from 'react'

import { useElementHeight } from '../../lib/useElementHeight'
import { HANDLE_PX, nearestSnap, NEXT_SNAP, snapHeights, type SnapName } from './snap'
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
  /** Sticky actions at the bottom of the visible sheet, or null when the content has none. */
  bar: ReactNode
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
// The dock with its departure action on a 360 to 390 px phone.
const DOCK_EXPANDED_PX = 161

interface Drag {
  startY: number
  startHeight: number
  lastY: number
  lastT: number
  velocity: number
  moved: boolean
}

/** Where the answer ends inside the content, or null before there is one: that is what the half snap shows. */
function useAnswerBottom() {
  const content = useRef<HTMLDivElement>(null)
  const [bottom, setBottom] = useState<number | null>(null)
  useLayoutEffect(() => {
    const element = content.current
    if (!element) {
      return
    }
    let frame = 0
    const measure = () => {
      const marker = element.querySelector('[data-answer-end]')
      setBottom(
        marker
          ? Math.round(marker.getBoundingClientRect().bottom - element.getBoundingClientRect().top)
          : null,
      )
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    const resize = new ResizeObserver(schedule)
    resize.observe(element)
    const mutate = new MutationObserver(schedule)
    mutate.observe(element, { childList: true, subtree: true })
    measure()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      mutate.disconnect()
    }
  }, [])
  return [bottom, content] as const
}

/**
 * The phone's bottom sheet. Its height is the only geometry: the container is exactly as tall as what shows, so
 * the scroller and the action bar end where the screen ends, and nothing is translated out of an ancestor that
 * a focus call or a restored scroll position could move.
 */
export function PhoneSheet({ snap, onSnap, onHeight, dock, dockRef, dockPx, bar, children }: Props) {
  const viewport = useViewport()
  const reducedMotion = useReducedMotion()
  const [answerBottom, content] = useAnswerBottom()
  const [measuredBar, barRef] = useElementHeight()
  // The full snap condenses the dock, but the half it returns to shows it whole, so that is the room to keep.
  const dockRoom = snap === 'full' ? Math.max(dockPx, DOCK_EXPANDED_PX) : dockPx
  const heights = snapHeights(viewport, answerBottom, measuredBar || BAR_ESTIMATE_PX, dockRoom)
  const target = heights[snap]
  const height = useMotionValue(target)
  const playing = useRef<AnimationPlaybackControls | null>(null)
  const placedFor = useRef<typeof viewport | null>(null)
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
    // A resize, a rotation or the first paint recomputes the position outright; only a snap change travels.
    settle(target, placedFor.current !== viewport)
    placedFor.current = viewport
    onHeight(target)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- settle only reads refs and the stable motion value
  }, [target, viewport])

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
    // Not fully opaque on purpose: Chromium without a GPU culls a WebGL canvas against an opaque layer that
    // spans its width and bottom edge and then draws none of the strip above it (crbug-class occlusion bug).
    <motion.div className="absolute inset-x-0 bottom-0 z-10 opacity-[0.999]" style={{ height }}>
      <div ref={dockRef} className="absolute inset-x-0 bottom-full border-t border-line bg-surface">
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
        </div>
        {snap !== 'peek' && bar ? (
          <div
            ref={barRef}
            className="shrink-0 border-t border-line bg-surface px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]"
          >
            {bar}
          </div>
        ) : null}
      </aside>
    </motion.div>
  )
}
