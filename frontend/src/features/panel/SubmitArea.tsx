import clsx from 'clsx'

import { Button } from '../../components/ui/Button'
import { PARKED_NOTE, TRIP_FORM_ID } from '../trip-form/form'
import { PlanningStatus } from './PlanningStatus'

interface Props {
  /** A request is running: its status and Cancel take the place of Plan routes. */
  busy: boolean
  /** The last request was cancelled; the line stays until the next submit. */
  cancelled: boolean
  onCancel: () => void
  /** The phone's sticky bar centres its note; the form's own copy reads as a form note. */
  bar: boolean
}

/**
 * The one place the user looks after pressing Plan routes: the button, then while a request runs its status with
 * Cancel, then after a cancel the confirmation above the button.
 */
export function SubmitArea({ busy, cancelled, onCancel, bar }: Props) {
  if (busy) {
    return <PlanningStatus onCancel={onCancel} />
  }
  return (
    <div>
      {cancelled ? <p className="mb-2 text-body text-ink-2">Planning cancelled</p> : null}
      <Button type="submit" form={TRIP_FORM_ID} variant="primary" size="lg" className="w-full">
        Plan routes
      </Button>
      <p className={clsx('text-ink-2', bar ? 'mt-1.5 text-center text-caption' : 'mt-2 text-small')}>
        {PARKED_NOTE}
      </p>
    </div>
  )
}
