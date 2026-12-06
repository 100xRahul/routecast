import { FieldError, Input, Label, NumberField, Text } from 'react-aria-components'

import { ERROR, HELP, INPUT, LABEL } from '../../components/ui/field'
import { loadRuleSentence, loadRulesFor } from '../../lib/rules'
import { MAX_LOAD_LB } from './validation'

interface Props {
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

export function WeightField({ value, onChange, error }: Props) {
  const rules = value === null ? [] : loadRulesFor(value)
  return (
    <NumberField
      value={value ?? Number.NaN}
      onChange={(next) => {
        onChange(Number.isNaN(next) ? null : next)
      }}
      formatOptions={{ maximumFractionDigits: 0 }}
      isInvalid={Boolean(error)}
    >
      <Label className={LABEL}>Cargo weight (lb)</Label>
      <Input className={`${INPUT} tabular-nums`} placeholder="42,000" />
      {error ? (
        <FieldError className={ERROR}>{error}</FieldError>
      ) : (
        <Text slot="description" className={HELP}>
          {`Cargo only, not gross vehicle weight. 1 to ${MAX_LOAD_LB.toLocaleString('en-US')} lb.`}
        </Text>
      )}
      {rules.map((rule) => (
        <p key={rule.aboveLb} className="mt-1 text-small text-ink">
          {loadRuleSentence(rule)}
        </p>
      ))}
    </NumberField>
  )
}
