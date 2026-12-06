import { Button } from '../../components/ui/Button'
import { shortPlace } from '../../lib/place'
import { EXAMPLE_TRIPS, type ExampleTrip } from '../trip-form/exampleTrips'

export function EmptyState({ onPick }: { onPick: (trip: ExampleTrip) => void }) {
  return (
    <section aria-labelledby="empty-title" className="space-y-3 border-t border-line px-4 py-4">
      <h2 id="empty-title" className="text-title font-semibold">
        Which route has the least weather exposure?
      </h2>
      <p className="text-body text-ink-2">
        RouteCast plans three truck routes, forecasts the weather at each checkpoint for the hour you reach
        it, and recommends the route with the least exposure to High, Severe and No Travel conditions.
      </p>
      <div>
        <p className="mb-1 text-small font-medium text-ink-2">Fill the form with an example trip</p>
        <ul className="divide-y divide-line border-y border-line">
          {EXAMPLE_TRIPS.map((trip) => (
            <li key={trip.origin.label}>
              <Button
                variant="quiet"
                className="h-11 w-full justify-start px-0 text-body font-normal text-ink"
                onPress={() => {
                  onPick(trip)
                }}
              >
                {shortPlace(trip.origin.label)} to {shortPlace(trip.destination.label)}
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
