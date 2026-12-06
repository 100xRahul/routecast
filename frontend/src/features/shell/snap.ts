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
const HALF_MAX_SHARE = 0.77
const HALF_DEFAULT_SHARE = 0.5
// A little map stays between the top of the screen and the dock even when the answer needs more room.
const MAP_ROOM_PX = 12

export const NEXT_SNAP: Record<SnapName, SnapName> = { peek: 'half', half: 'full', full: 'peek' }

/**
 * Visible sheet height in px at each snap. Half is measured: the handle, everything down to the end of the
 * answer, and the action bar, kept between 40 % and 77 % of the screen so a calm result leaves map and a
 * No Travel result gets the room its answer needs.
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
        height - dockPx - MAP_ROOM_PX,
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
