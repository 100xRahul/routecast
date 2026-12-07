import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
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

import { Button } from '../../components/ui/Button'
import { ERROR, HELP, LABEL } from '../../components/ui/field'
import { formatZoneName } from '../../lib/time'
import {
  currentLocalText,
  type DepartureValue,
  departureWindow,
  toDepartureValue,
  toLocalText,
} from './departure'

interface Props {
  value: string
  timeZone: string | undefined
  hasOrigin: boolean
  onChange: (local: string) => void
  error?: string
  wantsFocus: boolean
  onFocused: () => void
}

const WINDOW_TEXT = 'Allowed from 1 hour ago to 7 days ahead.'
const SHORTCUTS = [
  { label: 'Now', name: 'Set departure to now', hours: 0 },
  { label: '+1 h', name: 'Set departure +1 h later', hours: 1 },
]

function helperText(zoneName: string | null, focused: boolean, hasOrigin: boolean): string {
  if (zoneName) {
    return `Wall-clock time at the origin: ${zoneName}.${focused ? ` ${WINDOW_TEXT}` : ''}`
  }
  return `${hasOrigin ? '' : 'Choose an origin first. '}Departure uses the origin's local time.`
}

export function DepartureField({
  value,
  timeZone,
  hasOrigin,
  onChange,
  error,
  wantsFocus,
  onFocused,
}: Props) {
  const root = useRef<HTMLDivElement>(null)
  const [focused, setFocused] = useState(false)
  const picked = toDepartureValue(value, timeZone)
  const window = timeZone ? departureWindow(timeZone) : null
  const zoneName =
    timeZone && picked && 'offset' in picked ? formatZoneName(timeZone, picked.toDate().getTime()) : null
  const helper = helperText(zoneName, focused, hasOrigin)

  useEffect(() => {
    if (wantsFocus) {
      root.current?.querySelector<HTMLElement>('[role="spinbutton"]')?.focus()
      onFocused()
    }
  }, [wantsFocus, onFocused])

  return (
    <div
      data-field="departure_local"
      className="relative"
      onFocus={() => {
        setFocused(true)
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocused(false)
        }
      }}
    >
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
        isDisabled={!timeZone}
      >
        {/* The shortcuts fill the label row's right end: the row is as tall as they are and leaves their width free. */}
        <Label className={`${LABEL} pr-24 leading-7`}>Departure time at origin</Label>
        <Group className="flex min-h-11 items-center rounded-control border border-control bg-surface py-0.5 pr-1 pl-3 max-lg:py-0 pointer-coarse:py-0 focus-within:border-focus focus-within:outline-2 focus-within:outline-focus invalid:border-danger">
          <DateInput className="flex min-w-0 flex-1 flex-wrap items-center text-body">
            {(segment) => (
              <DateSegment
                segment={segment}
                className="flex min-h-6 min-w-6 items-center justify-center rounded-[3px] px-0.5 text-ink outline-none focused:bg-focus focused:text-on-inverse placeholder-shown:text-ink-3 max-lg:-my-px max-lg:min-h-11 pointer-coarse:-my-px pointer-coarse:min-h-11 data-[type=literal]:m-0 data-[type=literal]:min-h-0 data-[type=literal]:min-w-0 data-[type=literal]:px-0 data-[type=timeZoneName]:ml-1 data-[type=timeZoneName]:text-ink-2"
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
          <FieldError data-field-error className={ERROR}>
            {error}
          </FieldError>
        ) : (
          <Text slot="description" className={HELP}>
            {helper}
          </Text>
        )}
        <span role="status" className="sr-only">
          {zoneName ? `Departure time is in ${zoneName}.` : ''}
        </span>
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
      {timeZone ? (
        // Outside the picker, whose button context would rename these "Calendar" and give them its ids.
        <div className="absolute top-0 right-0 flex gap-1">
          {SHORTCUTS.map((shortcut) => (
            <Button
              key={shortcut.label}
              variant="secondary"
              aria-label={shortcut.name}
              size="sm"
              onPress={() => {
                onChange(currentLocalText(timeZone, shortcut.hours))
              }}
            >
              {shortcut.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
