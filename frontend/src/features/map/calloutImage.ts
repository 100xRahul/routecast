import type { Map as MapLibreMap } from 'maplibre-gl'

import type { Theme } from '../../lib/theme'
import type { Callout } from './callouts'
import { MAP_COLORS } from './mapTheme'

const RATIO = 2
const FONT = '"IBM Plex Sans Variable", system-ui, sans-serif'
const MARGIN = 8
const PAD_X = 8
const PAD_Y = 6
const BADGE = 18
const GAP = 8
const HEAD_PX = 13
const DETAIL_PX = 12
const LINE_GAP = 2

/** An image per label: the route badge, two lines of text and the soft shadow are drawn together. */
export const calloutImageName = (callout: Callout, theme: Theme): string =>
  `callout|${theme}|${callout.selected ? 'on' : 'off'}|${callout.routeId}|${callout.headline}|${callout.detail}`

let measureContext: CanvasRenderingContext2D | null = null

function measurer(): CanvasRenderingContext2D {
  measureContext ??= document.createElement('canvas').getContext('2d')
  if (!measureContext) {
    throw new Error('2D canvas is not available')
  }
  return measureContext
}

export function textWidth(text: string, weight: number, px: number): number {
  const measure = measurer()
  measure.font = `${weight.toString()} ${px.toString()}px ${FONT}`
  return measure.measureText(text).width
}

/** Size of the whole image in CSS px, shadow margin included. */
export function calloutSize({ headline, detail }: Pick<Callout, 'headline' | 'detail'>) {
  const textWidthPx = Math.ceil(
    Math.max(textWidth(headline, 600, HEAD_PX), textWidth(detail, 400, DETAIL_PX)),
  )
  const boxW = PAD_X * 2 + BADGE + GAP + textWidthPx
  const boxH = PAD_Y * 2 + HEAD_PX + LINE_GAP + DETAIL_PX + 2
  return { boxW, boxH, width: boxW + MARGIN * 2, height: boxH + MARGIN * 2, margin: MARGIN }
}

export function ensureCalloutImage(map: MapLibreMap, callout: Callout, theme: Theme): void {
  const name = calloutImageName(callout, theme)
  if (map.hasImage(name)) {
    return
  }
  const colors = MAP_COLORS[theme]
  const { boxW, boxH, width, height } = calloutSize(callout)

  const canvas = document.createElement('canvas')
  canvas.width = width * RATIO
  canvas.height = height * RATIO
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('2D canvas is not available')
  }
  ctx.scale(RATIO, RATIO)

  ctx.save()
  ctx.shadowColor = theme === 'light' ? 'rgba(15, 23, 42, 0.2)' : 'rgba(0, 0, 0, 0.55)'
  ctx.shadowBlur = 6
  ctx.shadowOffsetY = 2
  ctx.beginPath()
  ctx.roundRect(MARGIN, MARGIN, boxW, boxH, 8)
  ctx.fillStyle = colors.calloutFill
  ctx.fill()
  ctx.restore()
  ctx.lineWidth = 1
  ctx.strokeStyle = callout.selected ? colors.marker : colors.calloutBorder
  ctx.beginPath()
  ctx.roundRect(MARGIN + 0.5, MARGIN + 0.5, boxW - 1, boxH - 1, 8)
  ctx.stroke()

  const centreY = MARGIN + boxH / 2
  ctx.beginPath()
  ctx.arc(MARGIN + PAD_X + BADGE / 2, centreY, BADGE / 2, 0, Math.PI * 2)
  ctx.fillStyle = colors.marker
  ctx.fill()
  ctx.fillStyle = colors.markerStroke
  ctx.font = `600 11px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(callout.routeId, MARGIN + PAD_X + BADGE / 2, centreY + 0.5)

  const textX = MARGIN + PAD_X + BADGE + GAP
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillStyle = colors.label
  ctx.font = `600 ${HEAD_PX.toString()}px ${FONT}`
  ctx.fillText(callout.headline, textX, MARGIN + PAD_Y)
  ctx.fillStyle = theme === 'light' ? '#475467' : '#A9B3C1'
  ctx.font = `400 ${DETAIL_PX.toString()}px ${FONT}`
  ctx.fillText(callout.detail, textX, MARGIN + PAD_Y + HEAD_PX + LINE_GAP)

  map.addImage(name, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: RATIO })
}
