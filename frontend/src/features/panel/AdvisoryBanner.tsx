import { OctagonAlert, TriangleAlert } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'

import type { Advisory } from '../../api/types'
import { InfoPopover } from '../../components/ui/InfoPopover'
import { riskVar } from '../../lib/risk'

interface Props {
  advisory: Advisory
  message: string
  /** The departure action, where the layout does not already pin it beside the answer. */
  action?: ReactNode
}

function styleFor(advisory: Advisory): CSSProperties {
  const color = riskVar(advisory)
  const noTravel = advisory === 'no_travel'
  return {
    backgroundColor: `color-mix(in srgb, ${color} ${noTravel ? 16 : 9}%, var(--surface))`,
    border: `${noTravel ? '2px dashed' : '1px solid'} ${color}`,
  }
}

/** The API's advisory beside the notes that qualify it; the notes stay one tap away instead of doubling the banner. */
export function AdvisoryBanner({ advisory, message, action }: Props) {
  const Icon = advisory === 'no_travel' ? OctagonAlert : TriangleAlert
  return (
    <div className="rounded-control p-2 lg:px-3 lg:py-2" style={styleFor(advisory)}>
      <div className="flex items-start gap-2">
        <Icon size={16} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-small lg:text-body">{message}</p>
          {action ? <div>{action}</div> : null}
        </div>
        <InfoPopover label="About this advisory">
          <div className="space-y-2">
            {advisory === 'no_travel' ? (
              <p>No Travel is modelled weather risk, not a legal prohibition or official closure.</p>
            ) : null}
            <p>Scrubbing inspects this plan. It never changes departure.</p>
          </div>
        </InfoPopover>
      </div>
    </div>
  )
}
