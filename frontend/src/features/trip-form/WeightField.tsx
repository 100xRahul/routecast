import { useState } from 'react'
import { FieldError, Input, Label, NumberField, Text } from 'react-aria-components'

import { useRules } from '../../api/hooks'
import { ERROR, HELP, INPUT, LABEL } from '../../components/ui/field'
import { appliedLoadRules, loadRuleSentence } from '../../lib/rules'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { MAX_LOAD_LB } from './validation'

const RULES_DEBOUNCE_MS = 300

interface Props {
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

export function WeightField({ value, onChange, error }: Props) {
  const valid = value !== null && Number.isInteger(value) && value >= 1 && value <= MAX_LOAD_LB
  const settled = useDebouncedValue(valid ? value : null, RULES_DEBOUNCE_MS)
  const { data } = useRules(settled)
  const rules = data && valid && data.load_weight_lb === value ? appliedLoadRules(data) : []
  const [focused, setFocused] = useState(false)
  return (
    <NumberField
      value={value ?? Number.NaN}
      onChange={(next) => {
        onChange(Number.isNaN(next) ? null : next)
      }}
      formatOptions={{ maximumFractionDigits: 0 }}
      isInvalid={Boolean(error)}
      onFocus={() => {
        setFocused(true)
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocused(false)
        }
      }}
    >
      <Label className={LABEL}>Cargo weight (lb)</Label>
      <Input className={`${INPUT} tabular-nums`} placeholder="For example 42,000" />
      {error ? (
        <FieldError data-field-error className={ERROR}>
          {error}
        </FieldError>
      ) : (
        <Text slot="description" className={HELP}>
          {`Cargo only, not gross vehicle weight.${focused ? ` 1 to ${MAX_LOAD_LB.toLocaleString('en-US')} lb.` : ''}`}
        </Text>
      )}
      {rules.map((rule) => (
        <p key={rule.cargo_above_lb} className="mt-1 text-small text-ink">
          {loadRuleSentence(rule)}
        </p>
      ))}
    </NumberField>
  )
}
