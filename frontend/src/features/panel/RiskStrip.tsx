import type { Route } from '../../api/types'
import { riskVar } from '../../lib/risk'

const BASE_PX = 4
const STEP_PX = 3

/** The route as a bar from origin to destination: colour and height both rise with the level. */
export function RiskStrip({ route }: { route: Route }) {
  const total = route.distance_miles
  return (
    <div aria-hidden="true" className="relative flex h-5 items-end overflow-hidden rounded-[2px] bg-hover">
      {route.checkpoints.map((cp) => (
        <span
          key={cp.index}
          className="absolute bottom-0"
          style={{
            left: `${((cp.window_start_mile / total) * 100).toFixed(3)}%`,
            width: `${(((cp.window_end_mile - cp.window_start_mile) / total) * 100).toFixed(3)}%`,
            height: BASE_PX + STEP_PX * cp.risk.level_index,
            backgroundColor: riskVar(cp.risk.level),
          }}
        />
      ))}
    </div>
  )
}
