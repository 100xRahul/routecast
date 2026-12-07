import { Button } from '../../components/ui/Button'
import { frameTimeMs } from '../../lib/frames'
import { formatTimeOfDay, formatWeekday } from '../../lib/time'
import { zoneAbbr } from '../../lib/tz'
import { useHour } from '../heatmap/playback'
import type { useTrip } from '../trip/useTrip'
import { localTextOf } from '../trip-form/departure'
import { SubmitArea } from './SubmitArea'

interface Props {
  trip: ReturnType<typeof useTrip>
  comparisonSeen: boolean
  onCompare: () => void
  onChangeDeparture: () => void
  onUseAsDeparture: (localText: string) => void
}

/**
 * What the sheet keeps in reach at the bottom, so the next step never scrolls away: Plan routes (or the status of
 * the request it started) while the form is open, otherwise Compare routes and a second action until the comparison
 * shows. The second is Use <time> as departure while the timeline is on another hour, else Change departure when
 * there is an advisory; the phone's dock has no slot for it.
 */
export function PhoneActions({
  trip,
  comparisonSeen,
  onCompare,
  onChangeDeparture,
  onUseAsDeparture,
}: Props) {
  const hour = useHour()
  const { plan, editing } = trip
  if (editing || !plan) {
    return <SubmitArea busy={trip.busy} cancelled={trip.cancelled} onCancel={trip.cancel} bar />
  }
  if (comparisonSeen) {
    return null
  }
  const compare = plan.routes.length > 1
  const advisory = plan.recommendation.advisory !== null
  const frameDiffers = hour > 0
  if (!compare && !advisory && !frameDiffers) {
    return null
  }
  const zone = plan.inputs.origin.timezone
  const ms = frameTimeMs(plan.heatmap_start_utc, hour)
  let second = null
  if (frameDiffers) {
    second = (
      <Button
        size="bar"
        onPress={() => {
          onUseAsDeparture(localTextOf(ms, zone))
        }}
      >
        <span>
          Use {formatWeekday(ms, zone)} {formatTimeOfDay(ms, zone)} as departure
          <span className="sr-only">, {zoneAbbr(ms, zone)}</span>
        </span>
      </Button>
    )
  } else if (advisory) {
    second = (
      <Button size="bar" onPress={onChangeDeparture}>
        Change departure
      </Button>
    )
  }
  // Buttons take their font from their parent, so the line height that lets a two-line label fit 44 px is set here.
  return (
    <div className="flex flex-wrap gap-2 leading-[18px]">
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
      {second}
    </div>
  )
}
