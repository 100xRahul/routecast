import { Button } from '../../components/ui/Button'
import type { useTrip } from '../trip/useTrip'
import { SubmitArea } from './SubmitArea'

interface Props {
  trip: ReturnType<typeof useTrip>
  comparisonSeen: boolean
  onCompare: () => void
  onChangeDeparture: () => void
}

/**
 * What the sheet keeps in reach at the bottom, so the next step never scrolls away: Plan routes (or the status of
 * the request it started) while the form is open, otherwise Compare routes (and Change departure when there is an advisory) until the comparison shows.
 */
export function PhoneActions({ trip, comparisonSeen, onCompare, onChangeDeparture }: Props) {
  const { plan, editing } = trip
  if (editing || !plan) {
    return <SubmitArea busy={trip.busy} cancelled={trip.cancelled} onCancel={trip.cancel} bar />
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
