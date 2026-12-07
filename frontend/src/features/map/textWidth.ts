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
