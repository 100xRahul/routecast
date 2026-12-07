import { type Map as MapLibreMap, Marker } from 'maplibre-gl'

import type { Theme } from '../../lib/theme'
import { type Anchor, type Callout, CALLOUT_GAP_PX } from './calloutBoxes'
import { MAP_COLORS } from './mapTheme'
import { textWidth } from './textWidth'

const PAD_X = 8
const PAD_Y = 6
const BADGE_PX = 18
const GAP_PX = 8
const HEAD_PX = 13
const DETAIL_PX = 12
const LINE_GAP_PX = 2
const RADIUS_PX = 8

const OFFSET: Record<Anchor, [number, number]> = {
  bottom: [0, -CALLOUT_GAP_PX],
  top: [0, CALLOUT_GAP_PX],
  left: [CALLOUT_GAP_PX, 0],
  right: [-CALLOUT_GAP_PX, 0],
}

/** Size of the label in px, which the placement search needs before anything is drawn. */
export function calloutSize({ headline, detail }: Pick<Callout, 'headline' | 'detail'>) {
  const text = Math.ceil(
    Math.max(textWidth(headline, 600, HEAD_PX), detail === null ? 0 : textWidth(detail, 400, DETAIL_PX)),
  )
  return {
    width: PAD_X * 2 + BADGE_PX + GAP_PX + text,
    height: PAD_Y * 2 + (detail === null ? BADGE_PX : HEAD_PX + LINE_GAP_PX + DETAIL_PX + 2),
  }
}

interface Handlers {
  onSelectRoute: (routeId: string) => void
  onHoverRoute: (routeId: string | null) => void
}

function build(callout: Callout, theme: Theme, handlers: Handlers): HTMLElement {
  const colors = MAP_COLORS[theme]
  const { width, height } = calloutSize(callout)
  const element = document.createElement('div')
  element.setAttribute('aria-hidden', 'true')
  element.className = 'flex cursor-pointer items-center rounded-lg border select-none'
  Object.assign(element.style, {
    boxSizing: 'border-box',
    width: `${width.toString()}px`,
    height: `${height.toString()}px`,
    padding: `0 ${(PAD_X - 1).toString()}px`,
    gap: `${GAP_PX.toString()}px`,
    borderRadius: `${RADIUS_PX.toString()}px`,
    background: colors.calloutFill,
    borderColor: callout.selected ? colors.marker : colors.calloutBorder,
    boxShadow: theme === 'light' ? '0 2px 6px rgb(15 23 42 / 0.2)' : '0 2px 6px rgb(0 0 0 / 0.55)',
    color: colors.label,
    whiteSpace: 'nowrap',
  })

  const badge = document.createElement('div')
  badge.className = 'grid shrink-0 place-items-center rounded-full leading-none font-semibold'
  Object.assign(badge.style, {
    width: `${BADGE_PX.toString()}px`,
    height: `${BADGE_PX.toString()}px`,
    fontSize: '11px',
    background: colors.marker,
    color: colors.markerStroke,
  })
  badge.textContent = callout.routeId

  const headline = document.createElement('div')
  headline.className = 'font-semibold'
  Object.assign(headline.style, {
    fontSize: `${HEAD_PX.toString()}px`,
    lineHeight: `${HEAD_PX.toString()}px`,
  })
  headline.textContent = callout.headline
  const text = document.createElement('div')
  text.append(headline)
  if (callout.detail !== null) {
    const detail = document.createElement('div')
    Object.assign(detail.style, {
      marginTop: `${LINE_GAP_PX.toString()}px`,
      fontSize: `${DETAIL_PX.toString()}px`,
      lineHeight: `${DETAIL_PX.toString()}px`,
      color: colors.calloutDetail,
    })
    detail.textContent = callout.detail
    text.append(detail)
  }
  element.append(badge, text)

  // The map would also read the click and the pointer moving over it as ones on the route line beneath.
  element.addEventListener('click', (event) => {
    event.stopPropagation()
    handlers.onSelectRoute(callout.routeId)
  })
  element.addEventListener('mousemove', (event) => {
    event.stopPropagation()
  })
  element.addEventListener('mouseenter', () => {
    handlers.onHoverRoute(callout.routeId)
  })
  element.addEventListener('mouseleave', () => {
    handlers.onHoverRoute(null)
  })
  return element
}

/**
 * The route callouts as HTML markers over the canvas. Placed by the map on every frame of a move, they stay on
 * their route through a camera move, and a new choice replaces them in the same task as the `moveend` that
 * prompted it: a symbol layer would show the previous choice at the new camera until a worker had laid the new
 * one out.
 */
export class CalloutMarkers {
  private markers: Marker[] = []
  private shown: readonly Callout[] = []

  constructor(
    private readonly map: MapLibreMap,
    private theme: Theme,
    private readonly handlers: Handlers,
  ) {}

  setTheme(theme: Theme): void {
    this.theme = theme
    this.set(this.shown)
  }

  /** Shows exactly these callouts. */
  set(callouts: readonly Callout[]): void {
    for (const marker of this.markers) {
      marker.remove()
    }
    this.shown = callouts
    this.markers = callouts.map((callout) =>
      new Marker({
        element: build(callout, this.theme, this.handlers),
        anchor: callout.anchor,
        offset: OFFSET[callout.anchor],
      })
        .setLngLat(callout.position)
        .addTo(this.map),
    )
  }

  dispose(): void {
    this.set([])
  }
}
