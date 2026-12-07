export const SNAP_NAMES = ['peek', 'half', 'full'] as const
export type SnapName = (typeof SNAP_NAMES)[number]

export interface Viewport {
  width: number
  height: number
  safeBottom: number
}

export const HANDLE_PX = 44
// The sheet's own top border, which only the peek has no scroller to absorb.
const SHEET_BORDER_PX = 1
const PEEK_PX = 112
// The full sheet leaves its condensed dock row on screen above it.
const FULL_GAP_PX = 62
const HALF_MIN_SHARE = 0.4
const HALF_MAX_SHARE = 0.7
const HALF_DEFAULT_SHARE = 0.5
// A phone's dock at 360 to 390 px, for places that have to anticipate it.
const DOCK_TYPICAL_PX = 133
// Map left visible above the dock at the half snap, enough to still see the route and pan it.
const MAP_STRIP_PX = 96
// What the strip may shrink to when the verdict's essentials would otherwise slide under the action bar.
const MIN_MAP_STRIP_PX = 48
// Air between the last essential line and the action bar.
const ESSENTIAL_GAP_PX = 8

/** Where the answer ends inside the sheet's content: through the first hazard, and through the trip time. */
export interface AnswerEnds {
  hazard: number
  essential: number
}

export const NEXT_SNAP: Record<SnapName, SnapName> = { peek: 'half', half: 'full', full: 'peek' }

/**
 * Visible sheet height in px at each snap. Peek is the handle and the action bar. Half is measured: the handle, everything down to the end of the
 * answer, and the action bar, kept between 40 % and 70 % of the screen so a calm result leaves map and a
 * No Travel result gets the room its answer needs. The dock and a strip of map stay above it; an answer that
 * does not fit scrolls inside the sheet, first hazard first. The exposure and the trip time are the exception:
 * they outrank the 96 px strip, which gives up room down to a minimum so they never sit under the action bar.
 */
export function snapHeights(
  { height, safeBottom }: Viewport,
  answer: AnswerEnds | null,
  barPx: number,
  dockPx: number,
  /** The dock's height while the full sheet has condensed it; text scaling can make it taller than the gap. */
  condensedDockPx: number,
): Record<SnapName, number> {
  const chrome = HANDLE_PX + barPx
  const wanted = answer === null ? height * HALF_DEFAULT_SHARE : chrome + answer.hazard
  const essential = answer === null ? 0 : chrome + answer.essential + ESSENTIAL_GAP_PX
  const roomy = Math.min(height * HALF_MAX_SHARE, height - dockPx - MAP_STRIP_PX)
  // Squeezing the strip is only worth it when it brings the essentials into view; on a screen too short for that
  // (320×568) the strip stays whole and the answer scrolls.
  const reach = essential <= height - dockPx - MIN_MAP_STRIP_PX ? Math.max(roomy, essential) : roomy
  const preferred = Math.min(Math.max(height * HALF_MIN_SHARE, wanted), reach)
  return {
    // The bar already pads for the safe area; without a bar the handle and a sliver of the sheet sit above it.
    peek: barPx > 0 ? chrome + SHEET_BORDER_PX : PEEK_PX + safeBottom,
    // Large text can make the dock and the bar most of a short screen: the bar stays whole before the strip of map
    // is kept, and the dock never leaves the top of the screen.
    half: Math.round(Math.min(Math.max(preferred, chrome), height - dockPx)),
    full: height - Math.max(FULL_GAP_PX, condensedDockPx),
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
