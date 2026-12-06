import { Monitor, Moon, Sun } from 'lucide-react'
import { ToggleButton, ToggleButtonGroup } from 'react-aria-components'

import { type ThemePreference, useThemePreference } from '../lib/theme'

const OPTIONS = [
  { id: 'system', label: 'Match system theme', Icon: Monitor },
  { id: 'light', label: 'Light theme', Icon: Sun },
  { id: 'dark', label: 'Dark theme', Icon: Moon },
] as const satisfies readonly { id: ThemePreference; label: string; Icon: typeof Sun }[]

export function ThemeToggle() {
  const [preference, setPreference] = useThemePreference()
  return (
    <ToggleButtonGroup
      aria-label="Theme"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[preference]}
      onSelectionChange={(keys) => {
        const [next] = keys
        if (next === 'system' || next === 'light' || next === 'dark') {
          setPreference(next)
        }
      }}
      className="flex rounded-control border border-line p-0.5"
    >
      {OPTIONS.map(({ id, label, Icon }) => (
        <ToggleButton
          key={id}
          id={id}
          aria-label={label}
          className="flex size-7 items-center justify-center rounded-[4px] text-ink-3 outline-offset-1 hover:text-ink selected:bg-selected selected:text-ink"
        >
          <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}
