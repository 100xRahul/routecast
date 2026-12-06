import { ChevronDown } from 'lucide-react'
import { Dialog, DialogTrigger, Popover, RadioButton, RadioField, RadioGroup } from 'react-aria-components'

import { Button } from '../../components/ui/Button'
import { Segmented } from '../../components/ui/Segmented'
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
  compact: boolean
}

const layerName = (mode: HeatmapModeConfig, loadWeightLb: number, short: boolean) =>
  mode.id === 'risk' && !short ? `Risk for ${formatInt(loadWeightLb)} lb` : mode.label

export function LayerControl({
  mode,
  modes,
  loadWeightLb,
  onModeChange,
  visible,
  onVisibleChange,
  disabled,
  compact,
}: Props) {
  if (!compact) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Segmented
          compact
          label="Heatmap layer"
          options={modes.map((m) => ({ value: m.id, label: layerName(m, loadWeightLb, false) }))}
          value={mode.id}
          onChange={onModeChange}
          isDisabled={disabled}
        />
        <Toggle compact isSelected={visible} onChange={onVisibleChange}>
          Show heatmap
        </Toggle>
      </div>
    )
  }
  return (
    <DialogTrigger>
      <Button className="h-11 shrink-0 gap-1 px-1.5 text-small" isDisabled={disabled}>
        Layer: {mode.label}
        <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
      </Button>
      <Popover
        placement="top end"
        className="w-64 rounded-float border border-line bg-surface p-2 text-body text-ink shadow-float"
      >
        <Dialog className="space-y-1 outline-none" aria-label="Heatmap layer">
          <RadioGroup
            aria-label="Heatmap layer"
            value={mode.id}
            onChange={(value) => {
              const next = modes.find((m) => m.id === value)
              if (next) {
                onModeChange(next.id)
              }
            }}
          >
            {modes.map((m) => (
              <RadioField key={m.id} value={m.id}>
                <RadioButton className="group flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 hovered:bg-hover">
                  <span className="flex size-4 items-center justify-center rounded-full border border-control group-data-[selected]:border-ink">
                    <span className="size-2 rounded-full bg-ink opacity-0 group-data-[selected]:opacity-100" />
                  </span>
                  {layerName(m, loadWeightLb, false)}
                </RadioButton>
              </RadioField>
            ))}
          </RadioGroup>
          <Toggle
            compact
            className="min-h-11 px-2 [&>div]:w-full"
            isSelected={visible}
            onChange={onVisibleChange}
          >
            Show heatmap
          </Toggle>
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}
