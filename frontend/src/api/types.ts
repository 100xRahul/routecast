/**
 * Wire types — mirror docs/API.md 1:1. Do not add fields that the contract does not define.
 * Coordinates are `{lat, lon}` objects except inside GeoJSON / compact arrays (`[lon, lat]`).
 */

export type RiskLevel = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel'
export type RiskLevelIndex = 0 | 1 | 2 | 3 | 4

export interface LatLon {
  lat: number
  lon: number
}

export interface LabelledPoint extends LatLon {
  label: string
}

/** `[lon, lat]` */
export type Position = [number, number]

export interface LineStringGeometry {
  type: 'LineString'
  coordinates: Position[]
}

// ---- errors -------------------------------------------------------------------------------

export type ApiErrorCode =
  | 'validation_error'
  | 'no_route'
  | 'rate_limited'
  | 'routing_unavailable'
  | 'weather_unavailable'
  | 'geocoding_unavailable'
  | 'upstream_timeout'

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode
    message: string
    /** Field name to messages; `retry_after_s` on an upstream rate limit is whole seconds. */
    details?: Record<string, string[] | number>
  }
}

export interface HealthResponse {
  status: 'ok'
  limits: { max_trip_miles: number }
}

// ---- geocode ------------------------------------------------------------------------------

export interface GeocodeResult extends LatLon {
  label: string
  name: string
  timezone: string
}

export interface GeocodeResponse {
  results: GeocodeResult[]
}

// ---- plan ---------------------------------------------------------------------------------

export interface PlanRequest {
  origin: LabelledPoint
  destination: LabelledPoint
  /** Naive `YYYY-MM-DDTHH:MM`, wall-clock at the origin. */
  departure_local: string
  load_weight_lb: number
  interval_miles: 10 | 25 | 50
  apply_hos: boolean
}

export interface PlanInputPoint extends LabelledPoint {
  timezone: string
}

export interface PlanInputs {
  origin: PlanInputPoint
  destination: PlanInputPoint
  departure_local: string
  departure_utc: string
  load_weight_lb: number
  gross_weight_lb: number
  interval_miles: number
  apply_hos: boolean
}

export interface RouteFlags {
  has_toll: boolean
  has_highway: boolean
  has_ferry: boolean
}

export interface CheckpointWeather {
  wind_mph: number
  gust_mph: number
  rain_in_hr: number
  snow_in_hr: number
  temperature_f: number
  weather_code: number
  description: string
}

export type RiskCondition = 'wind' | 'rain' | 'snow'

export interface RiskFactor {
  condition: RiskCondition
  value: number
  unit: string
  level: RiskLevel
  load_rule_applied: boolean
}

export interface CheckpointRisk {
  level: RiskLevel
  level_index: RiskLevelIndex
  score: number
  factors: RiskFactor[]
  drivers: RiskCondition[]
  summary: string
}

export interface Checkpoint extends LatLon {
  index: number
  mile: number
  window_start_mile: number
  window_end_mile: number
  eta_utc: string
  timezone: string
  is_destination: boolean
  weather: CheckpointWeather
  risk: CheckpointRisk
}

export type RestStopType = 'break' | 'rest'

export interface RestStop extends LatLon {
  type: RestStopType
  label: string
  mile: number
  start_utc: string
  end_utc: string
  timezone: string
}

export interface RouteTrack {
  step_s: number
  points: Position[]
}

export interface RiskSummary {
  miles_by_level: Record<RiskLevel, number>
  average_risk: number
  max_level: RiskLevel
  has_no_travel: boolean
}

export interface Route {
  id: string
  name: string
  provider_rank: number
  rank: number
  is_recommended: boolean
  distance_miles: number
  drive_time_s: number
  trip_time_s: number
  departure_utc: string
  arrival_utc: string
  arrival_timezone: string
  flags: RouteFlags
  geometry: LineStringGeometry
  checkpoints: Checkpoint[]
  rest_stops: RestStop[]
  track: RouteTrack
  risk_summary: RiskSummary
}

export type DecidedBy =
  'no_travel_miles' | 'severe_miles' | 'high_miles' | 'average_risk' | 'trip_time_s' | 'provider_rank'

export interface RecommendationComparison {
  route_id: string
  decided_by: DecidedBy
  detail: string
}

export type Advisory = 'severe' | 'no_travel'

export interface Recommendation {
  route_id: string
  headline: string
  comparisons: RecommendationComparison[]
  advisory: Advisory | null
  advisory_message: string | null
}

export interface Bounds {
  west: number
  south: number
  east: number
  north: number
}

export interface Corridor {
  bounds: Bounds
  lines: Position[][]
}

export interface PlanMeta {
  routing_provider: string
  weather_provider: string
  routes_requested: number
  routes_returned: number
  generated_at: string
}

export interface PlanResponse {
  inputs: PlanInputs
  routes: Route[]
  recommendation: Recommendation
  corridor: Corridor
  heatmap_start_utc: string
  meta: PlanMeta
}

// ---- heatmap ------------------------------------------------------------------------------

export interface RuleBand {
  level: RiskLevel
  from: number
  to: number | null
  to_inclusive: boolean
  load_rule: boolean
}

export interface ConditionRules {
  unit: string
  bands: RuleBand[]
}

export interface LoadRule {
  cargo_above_lb: number
  wind_from_mph: number
  wind_to_mph: number
  level: RiskLevel
  applies: boolean
}

export interface RulesResponse {
  load_weight_lb: number | null
  levels: RiskLevel[]
  conditions: Record<RiskCondition, ConditionRules>
  load_rules: LoadRule[]
}

export interface HeatmapRequest {
  corridor: Pick<Corridor, 'lines'>
  start_utc: string
  load_weight_lb: number
}

export interface HeatmapGrid {
  projection: 'EPSG:3857'
  bounds: Bounds
  cols: number
  rows: number
  cell_size_m: number
  lons: number[]
  lats: number[]
  /** Flat row-major indices (`row * cols + col`) of corridor cells, ascending. */
  cells: number[]
}

export interface HeatmapLayer {
  scale: number
  unit: string
  /** `values[frame][k]` is the quantised value for `grid.cells[k]`; real value = int / scale. */
  values: number[][]
}

export type HeatmapLayerName = 'risk' | 'wind_mph' | 'rain_in_hr' | 'snow_in_hr'

export interface HeatmapResponse {
  start_utc: string
  times_utc: string[]
  grid: HeatmapGrid
  layers: Record<HeatmapLayerName, HeatmapLayer>
  meta: { cells: number; frames: number; generated_at: string }
}
