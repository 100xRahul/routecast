import { Check, ChevronDown } from 'lucide-react'
import { Button, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components'

import { type ThemePreference, useThemePreference } from '../lib/theme'

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

export function ThemeMenu() {
  const [preference, setPreference] = useThemePreference()
  const current = OPTIONS.find((option) => option.value === preference)
  return (
    <MenuTrigger>
      <Button className="inline-flex h-11 items-center gap-1.5 rounded-control px-2 text-small text-ink-2 hovered:bg-hover lg:h-9">
        Theme
        <span className="font-medium text-ink">{current?.label}</span>
        <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
      </Button>
      <Popover
        placement="bottom end"
        className="min-w-36 rounded-float border border-line bg-surface p-1 shadow-float"
      >
        <Menu
          aria-label="Theme"
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[preference]}
          onSelectionChange={(keys) => {
            const [key] = keys
            const match = OPTIONS.find((option) => option.value === key)
            if (match) {
              setPreference(match.value)
            }
          }}
          className="outline-none"
        >
          {OPTIONS.map((option) => (
            <MenuItem
              key={option.value}
              id={option.value}
              className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-control px-3 text-body text-ink outline-none hovered:bg-hover focus-visible:bg-hover lg:min-h-9"
            >
              {option.label}
              {option.value === preference ? <Check size={16} strokeWidth={1.5} aria-hidden="true" /> : null}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  )
}
