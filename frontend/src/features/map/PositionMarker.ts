import { type Map as MapLibreMap, Marker } from 'maplibre-gl'

import type { Position } from '../../api/types'
import type { Theme } from '../../lib/theme'
import { textWidth } from './calloutImage'
import type { Box } from './camera'
import { MAP_COLORS } from './mapTheme'

export const ESTIMATED_LABEL = 'Estimated position'
const SVG_NS = 'http://www.w3.org/2000/svg'
const TEXT_PX = 12
const LINE_PX = 16
// Halo room around the text, so a label next to an edge is judged with its halo.
const HALO_PX = 2
// From the chevron's centre to the nearest edge of the label.
const GAP_PX = 15

// A label above or below the chevron may also hang off it to one side, which keeps it inside the map next to an edge.
const HANG_PX = 8

type Side =
  'right' | 'left' | 'below' | 'above' | 'belowStart' | 'aboveStart' | 'belowEnd' | 'aboveEnd' | 'none'
const SIDES: readonly Exclude<Side, 'none'>[] = [
  'right',
  'left',
  'below',
  'above',
  'belowStart',
  'aboveStart',
  'belowEnd',
  'aboveEnd',
]
const SIDE_CLASS: Record<Side, string> = {
  right: 'left-[15px] top-0 -translate-y-1/2',
  left: 'right-[15px] top-0 -translate-y-1/2',
  below: 'top-[15px] left-0 -translate-x-1/2',
  above: 'bottom-[15px] left-0 -translate-x-1/2',
  belowStart: 'top-[15px] -left-2',
  aboveStart: 'bottom-[15px] -left-2',
  belowEnd: 'top-[15px] -right-2',
  aboveEnd: 'bottom-[15px] -right-2',
  none: 'hidden',
}

export interface Placement {
  /** The part of the map the UI leaves visible; the label stays whole inside it. */
  area: Box
  /** Boxes the label must not cover, such as the endpoint names. */
  avoid: Box[]
}

const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))

const areaOf = (box: Box): number => (box.right - box.left) * (box.bottom - box.top)

/**
 * The heading-aware chevron and its "Estimated position" label as an HTML marker over the canvas: moving it with
 * the timeline is a DOM transform, so MapLibre never lays its symbols out again. The label sits on the side that
 * keeps all of it in the visible map and off the endpoint names; with no such side the label is dropped and the
 * chevron stays, named for assistive technology by the marker itself.
 */
export class PositionMarker {
  private readonly marker: Marker
  private readonly arrow: SVGSVGElement
  private readonly outline: SVGPathElement
  private readonly label: HTMLSpanElement
  private readonly labelWidth = Math.ceil(textWidth(ESTIMATED_LABEL, 400, TEXT_PX)) + 2 * HALO_PX
  private position: Position | null = null
  private bearing = Number.NaN
  private side: Side | null = null
  private attached = false

  constructor(
    private readonly map: MapLibreMap,
    theme: Theme,
  ) {
    const element = document.createElement('div')
    element.className = 'pointer-events-none size-0'
    element.setAttribute('role', 'img')
    element.setAttribute('aria-label', ESTIMATED_LABEL)

    this.arrow = document.createElementNS(SVG_NS, 'svg')
    this.arrow.setAttribute('viewBox', '0 0 32 32')
    this.arrow.setAttribute('class', 'absolute -top-[13px] -left-[13px] size-[26px] overflow-visible')
    this.arrow.setAttribute('aria-hidden', 'true')
    this.outline = document.createElementNS(SVG_NS, 'path')
    this.outline.setAttribute('d', 'M16 3.5 26 26 16 20.5 6 26Z')
    this.outline.setAttribute('stroke-width', '3')
    this.outline.setAttribute('stroke-linejoin', 'round')
    this.outline.setAttribute('paint-order', 'stroke')
    this.arrow.append(this.outline)

    this.label = document.createElement('span')
    this.label.textContent = ESTIMATED_LABEL
    this.label.setAttribute('aria-hidden', 'true')
    element.append(this.arrow, this.label)

    this.marker = new Marker({ element, anchor: 'center' })
    this.setTheme(theme)
  }

  setTheme(theme: Theme): void {
    const colors = MAP_COLORS[theme]
    this.outline.setAttribute('fill', colors.marker)
    this.outline.setAttribute('stroke', colors.markerStroke)
    const halo = colors.labelHalo
    this.label.style.color = colors.label
    this.label.style.textShadow = `0 0 ${HALO_PX.toString()}px ${halo}, 0 0 ${HALO_PX.toString()}px ${halo}, 0 0 ${(HALO_PX + 1).toString()}px ${halo}`
  }

  /** Moves the marker. The DOM changes only when the position, the heading or the side of the label does. */
  set(position: Position, bearing: number, placement: () => Placement): void {
    const moved = this.position?.[0] !== position[0] || this.position[1] !== position[1]
    if (moved) {
      this.position = position
      this.marker.setLngLat(position)
      if (!this.attached) {
        this.marker.addTo(this.map)
        this.attached = true
      }
    }
    if (bearing !== this.bearing) {
      this.bearing = bearing
      this.arrow.style.transform = `rotate(${bearing.toString()}deg)`
    }
    if (moved || this.side === null) {
      this.place(placement())
    }
  }

  /** Picks the label's side again for a camera or layout that moved under the marker. */
  refresh(placement: () => Placement): void {
    if (this.position) {
      this.place(placement())
    }
  }

  clear(): void {
    this.marker.remove()
    this.attached = false
    this.position = null
    this.side = null
  }

  dispose(): void {
    this.clear()
  }

  private place({ area, avoid }: Placement): void {
    if (!this.position) {
      return
    }
    const { x, y } = this.map.project(this.position)
    const w = this.labelWidth
    const boxes: Record<(typeof SIDES)[number], Box> = {
      right: { left: x + GAP_PX, right: x + GAP_PX + w, top: y - LINE_PX / 2, bottom: y + LINE_PX / 2 },
      left: { left: x - GAP_PX - w, right: x - GAP_PX, top: y - LINE_PX / 2, bottom: y + LINE_PX / 2 },
      below: { left: x - w / 2, right: x + w / 2, top: y + GAP_PX, bottom: y + GAP_PX + LINE_PX },
      above: { left: x - w / 2, right: x + w / 2, top: y - GAP_PX - LINE_PX, bottom: y - GAP_PX },
      belowStart: {
        left: x - HANG_PX,
        right: x - HANG_PX + w,
        top: y + GAP_PX,
        bottom: y + GAP_PX + LINE_PX,
      },
      aboveStart: {
        left: x - HANG_PX,
        right: x - HANG_PX + w,
        top: y - GAP_PX - LINE_PX,
        bottom: y - GAP_PX,
      },
      belowEnd: { left: x + HANG_PX - w, right: x + HANG_PX, top: y + GAP_PX, bottom: y + GAP_PX + LINE_PX },
      aboveEnd: { left: x + HANG_PX - w, right: x + HANG_PX, top: y - GAP_PX - LINE_PX, bottom: y - GAP_PX },
    }
    const fits = (s: (typeof SIDES)[number]) =>
      overlap(boxes[s], area) >= areaOf(boxes[s]) - 0.5 && !avoid.some((box) => overlap(boxes[s], box) > 0)
    const side: Side = SIDES.find(fits) ?? 'none'
    if (side !== this.side) {
      this.side = side
      this.label.className = `absolute whitespace-nowrap text-caption ${SIDE_CLASS[side]}`
    }
  }
}
