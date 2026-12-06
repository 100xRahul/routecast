import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef } from 'react'
import {
  Button as AriaButton,
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  DateInput,
  DatePicker,
  DateSegment,
  Dialog,
  FieldError,
  Group,
  Heading,
  Label,
  Popover,
  Text,
} from 'react-aria-components'

import { ERROR, HELP, LABEL } from '../../components/ui/field'
import { formatZoneName } from '../../lib/time'
import { type DepartureValue, departureWindow, toDepartureValue, toLocalText } from './departure'

interface Props {
  value: string
  timeZone: string | undefined
  onChange: (local: string) => void
  error?: string
  wantsFocus: boolean
  onFocused: () => void
}

const WINDOW_TEXT = 'Allowed from 1 hour ago to 7 days ahead.'

export function DepartureField({ value, timeZone, onChange, error, wantsFocus, onFocused }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const picked = toDepartureValue(value, timeZone)
  const window = timeZone ? departureWindow(timeZone) : null

  useEffect(() => {
    if (wantsFocus) {
      root.current?.querySelector<HTMLElement>('[role="spinbutton"]')?.focus()
      onFocused()
    }
  }, [wantsFocus, onFocused])

  return (
    <DatePicker
      ref={root}
      value={picked}
      onChange={(next: DepartureValue | null) => {
        if (next) {
          onChange(toLocalText(next))
        }
      }}
      granularity="minute"
      hourCycle={12}
      minValue={window?.min}
      maxValue={window?.max}
      isInvalid={Boolean(error)}
      shouldCloseOnSelect={false}
    >
      <Label className={LABEL}>Departure time at origin</Label>
      <Group className="flex h-11 items-center rounded-control border border-control bg-surface pr-1 pl-3 focus-within:border-focus focus-within:outline-2 focus-within:outline-focus invalid:border-danger">
        <DateInput className="flex flex-1 items-center text-body">
          {(segment) => (
            <DateSegment
              segment={segment}
              className="rounded-[3px] px-0.5 text-ink outline-none focused:bg-focus focused:text-on-inverse placeholder-shown:text-ink-3 data-[type=literal]:px-0 data-[type=timeZoneName]:ml-1 data-[type=timeZoneName]:text-ink-2"
            />
          )}
        </DateInput>
        <AriaButton
          aria-label="Open calendar"
          className="flex size-9 items-center justify-center rounded-control text-ink-2 hovered:bg-hover hovered:text-ink"
        >
          <CalendarIcon size={16} strokeWidth={1.5} aria-hidden="true" />
        </AriaButton>
      </Group>
      {error ? (
        <FieldError className={ERROR}>{error}</FieldError>
      ) : (
        <Text slot="description" className={HELP}>
          {timeZone && picked && 'offset' in picked
            ? `Wall-clock time at the origin: ${formatZoneName(timeZone, picked.toDate().getTime())}. ${WINDOW_TEXT}`
            : `Wall-clock time at the origin. Choose an origin to see its time zone. ${WINDOW_TEXT}`}
        </Text>
      )}
      <Popover className="rounded-float border border-line bg-surface p-3 shadow-float">
        <Dialog className="outline-none">
          <Calendar className="w-64">
            <header className="mb-2 flex items-center justify-between">
              <AriaButton
                slot="previous"
                aria-label="Previous month"
                className="flex size-9 items-center justify-center rounded-control hovered:bg-hover"
              >
                <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
              </AriaButton>
              <Heading className="text-body font-semibold" />
              <AriaButton
                slot="next"
                aria-label="Next month"
                className="flex size-9 items-center justify-center rounded-control hovered:bg-hover"
              >
                <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </AriaButton>
            </header>
            <CalendarGrid className="w-full border-separate border-spacing-0.5">
              <CalendarGridHeader>
                {(day) => (
                  <CalendarHeaderCell className="pb-1 text-caption font-medium text-ink-3">
                    {day}
                  </CalendarHeaderCell>
                )}
              </CalendarGridHeader>
              <CalendarGridBody>
                {(date) => (
                  <CalendarCell
                    date={date}
                    className="flex size-8 items-center justify-center rounded-control text-body outline-none hovered:bg-hover selected:bg-inverse selected:text-on-inverse unavailable:text-ink-3 unavailable:opacity-40 data-[outside-month]:hidden focus-ring:outline-2 focus-ring:outline-focus"
                  />
                )}
              </CalendarGridBody>
            </CalendarGrid>
          </Calendar>
        </Dialog>
      </Popover>
    </DatePicker>
  )
}
