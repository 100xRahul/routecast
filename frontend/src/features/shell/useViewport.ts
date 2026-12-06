import { useSyncExternalStore } from 'react'

import type { Viewport } from './snap'

function readSafeBottom(): number {
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-bottom:env(safe-area-inset-bottom)'
  document.body.append(probe)
  const inset = Number.parseFloat(getComputedStyle(probe).paddingBottom)
  probe.remove()
  return Number.isFinite(inset) ? inset : 0
}

let cached: Viewport = { width: 0, height: 0, safeBottom: 0 }

/** A stable snapshot object: only replaced when a value actually changed. */
function snapshot(): Viewport {
  const { innerWidth: width, innerHeight: height } = window
  const safeBottom = readSafeBottom()
  if (width !== cached.width || height !== cached.height || safeBottom !== cached.safeBottom) {
    cached = { width, height, safeBottom }
  }
  return cached
}

function subscribe(notify: () => void): () => void {
  window.addEventListener('resize', notify)
  window.addEventListener('orientationchange', notify)
  return () => {
    window.removeEventListener('resize', notify)
    window.removeEventListener('orientationchange', notify)
  }
}

export const useViewport = (): Viewport => useSyncExternalStore(subscribe, snapshot)
