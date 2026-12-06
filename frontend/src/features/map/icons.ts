import type { Map as MapLibreMap } from 'maplibre-gl'

import type { Theme } from '../../lib/theme'
import { MAP_COLORS } from './mapTheme'
const SIZE = 28
const RATIO = 2

function draw(name: string, map: MapLibreMap, paint: (ctx: CanvasRenderingContext2D, c: number) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = SIZE * RATIO
  canvas.height = SIZE * RATIO
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('2D canvas is not available')
  }
  ctx.scale(RATIO, RATIO)
  paint(ctx, SIZE / 2)
  if (map.hasImage(name)) {
    map.removeImage(name)
  }
  map.addImage(name, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: RATIO })
}

function disc(ctx: CanvasRenderingContext2D, c: number, fill: string, stroke: string) {
  ctx.beginPath()
  ctx.arc(c, c, c - 2, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = 2.5
  ctx.strokeStyle = stroke
  ctx.stroke()
}

function letter(ctx: CanvasRenderingContext2D, c: number, text: string, color: string) {
  ctx.fillStyle = color
  ctx.font = '700 13px Inter, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, c, c + 1)
}

export function addMapIcons(map: MapLibreMap, theme: Theme): void {
  const NAVY = MAP_COLORS[theme].marker
  const WHITE = MAP_COLORS[theme].markerStroke
  draw('pin-origin', map, (ctx, c) => {
    disc(ctx, c, WHITE, NAVY)
    letter(ctx, c, 'O', NAVY)
  })
  draw('pin-destination', map, (ctx, c) => {
    disc(ctx, c, NAVY, WHITE)
    letter(ctx, c, 'D', WHITE)
  })
  draw('rest-break', map, (ctx, c) => {
    disc(ctx, c, WHITE, NAVY)
    ctx.fillStyle = NAVY
    ctx.fillRect(c - 5, c - 5.5, 3.5, 11)
    ctx.fillRect(c + 1.5, c - 5.5, 3.5, 11)
  })
  draw('rest-night', map, (ctx, c) => {
    disc(ctx, c, NAVY, WHITE)
    ctx.fillStyle = WHITE
    ctx.beginPath()
    ctx.arc(c, c, 6.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc(c + 3.5, c - 2.5, 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = NAVY
    ctx.beginPath()
    ctx.arc(c + 3.5, c - 2.5, 5.5, 0, Math.PI * 2)
    ctx.fill()
  })
  draw('truck', map, (ctx, c) => {
    disc(ctx, c, NAVY, WHITE)
    ctx.fillStyle = WHITE
    ctx.fillRect(c - 8, c - 5, 9, 8)
    ctx.fillRect(c + 2, c - 2, 6, 5)
    ctx.beginPath()
    ctx.arc(c - 4, c + 4, 2, 0, Math.PI * 2)
    ctx.arc(c + 5, c + 4, 2, 0, Math.PI * 2)
    ctx.fillStyle = WHITE
    ctx.fill()
  })
}
