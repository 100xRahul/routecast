import type { Position } from '../../api/types'
import { type Box, intersects, isInside } from './boxes'

/** Which edge of the label sits on the route point, so the label lies on the opposite side of it. */
export type Anchor = 'bottom' | 'top' | 'left' | 'right'

export interface Callout {
  routeId: string
  position: Position
  anchor: Anchor
  headline: string
  /** The second line; null for the compact form, which is the one line of letter and exposure. */
  detail: string | null
  selected: boolean
}

/** The label sits this far off its point, and labels keep this much air between them. */
export const CALLOUT_GAP_PX = 10
const AIR_PX = 9
/** A line this close to a label's face counts as under it. */
const COVER_PX = 3
const SAMPLE_PX = 8

export interface ScreenView {
  project: (position: Position) => { x: number; y: number }
  /** Size of the label in px. */
  size: (text: Pick<Callout, 'headline' | 'detail'>) => { width: number; height: number }
  /** The endpoint pins: a label that sits on one hides the place the route starts or ends. */
  pins: Position[]
  /** The selected route's High and worse checkpoint markers, which are evidence a label must not hide. */
  markers: Position[]
  /** The part of the map the UI leaves visible; a label that would leave it is dropped. */
  area: Box
  /** Map controls and drawn place names inside the area, which a label must not sit over either. */
  blocked: Box[]
}

export function boxAt(
  view: ScreenView,
  position: Position,
  anchor: Anchor,
  text: Pick<Callout, 'headline' | 'detail'>,
): Box {
  const { x, y } = view.project(position)
  const { width, height } = view.size(text)
  switch (anchor) {
    case 'bottom':
      return {
        left: x - width / 2,
        right: x + width / 2,
        bottom: y - CALLOUT_GAP_PX,
        top: y - CALLOUT_GAP_PX - height,
      }
    case 'top':
      return {
        left: x - width / 2,
        right: x + width / 2,
        top: y + CALLOUT_GAP_PX,
        bottom: y + CALLOUT_GAP_PX + height,
      }
    case 'left':
      return {
        left: x + CALLOUT_GAP_PX,
        right: x + CALLOUT_GAP_PX + width,
        top: y - height / 2,
        bottom: y + height / 2,
      }
    case 'right':
      return {
        left: x - CALLOUT_GAP_PX - width,
        right: x - CALLOUT_GAP_PX,
        top: y - height / 2,
        bottom: y + height / 2,
      }
  }
}

/** The label's face: the box with the margin within which a line counts as under it. */
export const faceOf = (box: Box): Box => ({
  left: box.left - COVER_PX,
  right: box.right + COVER_PX,
  top: box.top - COVER_PX,
  bottom: box.bottom + COVER_PX,
})

/** Points about every SAMPLE_PX along a route as drawn on screen, so a line crossing a label is found. */
export function screenSamples(view: ScreenView, coords: readonly Position[]): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  let previous: { x: number; y: number } | null = null
  for (const coord of coords) {
    const point = view.project(coord)
    if (previous) {
      const steps = Math.floor(Math.hypot(point.x - previous.x, point.y - previous.y) / SAMPLE_PX)
      for (let step = 1; step <= steps; step++) {
        out.push({
          x: previous.x + ((point.x - previous.x) * step) / (steps + 1),
          y: previous.y + ((point.y - previous.y) * step) / (steps + 1),
        })
      }
    }
    out.push(point)
    previous = point
  }
  return out
}

export const hasPoint = (box: Box, point: { x: number; y: number }): boolean =>
  point.x >= box.left && point.x <= box.right && point.y >= box.top && point.y <= box.bottom

export const leaves = (box: Box, view: ScreenView): boolean =>
  !isInside(box, view.area) || view.blocked.some((other) => intersects(box, other))

export const overlaps = (a: Box, b: Box): boolean =>
  a.left < b.right + AIR_PX &&
  b.left < a.right + AIR_PX &&
  a.top < b.bottom + AIR_PX &&
  b.top < a.bottom + AIR_PX

/** The label on screen under `view`. */
export const calloutBox = (view: ScreenView, callout: Callout): Box =>
  boxAt(view, callout.position, callout.anchor, callout)

/** Whether labels already placed still sit whole in the visible map, clear of what is blocked and of each other. */
export function calloutsStillFit(callouts: readonly Callout[], view: ScreenView): boolean {
  const boxes = callouts.map((callout) => calloutBox(view, callout))
  return boxes.every(
    (box, i) => !leaves(box, view) && boxes.slice(i + 1).every((other) => !overlaps(box, other)),
  )
}
