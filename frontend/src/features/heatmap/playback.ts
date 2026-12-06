import { useSyncExternalStore } from 'react'

import { FRAME_COUNT } from '../../lib/frames'

export const LAST_HOUR = FRAME_COUNT - 1

type Listener = () => void

class PlaybackStore {
  private hourValue = 0
  private readonly listeners = new Set<Listener>()

  get hour(): number {
    return this.hourValue
  }

  setHour = (hour: number): void => {
    const clamped = Math.min(LAST_HOUR, Math.max(0, Math.round(hour)))
    if (clamped === this.hourValue) {
      return
    }
    this.hourValue = clamped
    this.listeners.forEach((listener) => {
      listener()
    })
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
}

export const playback = new PlaybackStore()

export function useHour(): number {
  return useSyncExternalStore(playback.subscribe, () => playback.hour)
}
