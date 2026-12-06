import { useMediaQuery } from '../../lib/useMediaQuery'

export interface CameraPadding {
  top: number
  right: number
  bottom: number
  left: number
}

export type LayoutMode = 'phone' | 'tablet' | 'desktop'

const DESKTOP_MIN_WIDTH = 1024
const TABLET_MIN_WIDTH = 768
// A phone turned sideways has no room for a sheet and a dock; Apple Maps gives it a side panel too.
const SHORT_LANDSCAPE = '(orientation: landscape) and (max-height: 499px)'

export function useLayoutMode(): LayoutMode {
  const desktop = useMediaQuery(`(min-width: ${DESKTOP_MIN_WIDTH.toString()}px)`)
  const tablet = useMediaQuery(`(min-width: ${TABLET_MIN_WIDTH.toString()}px)`)
  const shortLandscape = useMediaQuery(SHORT_LANDSCAPE)
  if (desktop) {
    return 'desktop'
  }
  return tablet || shortLandscape ? 'tablet' : 'phone'
}

/** The side panel's width, the one value both the panel and the camera padding read. */
export function panelWidth(layout: LayoutMode, viewportWidth: number): number {
  if (layout === 'desktop') {
    return Math.min(440, Math.max(400, viewportWidth * 0.3))
  }
  return Math.min(340, viewportWidth * 0.46)
}
