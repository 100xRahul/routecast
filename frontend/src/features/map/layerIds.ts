export const SRC = {
  routes: 'routes',
  riskSegments: 'risk-segments',
  checkpoints: 'checkpoints',
  hot: 'checkpoints-hot',
  selected: 'checkpoint-selected',
  restStops: 'rest-stops',
  endpoints: 'endpoints',
} as const

export const LAYER = {
  routesHit: 'routes-hit',
  checkpointMarkers: ['checkpoints-low', 'checkpoints-moderate', 'checkpoints-high', 'hot-points'],
  checkpointHover: ['checkpoints-hover', 'hot-hover'],
  clusters: 'hot-clusters',
  stops: 'rest-stops',
} as const
