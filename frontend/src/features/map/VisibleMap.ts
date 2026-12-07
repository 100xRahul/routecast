import type { Map as MapLibreMap } from 'maplibre-gl'

import type { CoveredArea } from '../shell/layout'
import type { Box } from './boxes'

// Air kept between a label and the edge of the visible map, so a label never sits flush against the panel or the dock.
const LABEL_EDGE_PX = 8
const CONTROLS = '.maplibregl-ctrl-group, .maplibregl-ctrl-attrib'
// Visible map the zoom buttons need, and the room that also keeps the credit clear of them.
const ZOOM_ROOM_PX = 96
const CREDIT_ROOM_PX = 140

/** The part of the map the panel, the sheet and the dock leave visible, and what sits on it. */
export class VisibleMap {
  covered: CoveredArea = { left: 0, bottom: 0 }

  constructor(private readonly map: MapLibreMap) {}

  /** The visible map, kept a little off the edges of what covers it. */
  area(): Box {
    const { clientWidth: width, clientHeight: height } = this.map.getCanvas()
    return {
      left: this.covered.left + LABEL_EDGE_PX,
      top: LABEL_EDGE_PX,
      right: width - LABEL_EDGE_PX,
      bottom: height - this.covered.bottom - LABEL_EDGE_PX,
    }
  }

  /** How tall the map the panel, sheet and dock leave visible is, before the margins kept off its edges. */
  room(): number {
    return this.map.getCanvas().clientHeight - this.covered.bottom
  }

  /** The middle of the visible map. */
  centre(): { x: number; y: number } {
    const { left, right, top, bottom } = this.area()
    return { x: (left + right) / 2, y: (top + bottom) / 2 }
  }

  /** The zoom buttons and the credit, which sit over the map and hide whatever is under them. */
  controls(): Box[] {
    const origin = this.map.getContainer().getBoundingClientRect()
    return [...this.map.getContainer().querySelectorAll<HTMLElement>(CONTROLS)].map((control) => {
      const box = control.getBoundingClientRect()
      return {
        left: box.left - origin.left,
        top: box.top - origin.top,
        right: box.right - origin.left,
        bottom: box.bottom - origin.top,
      }
    })
  }

  /**
   * Keeps the controls inside the visible map: the credit sits above what covers the map, and a control with no
   * visible map to sit on is hidden and inert, so no keyboard stop lands on something nobody can see.
   */
  syncControls(): void {
    const container = this.map.getContainer()
    const room = this.room()
    container.style.setProperty('--map-covered-bottom', `${this.covered.bottom.toString()}px`)
    container.style.setProperty('--map-covered-left', `${this.covered.left.toString()}px`)
    for (const [corner, needed] of [
      ['.maplibregl-ctrl-top-right', ZOOM_ROOM_PX],
      ['.maplibregl-ctrl-bottom-right', CREDIT_ROOM_PX],
    ] as const) {
      const element = container.querySelector<HTMLElement>(corner)
      if (element) {
        element.inert = room < needed
        element.style.visibility = room < needed ? 'hidden' : ''
      }
    }
  }
}
