import { type ThemePreference, useThemePreference } from '../lib/theme'
import { Segmented } from './ui/Segmented'

const OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const satisfies readonly { value: ThemePreference; label: string }[]

export function ThemeToggle() {
  const [preference, setPreference] = useThemePreference()
  return <Segmented label="Theme" options={OPTIONS} value={preference} onChange={setPreference} compact />
}
