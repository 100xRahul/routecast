const intFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

export function formatInt(n: number): string {
  return intFmt.format(n)
}

export function formatNumber(n: number, digits: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Whole miles, with one decimal under 10 so a short exposure never rounds to zero. */
export function milesText(miles: number): string {
  return miles > 0 && miles < 10 ? formatNumber(miles, 1) : formatInt(miles)
}

/** `47575` becomes `13 h 13 m`; `2520` becomes `42 m`. Rounded to the nearest minute. */
export function formatDuration(seconds: number): string {
  const totalMin = Math.max(0, Math.round(seconds / 60))
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) {
    return `${m.toString()} m`
  }
  return `${h.toString()} h ${m.toString().padStart(2, '0')} m`
}
