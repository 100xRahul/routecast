import { type ItineraryItem } from './stretches'
import { formatDayHeader, localDay } from './time'

export type ItineraryRow =
  | { kind: 'day'; key: string; label: string }
  | { kind: 'item'; item: ItineraryItem; containsInspected: boolean }

const HIGH_INDEX = 2

function startOf(item: ItineraryItem): { iso: string; zone: string } | null {
  if (item.kind === 'stop') {
    return { iso: item.stop.start_utc, zone: item.stop.timezone }
  }
  const first = item.checkpoints[0]
  return first ? { iso: first.eta_utc, zone: first.timezone } : null
}

interface Options {
  departureIso: string
  originZone: string
  /** Hide stretches below High, except the one holding the inspected checkpoint. */
  onlyHighOrWorse: boolean
  inspectedIndex: number | null
}

/** The itinerary in reading order, with a day header wherever the local date changes. */
export function itineraryRows(items: ItineraryItem[], options: Options): ItineraryRow[] {
  const rows: ItineraryRow[] = []
  let day = localDay(options.departureIso, options.originZone)
  for (const item of items) {
    const containsInspected =
      item.kind === 'stretch' &&
      item.checkpoints.some((checkpoint) => checkpoint.index === options.inspectedIndex)
    if (
      options.onlyHighOrWorse &&
      item.kind === 'stretch' &&
      item.levelIndex < HIGH_INDEX &&
      !containsInspected
    ) {
      continue
    }
    const start = startOf(item)
    if (start && localDay(start.iso, start.zone) !== day) {
      day = localDay(start.iso, start.zone)
      rows.push({ kind: 'day', key: `day-${day.toString()}`, label: formatDayHeader(start.iso, start.zone) })
    }
    rows.push({ kind: 'item', item, containsInspected })
  }
  return rows
}
