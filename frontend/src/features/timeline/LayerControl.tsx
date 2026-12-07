import { ChevronDown } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Dialog, DialogTrigger, Popover, RadioButton, RadioField, RadioGroup } from 'react-aria-components'

import { Button } from '../../components/ui/Button'
import { MoreBelow } from '../../components/ui/MoreBelow'
import { Toggle } from '../../components/ui/Toggle'
import { formatInt } from '../../lib/format'
import type { HeatmapMode, HeatmapModeConfig } from '../heatmap/ramps'

interface Props {
  mode: HeatmapModeConfig
  modes: readonly HeatmapModeConfig[]
  loadWeightLb: number
  onModeChange: (mode: HeatmapMode) => void
  visible: boolean
  onVisibleChange: (visible: boolean) => void
  disabled: boolean
  /** Two lines, "Layer" over the choice, for the phone row where width is short. */
  stacked: boolean
  /** The heatmap switch lives in the menu when the row has no room for it beside the button. */
  withToggle: boolean
  /** What a short viewport moves out of the dock into this menu: the legend first, above the layers. */
  legend?: ReactNode
  /** And the frame data, after the layers. */
  extra?: ReactNode
}

const layerName = (mode: HeatmapModeConfig, loadWeightLb: number) =>
  mode.id === 'risk' ? `Risk for ${formatInt(loadWeightLb)} lb` : mode.label

export function LayerControl({
  mode,
  modes,
  loadWeightLb,
  onModeChange,
  visible,
  onVisibleChange,
  disabled,
  stacked,
  withToggle,
  legend,
  extra,
}: Props) {
  const [open, setOpen] = useState(false)
  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      <Button
        size={stacked ? 'stack' : 'md'}
        className={stacked ? undefined : 'h-9 shrink-0 gap-1 px-2 text-small'}
        isDisabled={disabled}
      >
        {stacked ? (
          <>
            <span className="text-caption font-normal text-ink-2">Layer</span>
            <span className="flex items-center gap-0.5">
              {mode.label}
              <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
            </span>
          </>
        ) : (
          <>
            Layer: {mode.label}
            <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
          </>
        )}
      </Button>
      <Popover
        placement="top start"
        className="w-64 max-w-[calc(100vw-24px)] overflow-auto rounded-float border border-line bg-surface p-2 text-body text-ink shadow-float"
      >
        <Dialog className="space-y-1 outline-none" aria-label="Heatmap layer">
          {legend ? <div className="border-b border-line px-2 pb-3">{legend}</div> : null}
          <RadioGroup
            aria-label="Heatmap layer"
            value={mode.id}
            onChange={(value) => {
              const next = modes.find((m) => m.id === value)
              if (next) {
                onModeChange(next.id)
                // A single choice is done once made; closing returns focus to the button, not to the page.
                setOpen(false)
              }
            }}
          >
            {modes.map((m) => (
              <RadioField key={m.id} value={m.id}>
                <RadioButton className="group flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 hovered:bg-hover">
                  <span className="flex size-4 items-center justify-center rounded-full border border-control group-data-[selected]:border-ink">
                    <span className="size-2 rounded-full bg-ink opacity-0 group-data-[selected]:opacity-100" />
                  </span>
                  {layerName(m, loadWeightLb)}
                </RadioButton>
              </RadioField>
            ))}
          </RadioGroup>
          {withToggle ? (
            <Toggle
              compact
              className="min-h-11 px-2 [&>div]:w-full"
              isSelected={visible}
              onChange={onVisibleChange}
            >
              Show heatmap
            </Toggle>
          ) : null}
          {extra ? <div className="border-t border-line px-2 pt-3 pb-1">{extra}</div> : null}
          <MoreBelow size="h-8 -mt-8" />
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}
