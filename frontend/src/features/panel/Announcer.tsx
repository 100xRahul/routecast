import type { useTrip } from '../trip/useTrip'

type Trip = ReturnType<typeof useTrip>

function announcement(trip: Trip): string {
  if (trip.planning) {
    return trip.updating ? 'Updating the forecast.' : 'Planning truck routes.'
  }
  if (trip.error) {
    // The visible error is itself an alert, so announcing it here as well would read it twice.
    return ''
  }
  if (trip.cancelled) {
    return 'Planning cancelled.'
  }
  return trip.plan && !trip.stale ? 'Results ready.' : ''
}

/** One live region for the whole app, mounted before any plan so what it says is announced rather than just inserted. */
export function Announcer({ trip }: { trip: Trip }) {
  return (
    <p role="status" className="sr-only">
      {announcement(trip)}
    </p>
  )
}
