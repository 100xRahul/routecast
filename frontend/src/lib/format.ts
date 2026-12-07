const intFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

export function formatInt(n: number): string {
  return intFmt.format(n)
}

export function formatNumber(n: number, digits: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Miles at the API's own precision: one decimal, never re-rounded. */
export function milesText(miles: number): string {
  return formatNumber(miles, 1)
}

const wholeMinutes = (seconds: number): number => Math.round(seconds / 60)

/**
 * How much shorter `shorterS` is than `longerS`, as the difference of the two durations `formatDuration` shows, in
 * the wording of the API's sentences: `1 h 5 min`, `53 min`. Two durations that show alike differ by "under 1 min".
 */
export function formatDurationGap(longerS: number, shorterS: number): string {
  const totalMin = wholeMinutes(longerS) - wholeMinutes(shorterS)
  if (totalMin < 1) {
    return 'under 1 min'
  }
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) {
    return `${m.toString()} min`
  }
  return m ? `${h.toString()} h ${m.toString()} min` : `${h.toString()} h`
}

/** `47575` becomes `13 h 13 m`; `2520` becomes `42 m`. Rounded to the nearest minute. */
export function formatDuration(seconds: number): string {
  const totalMin = Math.max(0, wholeMinutes(seconds))
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) {
    return `${m.toString()} m`
  }
  return `${h.toString()} h ${m.toString().padStart(2, '0')} m`
}
