import type { Position } from '../api/types'
import { at } from './array'

const EARTH_RADIUS_MI = 3958.7613

const toRad = (deg: number) => (deg * Math.PI) / 180

export function haversineMiles(a: Position, b: Position): number {
  const dLat = toRad(b[1] - a[1])
  const dLon = toRad(b[0] - a[0])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.min(1, Math.sqrt(h)))
}

// Scaled to the provider's route length so mile markers match the checkpoint miles (SPEC §3.1).
export function cumulativeMiles(coords: readonly Position[], totalMiles: number): number[] {
  const cumulative = [0]
  for (let i = 1; i < coords.length; i++) {
    cumulative.push(at(cumulative, i - 1) + haversineMiles(at(coords, i - 1), at(coords, i)))
  }
  const raw = at(cumulative, cumulative.length - 1)
  const scale = raw > 0 ? totalMiles / raw : 1
  return cumulative.map((miles) => miles * scale)
}
