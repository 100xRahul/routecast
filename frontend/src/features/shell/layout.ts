import { useMediaQuery } from '../../lib/useMediaQuery'

export interface CameraPadding {
  top: number
  right: number
  bottom: number
  left: number
}

export type LayoutMode = 'phone' | 'tablet' | 'desktop'

export function useLayoutMode(): LayoutMode {
  const tablet = useMediaQuery('(min-width: 768px)')
  const desktop = useMediaQuery('(min-width: 1024px)')
  if (desktop) {
    return 'desktop'
  }
  return tablet ? 'tablet' : 'phone'
}
