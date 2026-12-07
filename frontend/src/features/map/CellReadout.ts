import { type LngLat, type Map as MapLibreMap, Popup, type PopupOptions } from 'maplibre-gl'

import type { Box } from './boxes'
import type { HeatmapOverlay } from './HeatmapOverlay'

export interface CellView {
  /** The frame on screen as a local time with its zone, or null without a plan. */
  frameLabel: () => string | null
  /** What the panel, the sheet and the dock leave visible, so a popup opens inside it. */
  area: () => Box
  /** The centre of the visible map in map px, where the keyboard's crosshair is. */
  centre: () => { x: number; y: number }
}

const POPUP_OFFSET_PX = 8
// Beside the keyboard's crosshair the readout also clears the crosshair's own 16 px radius.
const BESIDE_OFFSET_PX = 22
const OUTSIDE = 'Outside the corridor'
// Worst case for the cell text, used only to choose which side of the point the popup opens on.
const POPUP_SIZE_PX = { width: 220, height: 64 }

/** The exact value of the heatmap cell under a point, in a popup that follows the frame and the layer. */
export class CellReadout {
  private popup: Popup | null = null
  private at: LngLat | null = null
  private text: string | null = null
  /** Whether the readout belongs to the keyboard's crosshair, which it follows and which may rest outside the corridor. */
  private keyboard = false

  constructor(
    private readonly map: MapLibreMap,
    private readonly overlay: () => HeatmapOverlay,
    private readonly view: CellView,
  ) {}

  /** The open readout as one sentence for a screen reader: the value, then the frame it is for. */
  get spoken(): string | null {
    return this.text === null ? null : `${this.text}, ${this.view.frameLabel() ?? ''}`
  }

  /** The cell's exact value under a point, or null where the heatmap is hidden or the point is outside the corridor. */
  textAt(at: LngLat): string | null {
    const cells = this.overlay()
    return cells.visible ? cells.textAt(at.lng, at.lat) : null
  }

  /**
   * Opens at the point, above or below it. For the keyboard's crosshair it opens beside it, and reads "Outside the
   * corridor" where there is no cell; otherwise there is nothing to open for.
   */
  open(at: LngLat, keyboard = false): void {
    const text = this.textAt(at) ?? (keyboard ? OUTSIDE : null)
    if (text === null) {
      return
    }
    this.close()
    this.at = at
    this.keyboard = keyboard
    this.text = text
    this.popup = new Popup({
      closeButton: false,
      offset: keyboard ? BESIDE_OFFSET_PX : POPUP_OFFSET_PX,
      anchor: keyboard ? this.besideAnchor(at) : this.anchorFor(at),
    })
      .setLngLat(at)
      .setDOMContent(this.content(text))
      .addTo(this.map)
  }

  /** Follows a point that moved: the readout is drawn at it and shows the value there. */
  moveTo(at: LngLat): void {
    if (!this.popup) {
      return
    }
    this.at = at
    this.popup.setLngLat(at)
    const text = this.textAt(at) ?? OUTSIDE
    if (text !== this.text) {
      this.show(text)
    }
  }

  /** Reads the point again for the frame and layer now on screen; closes if nothing is there. */
  refresh(): void {
    if (!this.popup || !this.at) {
      return
    }
    const text = this.textAt(this.at) ?? (this.keyboard ? OUTSIDE : null)
    if (text === null) {
      this.close()
      return
    }
    this.show(text)
  }

  get isOpen(): boolean {
    return this.popup !== null
  }

  close(): void {
    this.popup?.remove()
    this.popup = null
    this.at = null
    this.text = null
    this.keyboard = false
  }

  private show(text: string): void {
    this.text = text
    this.popup?.setDOMContent(this.content(text))
  }

  private content(text: string): HTMLElement {
    const content = document.createElement('div')
    const value = document.createElement('div')
    value.className = 'font-semibold text-ink'
    value.textContent = text
    const time = document.createElement('div')
    time.className = 'text-caption text-ink-2 tabular-nums'
    time.textContent = this.view.frameLabel() ?? ''
    content.replaceChildren(value, time)
    return content
  }

  /** Opens to the right of the point, or to its left where the right has less room: the visible map can be short. */
  private besideAnchor(at: LngLat): PopupOptions['anchor'] {
    const { x } = this.map.project(at)
    const area = this.view.area()
    return area.right - x >= x - area.left ? 'left' : 'right'
  }

  /** Opens toward the free side of the point: away from the panel on the left, and above or below by the room there is. */
  private anchorFor(at: LngLat): PopupOptions['anchor'] {
    const { x, y } = this.map.project(at)
    const area = this.view.area()
    const roomBelow = area.bottom - y
    const above = roomBelow < POPUP_OFFSET_PX + POPUP_SIZE_PX.height && y - area.top > roomBelow
    const half = POPUP_SIZE_PX.width / 2
    let side = ''
    if (x - half < area.left) {
      side = '-left'
    } else if (x + half > area.right) {
      side = '-right'
    }
    return `${above ? 'bottom' : 'top'}${side}` as PopupOptions['anchor']
  }
}
