import { X } from 'lucide-react'
import { Dialog, DialogTrigger, Heading, Modal, ModalOverlay } from 'react-aria-components'

import { useRules } from '../../api/hooks'
import type { RiskCondition, RiskLevel, RulesResponse } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { RiskLabel } from '../../components/ui/RiskLabel'
import { appliedLoadRules, bandText, loadRuleSentence } from '../../lib/rules'

const CONDITIONS: { id: RiskCondition; name: string }[] = [
  { id: 'wind', name: 'Sustained wind' },
  { id: 'rain', name: 'Rain' },
  { id: 'snow', name: 'Snowfall rate' },
]

function cell(rules: RulesResponse, condition: RiskCondition, level: RiskLevel) {
  const band = rules.conditions[condition].bands.find((candidate) => candidate.level === level)
  if (!band) {
    return <span className="text-ink-3">None</span>
  }
  return (
    <>
      {bandText(band, condition)}
      {band.load_rule ? <span className="block text-ink-2">Load rule</span> : null}
    </>
  )
}

function Table({ rules }: { rules: RulesResponse }) {
  return (
    <table className="w-full text-small">
      <caption className="sr-only">Thresholds for each risk level</caption>
      <thead>
        <tr className="text-left text-ink-2">
          <th scope="col" className="py-1 font-medium">
            Level
          </th>
          {CONDITIONS.map(({ id, name }) => (
            <th key={id} scope="col" className="py-1 pr-2 font-medium">
              {name} ({rules.conditions[id].unit})
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rules.levels.map((level) => (
          <tr key={level} className="border-t border-line align-top">
            <th scope="row" className="py-1.5 pr-2 text-left font-normal">
              <RiskLabel level={level} />
            </th>
            {CONDITIONS.map(({ id }) => (
              <td key={id} className="py-1.5 pr-2 tabular-nums">
                {cell(rules, id, level)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function ScoringDialog({ loadWeightLb }: { loadWeightLb: number | null }) {
  const { data: rules, isError } = useRules(loadWeightLb)
  const applied = rules ? appliedLoadRules(rules) : []
  return (
    <DialogTrigger>
      <Button variant="secondary">How risk is scored</Button>
      <ModalOverlay
        isDismissable
        className="fixed inset-0 z-[10000] flex items-end justify-center bg-[var(--map-scrim)] sm:items-center"
      >
        <Modal className="max-h-[90dvh] w-full overflow-auto rounded-t-float border border-line bg-surface shadow-float outline-none sm:max-w-xl sm:rounded-float">
          <Dialog className="space-y-4 p-5 outline-none" aria-label="How risk is scored">
            {({ close }) => (
              <>
                <div className="flex items-start justify-between gap-4">
                  <Heading slot="title" className="text-heading font-semibold">
                    How risk is scored
                  </Heading>
                  <Button
                    variant="quiet"
                    aria-label="Close"
                    className="size-11 shrink-0 px-0"
                    onPress={close}
                  >
                    <X size={16} strokeWidth={1.5} aria-hidden="true" />
                  </Button>
                </div>
                <p>
                  Each checkpoint takes the highest level of wind, rain and snow forecast for the hour you
                  reach it. Wind is the sustained speed; gusts are shown for context only.
                </p>
                {rules ? <Table rules={rules} /> : null}
                {isError ? <p role="alert">The scoring table could not be loaded. Try again later.</p> : null}
                {applied.length ? (
                  <div className="space-y-1">
                    <p className="font-medium">Load rules for this cargo</p>
                    <ul className="space-y-0.5 text-small">
                      {applied.map((rule) => (
                        <li key={rule.cargo_above_lb}>{loadRuleSentence(rule)}</li>
                      ))}
                    </ul>
                    <p className="text-small text-ink-2">
                      Weight limits apply to cargo weight, not gross vehicle weight.
                    </p>
                  </div>
                ) : null}
                <p className="text-small text-ink-2">
                  Routes are ranked by No Travel miles, then Severe miles, then High miles, then average risk,
                  then trip time. No Travel is modelled weather risk, not a legal prohibition or official
                  closure.
                </p>
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  )
}
