import { Link } from 'lucide-react'
import { useState } from 'react'

import type { PlanInputs, PlanRequest } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { Tip } from '../../components/ui/Tip'
import { formatInt } from '../../lib/format'
import { shortPlace } from '../../lib/place'
import { formatTimeOfDay, formatWhen } from '../../lib/time'
import { encodePlanRequest } from '../../lib/urlState'

interface Props {
  inputs: PlanInputs
  /** Phones show the generation time here, because the forecast basis strip sits at the end of the sheet. */
  generatedAt: string | null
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
    const link = `${window.location.origin}${window.location.pathname}?${encodePlanRequest(shareRequest, inputs.origin.timezone)}`
    void navigator.clipboard.writeText(link).then(() => {
      setCopied(true)
      setTimeout(() => {
        setCopied(false)
      }, 2000)
    })
  }

  return (
    <div className="px-4 pb-1.5">
      <div className="group flex flex-wrap items-center justify-between gap-x-2">
        {/* Two lines keep the answer high on a short screen. The text stays whole in the DOM, a keyboard user on
            the buttons beside it gets all of it, and the Edit form holds the full names. */}
        <p
          title={`${inputs.origin.label} to ${inputs.destination.label}`}
          className="line-clamp-2 min-w-0 basis-40 flex-1 text-body font-semibold break-words group-has-focus-visible:line-clamp-none lg:text-title"
        >
          {shortPlace(inputs.origin.label)} to {shortPlace(inputs.destination.label)}
        </p>
        <div className="flex shrink-0 items-center gap-1">
          <Tip label={copied ? 'Link copied' : 'Copy link to this trip'}>
            <Button
              variant="quiet"
              size="icon"
              className="lg:size-9 lg:pointer-coarse:size-11"
              aria-label="Copy link to this trip"
              onPress={copy}
            >
              <Link size={16} strokeWidth={1.5} aria-hidden="true" />
            </Button>
          </Tip>
          <Button aria-expanded={editing} onPress={onToggleEdit}>
            {editing ? 'Done' : 'Edit'}
          </Button>
        </div>
      </div>
      <p className={generatedAt ? 'text-caption text-ink-2' : 'text-small text-ink-2'}>
        Leaves {when}, {formatInt(inputs.load_weight_lb)} lb
        {generatedAt ? (
          <span className="max-sm:hidden">
            , generated {formatTimeOfDay(Date.parse(generatedAt), inputs.origin.timezone)}
          </span>
        ) : (
          ' cargo'
        )}
      </p>
    </div>
  )
}
