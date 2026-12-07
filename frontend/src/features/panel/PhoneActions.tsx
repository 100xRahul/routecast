import { Button } from '../../components/ui/Button'
import type { useTrip } from '../trip/useTrip'
import { PARKED_NOTE, TRIP_FORM_ID } from '../trip-form/form'

interface Props {
  trip: ReturnType<typeof useTrip>
  comparisonSeen: boolean
  onCompare: () => void
  onChangeDeparture: () => void
}

/**
 * What the sheet keeps in reach at the bottom, so the next step never scrolls away: Plan routes while the form is
 * open, otherwise Compare routes (and Change departure when there is an advisory) until the comparison shows.
 */
export function PhoneActions({ trip, comparisonSeen, onCompare, onChangeDeparture }: Props) {
  const { plan, editing } = trip
  if (editing || !plan) {
    return (
      <div>
        <Button type="submit" form={TRIP_FORM_ID} variant="primary" size="lg" className="w-full">
          Plan routes
        </Button>
        <p className="mt-1.5 text-center text-caption text-ink-2">{PARKED_NOTE}</p>
      </div>
    )
  }
  if (comparisonSeen) {
    return null
  }
  const compare = plan.routes.length > 1
  const advisory = plan.recommendation.advisory !== null
  if (!compare && !advisory) {
    return null
  }
  return (
    <div className="flex flex-wrap gap-2">
      {compare ? (
        <Button
          variant="primary"
          size="wrap"
          className="min-h-11 min-w-0 flex-1 justify-center text-center text-title"
          onPress={onCompare}
        >
          Compare routes
        </Button>
      ) : null}
      {advisory ? (
        <Button
          size="wrap"
          className="min-h-11 min-w-0 flex-1 justify-center text-center text-title"
          onPress={onChangeDeparture}
        >
          Change departure
        </Button>
      ) : null}
    </div>
  )
}
