import type { RestStop } from '../../api/types'
import { formatNumber } from '../../lib/format'
import { formatTimeRange } from '../../lib/time'

export function StopDetail({ stop, routeId }: { stop: RestStop; routeId: string }) {
  return (
    <div className="space-y-2 text-body">
      <p className="text-title font-semibold">
        {stop.type === 'rest' ? 'Modelled 10-hour rest' : 'Modelled 30-minute break'}
      </p>
      <dl className="space-y-1 text-small">
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-ink-2">Time</dt>
          <dd className="tabular-nums">{formatTimeRange(stop.start_utc, stop.end_utc, stop.timezone)}</dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-ink-2">Mile</dt>
          <dd className="tabular-nums">{formatNumber(stop.mile, 1)}</dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-ink-2">Route</dt>
          <dd>Route {routeId}</dd>
        </div>
      </dl>
      <p>Modelled hours of service stop. Not verified parking.</p>
      <p className="text-small text-ink-2">
        Simplified fresh-driver estimate, not compliance proof. The 14-hour window, weekly limits, fuel stops
        and parking availability are not modelled.
      </p>
    </div>
  )
}
