import { Button } from '../../components/ui/Button'

interface Props {
  /** Phones spend their first screen on the form, so the explanation shrinks to one sentence. */
  compact: boolean
  onFillExample?: () => void
}

export function EmptyState({ compact, onFillExample }: Props) {
  return (
    <section aria-labelledby="empty-title" className="space-y-2 px-4 pb-3">
      <h2 id="empty-title" className={compact ? 'sr-only' : 'text-heading font-semibold text-balance'}>
        Which route has the least weather exposure?
      </h2>
      <p className="text-body text-ink-2">
        {compact
          ? 'Plans three truck routes and recommends the one with the least weather exposure.'
          : 'RouteCast plans three truck routes, forecasts the weather at each checkpoint for the hour you reach it, and recommends the route with the least exposure to High, Severe and No Travel conditions.'}
      </p>
      {onFillExample ? (
        <Button variant="quiet" className="-ml-3 text-small" onPress={onFillExample}>
          Fill an example trip
        </Button>
      ) : null}
    </section>
  )
}
