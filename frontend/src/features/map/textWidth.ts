const FONT = '"IBM Plex Sans Variable", system-ui, sans-serif'

let context: CanvasRenderingContext2D | null = null

/** Width in CSS px of a line of text in the app's font, which the map places labels by before they are drawn. */
export function textWidth(text: string, weight: number, px: number): number {
  context ??= document.createElement('canvas').getContext('2d')
  if (!context) {
    throw new Error('2D canvas is not available')
  }
  context.font = `${weight.toString()} ${px.toString()}px ${FONT}`
  return context.measureText(text).width
}

/**
 * The map draws its own text (place names, stop badges) in Noto Sans Bold from the glyph server, up to 4.5 % wider
 * than the app's font at the same weight, so a placement decided on the app font would be short of what is drawn.
 */
const DRAWN_FONT_FACTOR = 1.05

/** Width in CSS px of a line of text as the map draws it, in bold, before it is drawn. */
export function drawnTextWidth(text: string, px: number): number {
  return textWidth(text, 700, px) * DRAWN_FONT_FACTOR
}
