import { type ComponentType, createElement, use, useEffect } from 'react'

import type { useTrip } from './trip/useTrip'

/**
 * `lazy` that renders on first sight once it has been preloaded. A plain lazy component suspends once more even when
 * its chunk is already here, and the sheet then paints a frame without it and moves when it arrives.
 */
function preloadable<P extends object>(load: () => Promise<ComponentType<P>>) {
  let loaded: ComponentType<P> | undefined
  let loading: Promise<void> | undefined
  const preload = () =>
    (loading ??= load().then((component) => {
      loaded = component
    }))
  const View = (props: P) => {
    if (!loaded) {
      use(preload())
    }
    return loaded ? createElement(loaded, props) : null
  }
  return { View, preload }
}

const results = preloadable(() => import('./panel/Results').then((module) => module.Results))
const forecastStrip = preloadable(() =>
  import('./panel/ForecastStrip').then((module) => module.ForecastStrip),
)
const timeline = preloadable(() => import('./timeline/Timeline').then((module) => module.Timeline))

export const Results = results.View
export const ForecastStrip = forecastStrip.View
export const Timeline = timeline.View

/**
 * The plan's views are separate chunks. Fetching them while the plan is still in flight lets them appear in the
 * same frame as the answer instead of one after another, each pushing the last aside.
 */
export function usePreloadPlanViews({ plan, planning, awaiting }: ReturnType<typeof useTrip>) {
  const expected = plan !== null || planning || awaiting
  useEffect(() => {
    if (expected) {
      void Promise.all([results.preload(), forecastStrip.preload(), timeline.preload()])
    }
  }, [expected])
}
