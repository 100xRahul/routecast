import { Button } from '../../components/ui/Button'

export function EmptyState({ onFillExample }: { onFillExample?: () => void }) {
  return (
    <section aria-labelledby="empty-title" className="space-y-2 px-4 pb-4">
      <h2 id="empty-title" className="text-heading font-semibold text-balance">
        Which route has the least weather exposure?
      </h2>
      <p className="text-body text-ink-2">
        RouteCast plans three truck routes, forecasts the weather at each checkpoint for the hour you reach
        it, and recommends the route with the least exposure to High, Severe and No Travel conditions.
      </p>
      {onFillExample ? (
        <Button variant="quiet" className="-ml-3 text-small" onPress={onFillExample}>
          Fill an example trip
        </Button>
      ) : null}
    </section>
  )
}
