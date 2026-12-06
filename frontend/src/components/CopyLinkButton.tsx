import { useState } from 'react'

import { toPlanRequest, type TripFormValues } from '../features/trip-form/validation'
import { encodePlanRequest } from '../lib/urlState'

export function CopyLinkButton({ values }: { values: TripFormValues }) {
  const [copied, setCopied] = useState(false)
  const request = toPlanRequest(values)
  return (
    <button
      type="button"
      disabled={!request}
      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none disabled:opacity-50"
      onClick={() => {
        if (!request) {
          return
        }
        const link = `${window.location.origin}${window.location.pathname}?${encodePlanRequest(request)}`
        void navigator.clipboard.writeText(link).then(() => {
          setCopied(true)
          setTimeout(() => {
            setCopied(false)
          }, 2000)
        })
      }}
    >
      {copied ? 'Link copied' : 'Copy link'}
    </button>
  )
}
