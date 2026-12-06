import { X } from 'lucide-react'
import { Dialog, DialogTrigger, Heading, Modal, ModalOverlay } from 'react-aria-components'

import { Button } from '../../components/ui/Button'
import { RiskLabel } from '../../components/ui/RiskLabel'
import { LOAD_RULES, loadRuleSentence, THRESHOLD_ROWS } from '../../lib/rules'

export function ScoringDialog() {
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
                  <Button variant="quiet" aria-label="Close" className="size-9 shrink-0 px-0" onPress={close}>
                    <X size={16} strokeWidth={1.5} aria-hidden="true" />
                  </Button>
                </div>
                <p>
                  Each checkpoint takes the highest level of wind, rain and snow forecast for the hour you
                  reach it. Wind is the sustained speed; gusts are shown for context only.
                </p>
                <table className="w-full text-small">
                  <caption className="sr-only">Thresholds for each risk level</caption>
                  <thead>
                    <tr className="text-left text-ink-2">
                      <th scope="col" className="py-1 font-medium">
                        Level
                      </th>
                      <th scope="col" className="py-1 font-medium">
                        Wind (mph)
                      </th>
                      <th scope="col" className="py-1 font-medium">
                        Rain (in/hr)
                      </th>
                      <th scope="col" className="py-1 font-medium">
                        Snow (in/hr)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {THRESHOLD_ROWS.map((row) => (
                      <tr key={row.level} className="border-t border-line">
                        <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                          <RiskLabel level={row.level} />
                        </th>
                        <td className="py-1.5 pr-2 tabular-nums">{row.wind}</td>
                        <td className="py-1.5 pr-2 tabular-nums">{row.rain}</td>
                        <td className="py-1.5 tabular-nums">{row.snow}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="space-y-1">
                  <p className="font-medium">Load rules for wind</p>
                  <ul className="space-y-0.5 text-small">
                    {LOAD_RULES.map((rule) => (
                      <li key={rule.aboveLb}>{loadRuleSentence(rule)}</li>
                    ))}
                    <li>Wind of 55 mph or more is No Travel for any load.</li>
                  </ul>
                  <p className="text-small text-ink-2">
                    Weight limits apply to cargo weight, not gross vehicle weight.
                  </p>
                </div>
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
