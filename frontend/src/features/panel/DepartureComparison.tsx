import type { PlanResponse, Route } from '../../api/types'
import { formatDuration, milesText } from '../../lib/format'
import { formatFullWhen } from '../../lib/time'
import type { PreviousDeparture } from '../trip/session'

export const DEPARTURE_COMPARISON_ID = 'departure-comparison'

interface Column {
  title: string
  route: string
  departure: string
  noTravel: string
  severe: string
  high: string
  tripTime: string
  arrival: string
}

function currentColumn(plan: PlanResponse, route: Route): Column {
  const miles = route.risk_summary.miles_by_level
  return {
    title: 'This plan',
    route: `Route ${route.id}, ${route.name}`,
    departure: formatFullWhen(plan.inputs.departure_utc, plan.inputs.origin.timezone),
    noTravel: milesText(miles.no_travel),
    severe: milesText(miles.severe),
    high: milesText(miles.high),
    tripTime: formatDuration(route.trip_time_s),
    arrival: formatFullWhen(route.arrival_utc, route.arrival_timezone, {
      withZone: route.arrival_timezone !== plan.inputs.origin.timezone,
    }),
  }
}

function previousColumn(previous: PreviousDeparture): Column {
  const miles = previous.summary.miles_by_level
  return {
    title: 'Previous plan',
    route: `Route ${previous.routeId}, ${previous.routeName}`,
    departure: formatFullWhen(previous.departureUtc, previous.timezone),
    noTravel: milesText(miles.no_travel),
    severe: milesText(miles.severe),
    high: milesText(miles.high),
    tripTime: formatDuration(previous.tripTimeS),
    arrival: formatFullWhen(previous.arrivalUtc, previous.arrivalTimezone, {
      withZone: previous.arrivalTimezone !== previous.timezone,
    }),
  }
}

const ROWS: { label: string; key: keyof Omit<Column, 'title'>; unit?: string }[] = [
  { label: 'Route', key: 'route' },
  { label: 'Departure', key: 'departure' },
  { label: 'No Travel', key: 'noTravel', unit: 'mi' },
  { label: 'Severe', key: 'severe', unit: 'mi' },
  { label: 'High', key: 'high', unit: 'mi' },
  { label: 'Trip time', key: 'tripTime' },
  { label: 'Arrival', key: 'arrival' },
]

/** The recommended route at two departures. Only figures are kept from the old plan, never its map data. */
export function DepartureComparison({
  plan,
  route,
  previous,
}: {
  plan: PlanResponse
  route: Route
  previous: PreviousDeparture
}) {
  const columns = [currentColumn(plan, route), previousColumn(previous)]
  return (
    <section
      id={DEPARTURE_COMPARISON_ID}
      aria-labelledby="departure-comparison-title"
      className="border-t border-line px-4 py-3"
    >
      <h2
        id="departure-comparison-title"
        tabIndex={-1}
        className="mb-1 text-title font-semibold outline-none"
      >
        Departure comparison
      </h2>
      <table className="w-full text-small">
        <caption className="sr-only">Recommended route at two departure times</caption>
        <thead>
          <tr className="text-left text-ink-2">
            <td />
            {columns.map((column) => (
              <th key={column.title} scope="col" className="py-1 pr-2 align-bottom font-medium">
                {column.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.key} className="border-t border-line align-top">
              <th scope="row" className="py-1.5 pr-2 text-left font-normal text-ink-2">
                {row.label}
              </th>
              {columns.map((column) => (
                <td key={column.title} className="py-1.5 pr-2 tabular-nums">
                  {column[row.key]}
                  {row.unit ? ` ${row.unit}` : ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
