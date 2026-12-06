import type { Map as MapLibreMap } from 'maplibre-gl'

import { LEVEL_SHAPE, RISK_LEVELS, riskColor } from '../../lib/risk'
import type { Theme } from '../../lib/theme'
import { MAP_COLORS } from './mapTheme'

const SIZE = 32
const RATIO = 2
const SCALE = SIZE / 16

// The same outlines the panel uses (components/ui/Shape.tsx) on a 16 unit grid.
const OUTLINE = {
  circle: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z',
  triangle: 'M8 1.8 14.8 13.8h-13.6Z',
  diamond: 'M8 1.2 14.8 8 8 14.8 1.2 8Z',
  octagon: 'M5.2 1.5h5.6l3.7 3.7v5.6l-3.7 3.7H5.2l-3.7-3.7V5.2Z',
}

export const ICON = {
  risk: (level: string) => `risk-${level}`,
  stop: 'stop',
  origin: 'origin',
  destination: 'destination',
  chevron: 'chevron',
  callout: 'callout',
  calloutSelected: 'callout-selected',
} as const

function canvasOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = width * RATIO
  canvas.height = height * RATIO
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('2D canvas is not available')
  }
  ctx.scale(RATIO, RATIO)
  return [canvas, ctx]
}

function put(
  map: MapLibreMap,
  name: string,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  extra: object = {},
) {
  if (map.hasImage(name)) {
    map.removeImage(name)
  }
  map.addImage(name, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: RATIO, ...extra })
}

function draw(
  map: MapLibreMap,
  name: string,
  paint: (ctx: CanvasRenderingContext2D) => void,
  size: [number, number] = [SIZE, SIZE],
  extra: object = {},
) {
  const [canvas, ctx] = canvasOf(...size)
  paint(ctx)
  put(map, name, canvas, ctx, extra)
}

function shape(ctx: CanvasRenderingContext2D, path: string, fill: string, stroke: string) {
  ctx.save()
  ctx.scale(SCALE, SCALE)
  const outline = new Path2D(path)
  ctx.lineJoin = 'round'
  ctx.lineWidth = 1.7
  ctx.strokeStyle = stroke
  ctx.stroke(outline)
  ctx.fillStyle = fill
  ctx.fill(outline)
  ctx.restore()
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function addCalloutBackgrounds(map: MapLibreMap, theme: Theme) {
  const colors = MAP_COLORS[theme]
  // MapLibre reads these in image pixels, not CSS pixels, so scale with the canvas.
  const edge = 8 * RATIO
  const far = 16 * RATIO
  const stretch = { stretchX: [[edge, far]], stretchY: [[edge, far]], content: [edge, edge, far, far] }
  for (const [name, border, width] of [
    [ICON.callout, colors.calloutBorder, 1],
    [ICON.calloutSelected, colors.marker, 2],
  ] as const) {
    draw(
      map,
      name,
      (ctx) => {
        roundedRect(ctx, width / 2, width / 2, 24 - width, 24 - width, 6)
        ctx.fillStyle = colors.calloutFill
        ctx.fill()
        ctx.lineWidth = width
        ctx.strokeStyle = border
        ctx.stroke()
      },
      [24, 24],
      stretch,
    )
  }
}

export function addMapIcons(map: MapLibreMap, theme: Theme): void {
  const colors = MAP_COLORS[theme]
  for (const level of RISK_LEVELS) {
    draw(map, ICON.risk(level), (ctx) => {
      shape(ctx, OUTLINE[LEVEL_SHAPE[level]], riskColor(level, theme), '#FFFFFF')
    })
  }
  draw(map, ICON.stop, (ctx) => {
    roundedRect(ctx, 5, 5, 22, 22, 6)
    ctx.fillStyle = colors.marker
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = colors.markerStroke
    ctx.stroke()
    ctx.fillStyle = colors.markerStroke
    ctx.fillRect(11, 10.5, 3.5, 11)
    ctx.fillRect(17.5, 10.5, 3.5, 11)
  })
  draw(map, ICON.origin, (ctx) => {
    ctx.beginPath()
    ctx.arc(16, 16, 8, 0, Math.PI * 2)
    ctx.fillStyle = colors.marker
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = colors.markerStroke
    ctx.stroke()
  })
  draw(map, ICON.destination, (ctx) => {
    ctx.beginPath()
    ctx.moveTo(16, 30)
    ctx.bezierCurveTo(6, 19, 7, 12, 8.5, 9.5)
    ctx.arc(16, 11, 8.5, Math.PI * 0.9, Math.PI * 0.1)
    ctx.bezierCurveTo(25, 12, 26, 19, 16, 30)
    ctx.closePath()
    ctx.fillStyle = colors.marker
    ctx.fill()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = colors.markerStroke
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(16, 11, 3.4, 0, Math.PI * 2)
    ctx.fillStyle = colors.markerStroke
    ctx.fill()
  })
  draw(map, ICON.chevron, (ctx) => {
    ctx.beginPath()
    ctx.moveTo(16, 3.5)
    ctx.lineTo(26, 26)
    ctx.lineTo(16, 20.5)
    ctx.lineTo(6, 26)
    ctx.closePath()
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3
    ctx.strokeStyle = colors.markerStroke
    ctx.stroke()
    ctx.fillStyle = colors.marker
    ctx.fill()
  })
  addCalloutBackgrounds(map, theme)
}
