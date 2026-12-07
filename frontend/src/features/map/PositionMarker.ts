import { type Map as MapLibreMap, Marker } from 'maplibre-gl'

import type { Position } from '../../api/types'
import type { Theme } from '../../lib/theme'
import type { Box } from './boxes'
import { chooseSide, type Side } from './labelSide'
import { MAP_COLORS } from './mapTheme'
import { textWidth } from './textWidth'

export const ESTIMATED_LABEL = 'Estimated position'
const SVG_NS = 'http://www.w3.org/2000/svg'
const TEXT_PX = 12
// Halo room around the text, so a label next to an edge is judged with its halo.
const HALO_PX = 2

const SIDE_CLASS: Record<Side, string> = {
  right: 'left-[15px] top-0 -translate-y-1/2',
  left: 'right-[15px] top-0 -translate-y-1/2',
  below: 'top-[15px] left-0 -translate-x-1/2',
  above: 'bottom-[15px] left-0 -translate-x-1/2',
  belowStart: 'top-[15px] -left-2',
  aboveStart: 'bottom-[15px] -left-2',
  belowEnd: 'top-[15px] -right-2',
  aboveEnd: 'bottom-[15px] -right-2',
}

export interface Placement {
  /** The part of the map the UI leaves visible; the label stays whole inside it. */
  area: Box
  /** Boxes the label keeps off: place names, callouts, stop badges, checkpoint and cluster glyphs and controls. */
  avoid: Box[]
}

/**
 * The heading-aware chevron and its "Estimated position" label as an HTML marker over the canvas: moving it with
 * the timeline is a DOM transform, so MapLibre never lays its symbols out again. The label is always drawn, on the
 * side `chooseSide` picks; the marker is also named for assistive technology.
 */
export class PositionMarker {
  private readonly marker: Marker
  private readonly arrow: SVGSVGElement
  private readonly outline: SVGPathElement
  private readonly label: HTMLSpanElement
  private position: Position | null = null
  private bearing = Number.NaN
  private side: Side | null = null
  private attached = false

  constructor(
    private readonly map: MapLibreMap,
    theme: Theme,
  ) {
    const element = document.createElement('div')
    // Over the route callouts, which are markers added later and so come later in the stacking order.
    element.className = 'pointer-events-none z-10 size-0'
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
    this.label.style.visibility = 'hidden'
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

  /**
   * Picks the label's side again for a camera or layout that has settled under the marker. The label stays
   * hidden until the first time, so it is never painted for a camera that is still moving under the panel.
   */
  refresh(placement: () => Placement): void {
    if (this.position) {
      this.place(placement())
      this.label.style.visibility = ''
    }
  }

  clear(): void {
    this.marker.remove()
    this.attached = false
    this.position = null
    this.side = null
    this.label.style.visibility = 'hidden'
  }

  dispose(): void {
    this.clear()
  }

  // Measured each time: the web font may arrive after the marker is built, and the fallback font is wider.
  private get labelWidth(): number {
    return Math.ceil(textWidth(ESTIMATED_LABEL, 400, TEXT_PX)) + 2 * HALO_PX
  }

  private place({ area, avoid }: Placement): void {
    if (!this.position) {
      return
    }
    const side = chooseSide(this.map.project(this.position), this.labelWidth, area, avoid)
    if (side !== this.side) {
      this.side = side
      this.label.className = `absolute whitespace-nowrap text-caption ${SIDE_CLASS[side]}`
    }
  }
}
