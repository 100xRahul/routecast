export const SNAP_NAMES = ['peek', 'half', 'full'] as const
export type SnapName = (typeof SNAP_NAMES)[number]

export interface Viewport {
  width: number
  height: number
  safeBottom: number
}

export const HANDLE_PX = 44
const PEEK_PX = 112
// The full sheet leaves its condensed dock row on screen above it.
const FULL_GAP_PX = 62
const HALF_MIN_SHARE = 0.4
const HALF_MAX_SHARE = 0.7
const HALF_DEFAULT_SHARE = 0.5
// A phone's dock at 360 to 390 px, for places that have to anticipate it.
const DOCK_TYPICAL_PX = 140
// Map left visible above the dock at the half snap, enough to still see the route and pan it.
const MAP_STRIP_PX = 96

export const NEXT_SNAP: Record<SnapName, SnapName> = { peek: 'half', half: 'full', full: 'peek' }

/**
 * Visible sheet height in px at each snap. Half is measured: the handle, everything down to the end of the
 * answer, and the action bar, kept between 40 % and 70 % of the screen so a calm result leaves map and a
 * No Travel result gets the room its answer needs. The dock and a strip of map always stay above it; an answer
 * that does not fit scrolls inside the sheet.
 */
export function snapHeights(
  { height, safeBottom }: Viewport,
  answerBottomPx: number | null,
  barPx: number,
  dockPx: number,
): Record<SnapName, number> {
  const needed = answerBottomPx === null ? height * HALF_DEFAULT_SHARE : HANDLE_PX + answerBottomPx + barPx
  return {
    peek: PEEK_PX + safeBottom,
    half: Math.round(
      Math.min(
        height * HALF_MAX_SHARE,
        height - dockPx - MAP_STRIP_PX,
        Math.max(height * HALF_MIN_SHARE, needed),
      ),
    ),
    full: height - FULL_GAP_PX,
  }
}

/** The snap whose height is nearest, leaning on the drag's direction so a flick moves one step. */
export function nearestSnap(
  heights: Record<SnapName, number>,
  height: number,
  velocityPxPerS: number,
): SnapName {
  const projected = height + velocityPxPerS * 0.12
  return SNAP_NAMES.reduce((best, name) =>
    Math.abs(heights[name] - projected) < Math.abs(heights[best] - projected) ? name : best,
  )
}

/** How much of a phone's height the sheet and dock will cover once an answer is in, guessed before it is. */
export function expectedCover(viewportHeight: number): number {
  return Math.round(viewportHeight * HALF_DEFAULT_SHARE) + DOCK_TYPICAL_PX
}
