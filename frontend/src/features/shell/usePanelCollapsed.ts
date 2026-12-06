import { useState } from 'react'

const KEY = 'routecast-panel-collapsed'

/** The tablet panel's collapsed state, kept on the device so rotation and reloads keep it. */
export function usePanelCollapsed(): [boolean, (collapsed: boolean) => void] {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(KEY) === '1')
  return [
    collapsed,
    (next) => {
      localStorage.setItem(KEY, next ? '1' : '0')
      setCollapsed(next)
    },
  ]
}
