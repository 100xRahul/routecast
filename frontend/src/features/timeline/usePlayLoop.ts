import { useCallback, useEffect, useState } from 'react'

import { LAST_HOUR, PLAY_STEP_MS, playback } from '../heatmap/playback'

export function usePlayLoop(): { playing: boolean; toggle: () => void; pause: () => void } {
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    playback.setPlaying(playing)
    if (!playing) {
      return
    }
    const timer = setInterval(() => {
      if (playback.hour >= LAST_HOUR) {
        setPlaying(false)
        return
      }
      playback.setHour(playback.hour + 1)
    }, PLAY_STEP_MS)
    return () => {
      clearInterval(timer)
      playback.setPlaying(false)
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
