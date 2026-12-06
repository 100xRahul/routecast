export const SNAP = { peek: 1, half: 2, full: 3 } as const
export type SnapName = keyof typeof SNAP

export interface SnapRequest {
  name: SnapName
  nonce: number
}

const PEEK_PX = 112
// Holds the trip summary, the headline, the exposure line and the trip time and arrival, and no more.
const HALF_SHARE = 0.4
const HALF_MIN_PX = 304
// The sheet rests 14 px higher than its container height implies; this leaves the 48 px condensed dock on screen.
export const FULL_GAP_PX = 62

export interface Viewport {
  width: number
  height: number
  safeBottom: number
}

/** Visible sheet height in px at each snap, so camera padding matches what the sheet covers. */
export function snapHeights({ height, safeBottom }: Viewport): Record<SnapName, number> {
  return {
    peek: PEEK_PX + safeBottom,
    half: Math.max(HALF_MIN_PX, Math.round(height * HALF_SHARE)),
    full: height - FULL_GAP_PX,
  }
}

/** react-modal-sheet reads values in (0, 1] as shares of the sheet and larger ones as px. */
export function snapPoints(viewport: Viewport): number[] {
  const heights = snapHeights(viewport)
  return [0, heights.peek, heights.half / heights.full, 1]
}
