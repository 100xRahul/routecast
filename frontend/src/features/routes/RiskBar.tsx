import type { RiskSummary } from '../../api/types'
import { formatMiles } from '../../lib/format'
import { LEVEL_COLOR, LEVEL_LABEL, RISK_LEVELS } from '../../lib/risk'

export function RiskBar({ summary, distanceMiles }: { summary: RiskSummary; distanceMiles: number }) {
  return (
    <div
      className="flex h-2.5 w-full rounded-full bg-slate-100"
      role="group"
      aria-label="Miles by risk level"
    >
      {RISK_LEVELS.map((level) => {
        const miles = summary.miles_by_level[level]
        if (miles <= 0) {
          return null
        }
        const label = `${LEVEL_LABEL[level]}: ${formatMiles(miles)}`
        return (
          <span
            key={level}
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- focus reveals the miles tooltip for keyboard users
            tabIndex={0}
            role="img"
            aria-label={label}
            data-label={label}
            className="group relative h-full first:rounded-l-full last:rounded-r-full focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-slate-900 hover:after:opacity-100 focus-visible:after:opacity-100 after:pointer-events-none after:absolute after:bottom-full after:left-1/2 after:z-20 after:mb-1 after:-translate-x-1/2 after:rounded after:bg-slate-900 after:px-1.5 after:py-0.5 after:text-xs after:whitespace-nowrap after:text-white after:opacity-0 after:content-[attr(data-label)]"
            style={{
              width: `${((miles / distanceMiles) * 100).toFixed(2)}%`,
              backgroundColor: LEVEL_COLOR[level],
            }}
          />
        )
      })}
    </div>
  )
}
