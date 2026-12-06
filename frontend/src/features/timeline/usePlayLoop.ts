import { useCallback, useEffect, useState } from 'react'

import { LAST_HOUR, playback } from '../heatmap/playback'

/** About four hours of forecast per second. */
const STEP_MS = 250

export function usePlayLoop(): { playing: boolean; toggle: () => void; pause: () => void } {
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) {
      return
    }
    const timer = setInterval(() => {
      if (playback.hour >= LAST_HOUR) {
        setPlaying(false)
        return
      }
      playback.setHour(playback.hour + 1)
    }, STEP_MS)
    return () => {
      clearInterval(timer)
    }
  }, [playing])

  const toggle = useCallback(() => {
    if (!playing && playback.hour >= LAST_HOUR) {
      playback.setHour(0)
    }
    setPlaying(!playing)
  }, [playing])
  const pause = useCallback(() => {
    setPlaying(false)
  }, [])
  return { playing, toggle, pause }
}
