import clsx from 'clsx'
import { useState } from 'react'
import {
  ComboBox,
  FieldError,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Text,
} from 'react-aria-components'

import type { GeocodeResult } from '../../api/types'
import { ERROR, INPUT, LABEL } from '../../components/ui/field'
import { readRecentPlaces, rememberPlace } from './recentPlaces'
import { MIN_QUERY_LENGTH, usePlaceSearch } from './usePlaceSearch'
import type { Place } from './validation'

interface Props {
  label: string
  kind: 'origin' | 'destination'
  value: Place | null
  onChange: (place: Place | null) => void
  error?: string
  hint?: string
  /** Focus moved here to show an error: the list stays shut until the user types or presses a key, so the error stays readable. */
  quiet: boolean
  onEdit: () => void
}

type Option = Place & { id: string; name?: string }

const toOption = (place: Place | GeocodeResult): Option => ({ ...place, id: place.label })

function secondaryText(option: Option): string {
  const { name } = option
  return name && option.label.startsWith(name) ? option.label.slice(name.length).replace(/^,\s*/, '') : ''
}

function RailMark({ kind }: { kind: Props['kind'] }) {
  return (
    <span aria-hidden="true" className="relative block">
      {kind === 'origin' ? (
        <>
          <i className="absolute top-[2.3125rem] left-4 size-3 rounded-full border-[3px] border-ink bg-surface" />
          <i className="absolute top-[3.25rem] -bottom-[4.5rem] left-[1.3125rem] border-l-2 border-dotted border-control" />
        </>
      ) : (
        <i className="absolute top-[2.125rem] left-[0.9375rem] block size-3.5 rounded-t-full rounded-br-full bg-ink [transform:rotate(45deg)_scale(0.85)]" />
      )}
    </span>
  )
}

export function PlaceField({ label, kind, value, onChange, error, hint, quiet, onEdit }: Props) {
  const [draft, setDraft] = useState('')
  const [focused, setFocused] = useState(false)
  const search = usePlaceSearch(draft)
  const options = (search.searching ? search.results : readRecentPlaces()).map(toOption)

  let emptyText = 'No places match. Try a city and state.'
  if (!search.searching) {
    emptyText = `Type at least ${MIN_QUERY_LENGTH.toString()} letters to search the United States.`
  } else if (search.waiting) {
    emptyText = 'Searching places'
  } else if (search.error) {
    emptyText = search.error
  }

  return (
    <div
      data-field={kind}
      className="grid grid-cols-[2.75rem_1fr] gap-x-2"
      onFocus={() => {
        setFocused(true)
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocused(false)
        }
      }}
    >
      <RailMark kind={kind} />
      <ComboBox
        items={options}
        inputValue={value ? value.label : draft}
        onInputChange={(text) => {
          onEdit()
          setDraft(text)
          if (value) {
            onChange(null)
          }
        }}
        value={value ? value.label : null}
        onChange={(key) => {
          const chosen = options.find((option) => option.id === key)
          if (chosen) {
            const place: Place = {
              label: chosen.label,
              lat: chosen.lat,
              lon: chosen.lon,
              timezone: chosen.timezone,
            }
            onChange(place)
            rememberPlace(place)
            setDraft('')
          }
        }}
        menuTrigger={quiet ? 'manual' : 'focus'}
        onBlur={onEdit}
        onKeyDown={onEdit}
        allowsEmptyCollection
        isInvalid={Boolean(error)}
        className="min-w-0"
      >
        <Label className={LABEL}>{label}</Label>
        <Input
          className={INPUT}
          placeholder="City or address in the US"
          autoComplete="off"
          autoCapitalize="words"
        />
        {error ? (
          <FieldError data-field-error className={ERROR}>
            {error}
          </FieldError>
        ) : null}
        {hint && focused && !error ? (
          <Text slot="description" className="mt-1 block text-small text-ink-3">
            {hint}
          </Text>
        ) : null}
        <Popover className="w-(--trigger-width) overflow-auto rounded-float border border-line bg-surface shadow-float">
          <ListBox
            className="max-h-72 p-1 outline-none"
            renderEmptyState={() => (
              <Text
                slot="description"
                className={clsx('block px-3 py-2 text-small text-ink-2')}
                role="status"
              >
                {emptyText}
              </Text>
            )}
          >
            {(option: Option) => (
              <ListBoxItem
                id={option.id}
                textValue={option.label}
                className="cursor-pointer rounded-control px-3 py-2 outline-none focused:bg-hover"
              >
                <span className="block text-body font-medium text-ink">{option.name ?? option.label}</span>
                {secondaryText(option) ? (
                  <span className="block text-small text-ink-2">{secondaryText(option)}</span>
                ) : null}
              </ListBoxItem>
            )}
          </ListBox>
        </Popover>
      </ComboBox>
    </div>
  )
}
