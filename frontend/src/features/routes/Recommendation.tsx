import type { PlanResponse } from '../../api/types'

export function Recommendation({ plan }: { plan: PlanResponse }) {
  const { recommendation, meta } = plan
  const advisory = recommendation.advisory
  return (
    <div className="space-y-2">
      {advisory ? (
        <div
          role="alert"
          className={`rounded-lg border-l-4 px-3 py-2 text-sm font-medium ${advisory === 'no_travel' ? 'border-[#8f1d1d] bg-[#D62F2F] text-white' : 'border-[#b05a0e] bg-[#F07C1D] text-slate-900'}`}
        >
          <span className="block text-xs tracking-wide uppercase opacity-90">
            {advisory === 'no_travel' ? 'No Travel advisory' : 'Severe weather advisory'}
          </span>
          {recommendation.advisory_message}
        </div>
      ) : null}
      <section aria-label="Recommendation" className="rounded-xl border border-blue-200 bg-blue-50 p-3">
        <p className="text-sm font-semibold text-blue-950">{recommendation.headline}</p>
        {recommendation.comparisons.length ? (
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-blue-900">
            {recommendation.comparisons.map((comparison) => (
              <li key={comparison.route_id}>{comparison.detail}</li>
            ))}
          </ul>
        ) : null}
      </section>
      {meta.routes_returned < 3 ? (
        <p className="text-xs text-slate-600">
          Only {meta.routes_returned} distinct truck {meta.routes_returned === 1 ? 'route' : 'routes'} found.
        </p>
      ) : null}
    </div>
  )
}
