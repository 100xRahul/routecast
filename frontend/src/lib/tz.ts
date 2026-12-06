const dtfCache = new Map<string, Intl.DateTimeFormat>()

export function getDtf(timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${timeZone}|${JSON.stringify(options)}`
  let dtf = dtfCache.get(key)
  if (!dtf) {
    dtf = new Intl.DateTimeFormat('en-US', { ...options, timeZone })
    dtfCache.set(key, dtf)
  }
  return dtf
}

/** Offset (ms) of `timeZone` from UTC at the instant `utcMs` (local = utc + offset). */
export function zoneOffsetMs(utcMs: number, timeZone: string): number {
  const parts = getDtf(timeZone, {
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs))
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
  return asUtc - Math.floor(utcMs / 1000) * 1000
}

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/

/**
 * Convert naive wall-clock `YYYY-MM-DDTHH:MM` in an IANA zone to a UTC instant (ms).
 * Ambiguous (DST fall-back) times resolve to the first occurrence. Returns null on bad input.
 */
export function zonedLocalToUtcMs(local: string, timeZone: string): number | null {
  const m = LOCAL_RE.exec(local)
  if (!m) return null
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number]
  const naive = Date.UTC(y, mo - 1, d, h, mi)
  if (Number.isNaN(naive)) return null
  // Try the offsets on both sides of the transition; prefer the earlier instant.
  const candidates = new Set<number>()
  for (const probe of [naive - 86_400_000, naive + 86_400_000]) {
    const guess = naive - zoneOffsetMs(probe, timeZone)
    if (zoneOffsetMs(guess, timeZone) === naive - guess) candidates.add(guess)
  }
  if (candidates.size === 0) return naive - zoneOffsetMs(naive, timeZone) // spring-forward gap
  return Math.min(...candidates)
}

/** Short zone abbreviation (e.g. "CST", "MDT") at a given instant. */
export function zoneAbbr(utcMs: number, timeZone: string): string {
  const part = getDtf(timeZone, { timeZoneName: 'short' })
    .formatToParts(new Date(utcMs))
    .find((p) => p.type === 'timeZoneName')
  return part?.value ?? timeZone
}
