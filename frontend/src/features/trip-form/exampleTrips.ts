import type { Place } from './validation'

export interface ExampleTrip {
  origin: Place
  destination: Place
}

const dallas: Place = {
  label: 'Dallas, Texas, United States',
  lat: 32.7767,
  lon: -96.797,
  timezone: 'America/Chicago',
}
const denver: Place = {
  label: 'Denver, Colorado, United States',
  lat: 39.7392,
  lon: -104.9903,
  timezone: 'America/Denver',
}
export const EXAMPLE_TRIP: ExampleTrip = { origin: dallas, destination: denver }
