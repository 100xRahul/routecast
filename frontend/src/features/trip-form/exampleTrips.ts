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
const chicago: Place = {
  label: 'Chicago, Illinois, United States',
  lat: 41.8781,
  lon: -87.6298,
  timezone: 'America/Chicago',
}
const atlanta: Place = {
  label: 'Atlanta, Georgia, United States',
  lat: 33.749,
  lon: -84.388,
  timezone: 'America/New_York',
}
const seattle: Place = {
  label: 'Seattle, Washington, United States',
  lat: 47.6062,
  lon: -122.3321,
  timezone: 'America/Los_Angeles',
}
const saltLake: Place = {
  label: 'Salt Lake City, Utah, United States',
  lat: 40.7608,
  lon: -111.891,
  timezone: 'America/Denver',
}

export const EXAMPLE_TRIPS: readonly ExampleTrip[] = [
  { origin: dallas, destination: denver },
  { origin: chicago, destination: atlanta },
  { origin: seattle, destination: saltLake },
]
