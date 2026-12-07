import type { LngLat, Map as MapLibreMap } from 'maplibre-gl'

import type { CellReadout } from './CellReadout'

const SVG_NS = 'http://www.w3.org/2000/svg'
const CROSSHAIR_PX = 32
const HINT_ID = 'rc-cell-hint'
const HINT =
  'Arrow keys move the map. Enter reads the forecast at the crosshair at the centre of the map, and Escape closes the reading.'

/** Keys that mean the map is being used from the keyboard, so the crosshair shows even where the focus ring does not. */
const KEYS: ReadonlySet<string> = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' '])

function crosshair(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 32 32')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'pointer-events-none absolute z-10 overflow-visible')
  svg.style.width = svg.style.height = `${CROSSHAIR_PX.toString()}px`
  svg.style.display = 'none'
  // The same shape twice, the wider one in the surface colour, so the crosshair reads on any weather colour.
  for (const [width, colour] of [
    [5, 'stroke-surface'],
    [2, 'stroke-ink'],
  ] as const) {
    const shape = document.createElementNS(SVG_NS, 'path')
    shape.setAttribute(
      'd',
      'M16 2V12M16 20V30M2 16H12M20 16H30M16 13.5A2.5 2.5 0 1 0 16 18.5A2.5 2.5 0 1 0 16 13.5Z',
    )
    shape.setAttribute('fill', 'none')
    shape.setAttribute('stroke-width', width.toString())
    shape.setAttribute('stroke-linecap', 'round')
    shape.setAttribute('class', colour)
    svg.append(shape)
  }
  return svg
}

/**
 * Keyboard inspection of the heatmap cells. While the map has keyboard focus a crosshair marks the centre of the
 * visible map. Enter or Space opens the exact readout for the cell under it, the arrow keys pan the map (MapLibre's
 * own keyboard handling) and the readout follows the centre, and Escape closes it. The readout is announced in a
 * polite live region when it opens and when the map stops moving; this region is the only one.
 */
export class CellCursor {
  private readonly canvas: HTMLCanvasElement
  private readonly mark = crosshair()
  private readonly status = document.createElement('p')
  private readonly hint = document.createElement('p')
  private following = false
  private announced = ''

  constructor(
    private readonly map: MapLibreMap,
    private readonly readout: CellReadout,
    private readonly centre: () => { x: number; y: number },
    private readonly inspectable: () => boolean,
  ) {
    this.canvas = map.getCanvas()
    this.status.className = 'sr-only'
    this.status.setAttribute('role', 'status')
    this.status.setAttribute('aria-live', 'polite')
    this.hint.className = 'sr-only'
    this.hint.id = HINT_ID
    this.hint.textContent = HINT
    map.getContainer().append(this.mark, this.status, this.hint)
    this.canvas.addEventListener('focus', this.onFocus)
    this.canvas.addEventListener('blur', this.onBlur)
    this.canvas.addEventListener('keydown', this.onKey)
    this.canvas.addEventListener('pointerdown', this.onPointer)
    map.on('move', this.onMove)
    map.on('moveend', this.onMoveEnd)
    map.on('resize', this.onResize)
    this.layout()
  }

  /** The visible map's centre moved, or what can be inspected changed. */
  layout(): void {
    const { x, y } = this.centre()
    this.mark.style.left = `${(x - CROSSHAIR_PX / 2).toString()}px`
    this.mark.style.top = `${(y - CROSSHAIR_PX / 2).toString()}px`
    this.syncHint()
    if (!this.inspectable()) {
      this.hide()
    }
  }

  dispose(): void {
    this.canvas.removeEventListener('focus', this.onFocus)
    this.canvas.removeEventListener('blur', this.onBlur)
    this.canvas.removeEventListener('keydown', this.onKey)
    this.canvas.removeEventListener('pointerdown', this.onPointer)
    this.map.off('move', this.onMove)
    this.map.off('moveend', this.onMoveEnd)
    this.map.off('resize', this.onResize)
    this.mark.remove()
    this.status.remove()
    this.hint.remove()
  }

  /** The hint is read with the map only while there is a heatmap to read. */
  private syncHint(): void {
    if (this.inspectable()) {
      this.canvas.setAttribute('aria-describedby', HINT_ID)
    } else {
      this.canvas.removeAttribute('aria-describedby')
    }
  }

  private lngLat(): LngLat {
    const { x, y } = this.centre()
    return this.map.unproject([x, y])
  }

  private show(): void {
    if (this.inspectable()) {
      this.layout()
      this.mark.style.display = ''
    }
  }

  private hide(): void {
    this.mark.style.display = 'none'
    this.following = false
  }

  private announce(): void {
    const text = this.readout.spoken ?? ''
    if (text !== this.announced) {
      this.announced = text
      this.status.textContent = text
    }
  }

  private readonly onFocus = (): void => {
    if (this.canvas.matches(':focus-visible')) {
      this.show()
    }
  }

  private readonly onBlur = (): void => {
    this.hide()
  }

  /** The pointer is in use, so the crosshair that belongs to the keyboard goes. */
  private readonly onPointer = (): void => {
    this.hide()
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return
    }
    if (KEYS.has(event.key)) {
      this.show()
    }
    if ((event.key === 'Enter' || event.key === ' ') && this.inspectable()) {
      event.preventDefault()
      this.following = true
      this.readout.open(this.lngLat(), true)
      this.announce()
    } else if (event.key === 'Escape' && this.readout.isOpen) {
      this.following = false
      this.readout.close()
      this.announced = ''
      this.status.textContent = ''
    }
  }

  private readonly onResize = (): void => {
    this.layout()
  }

  private readonly onMove = (): void => {
    if (this.following) {
      this.readout.moveTo(this.lngLat())
    }
  }

  private readonly onMoveEnd = (): void => {
    if (this.following) {
      this.announce()
    }
  }
}
