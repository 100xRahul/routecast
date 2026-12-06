import { Link } from 'lucide-react'
import { useState } from 'react'

import type { PlanInputs, PlanRequest } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { Tip } from '../../components/ui/Tip'
import { formatInt } from '../../lib/format'
import { shortPlace } from '../../lib/place'
import { formatWhen } from '../../lib/time'
import { encodePlanRequest } from '../../lib/urlState'

interface Props {
  inputs: PlanInputs
  generatedAt: string
  editing: boolean
  onToggleEdit: () => void
  shareRequest: PlanRequest | null
}

export function TripSummary({ inputs, generatedAt, editing, onToggleEdit, shareRequest }: Props) {
  const [copied, setCopied] = useState(false)
  const when = formatWhen(inputs.departure_utc, inputs.origin.timezone)

  const copy = () => {
    if (!shareRequest) {
      return
    }
    const link = `${window.location.origin}${window.location.pathname}?${encodePlanRequest(shareRequest)}`
    void navigator.clipboard.writeText(link).then(() => {
      setCopied(true)
      setTimeout(() => {
        setCopied(false)
      }, 2000)
    })
  }

  return (
    <div className="flex items-start justify-between gap-2 px-4 py-3">
      <div className="min-w-0">
        <p className="truncate text-title font-semibold">
          {shortPlace(inputs.origin.label)} to {shortPlace(inputs.destination.label)}
        </p>
        <p className="text-body text-ink-2">
          Leaves {when} with {formatInt(inputs.load_weight_lb)} lb cargo
        </p>
        <p className="text-caption text-ink-3">
          Forecast generated {formatWhen(generatedAt, inputs.origin.timezone)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Tip label={copied ? 'Link copied' : 'Copy link to this trip'}>
          <Button variant="quiet" aria-label="Copy link to this trip" className="size-9 px-0" onPress={copy}>
            <Link size={16} strokeWidth={1.5} aria-hidden="true" />
          </Button>
        </Tip>
        <Button aria-expanded={editing} onPress={onToggleEdit}>
          {editing ? 'Done' : 'Edit'}
        </Button>
      </div>
    </div>
  )
}
