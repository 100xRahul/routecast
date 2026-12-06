import { useSyncExternalStore } from 'react'

import { FRAME_COUNT } from '../../lib/frames'

export const LAST_HOUR = FRAME_COUNT - 1

/** About four hours of forecast per second. */
export const PLAY_STEP_MS = 250

type Listener = () => void

class PlaybackStore {
  private hourValue = 0
  private playingValue = false
  private readonly listeners = new Set<Listener>()

  get hour(): number {
    return this.hourValue
  }

  /** Whether the hour is advancing on its own, which is when the map crossfades between hours. */
  get playing(): boolean {
    return this.playingValue
  }

  setPlaying = (playing: boolean): void => {
    this.playingValue = playing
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
