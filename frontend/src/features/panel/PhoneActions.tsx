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
  onCompare: () => void
  onChangeDeparture: () => void
  onUseAsDeparture: (localText: string) => void
}

/**
 * What the sheet keeps in reach at the bottom, so the next step never scrolls away: Plan routes (or the status of
 * the request it started) while the form is open, otherwise Compare routes and a second action. The second is
 * Use <time> as departure while the timeline is on another hour, else Change departure when there is an advisory;
 * the phone's dock has no slot for it.
 */
export function PhoneActions({ trip, onCompare, onChangeDeparture, onUseAsDeparture }: Props) {
  const hour = useHour()
  const { plan, editing } = trip
  if (editing || !plan) {
    return <SubmitArea busy={trip.busy} cancelled={trip.cancelled} onCancel={trip.cancel} bar />
  }
  const compare = plan.routes.length > 1
  const advisory = plan.recommendation.advisory !== null
  const frameDiffers = hour > 0
  if (!compare && !advisory && !frameDiffers) {
    return null
  }
  const zone = plan.inputs.origin.timezone
  const ms = frameTimeMs(plan.heatmap_start_utc, hour)
  const label = `Use ${formatWeekday(ms, zone)} ${formatTimeOfDay(ms, zone)} as departure`
  let second = null
  if (frameDiffers) {
    second = (
      <Button
        size="bar"
        // The zone is left off the screen; the name starts with the visible label and ends with the zone.
        aria-label={`${label}, ${zoneAbbr(ms, zone)}`}
        onPress={() => {
          onUseAsDeparture(localTextOf(ms, zone))
        }}
      >
        {label}
      </Button>
    )
  } else if (advisory) {
    second = (
      <Button size="bar" onPress={onChangeDeparture}>
        Change departure
      </Button>
    )
  }
  return (
    <div className="flex flex-wrap gap-2">
      {compare ? (
        <Button variant="primary" size="bar" onPress={onCompare}>
          Compare routes
        </Button>
      ) : null}
      {second}
    </div>
  )
}
