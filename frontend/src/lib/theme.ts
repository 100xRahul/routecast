import { useSyncExternalStore } from 'react'

import { RISK_LEVELS, RISK_PALETTE, riskVarName } from './risk'

export type Theme = 'light' | 'dark'
export type ThemePreference = Theme | 'system'

const STORAGE_KEY = 'routecast-theme'
const systemDark = window.matchMedia('(prefers-color-scheme: dark)')

function readPreference(): ThemePreference {
  const stored = localStorage.getItem(STORAGE_KEY)
  return stored === 'light' || stored === 'dark' ? stored : 'system'
}

class ThemeStore {
  private preferenceValue = readPreference()
  private readonly listeners = new Set<() => void>()

  constructor() {
    systemDark.addEventListener('change', () => {
      this.apply()
    })
    this.apply()
  }

  get preference(): ThemePreference {
    return this.preferenceValue
  }

  get theme(): Theme {
    if (this.preferenceValue === 'system') {
      return systemDark.matches ? 'dark' : 'light'
    }
    return this.preferenceValue
  }

  setPreference = (preference: ThemePreference): void => {
    this.preferenceValue = preference
    if (preference === 'system') {
      localStorage.removeItem(STORAGE_KEY)
    } else {
      localStorage.setItem(STORAGE_KEY, preference)
    }
    this.apply()
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private apply(): void {
    const root = document.documentElement
    const { theme } = this
    root.dataset.theme = theme
    root.style.colorScheme = theme
    for (const level of RISK_LEVELS) {
      root.style.setProperty(riskVarName(level), RISK_PALETTE[theme][level])
    }
    this.listeners.forEach((listener) => {
      listener()
    })
  }
}

const store = new ThemeStore()

export const useTheme = (): Theme => useSyncExternalStore(store.subscribe, () => store.theme)

export function useThemePreference(): [ThemePreference, (preference: ThemePreference) => void] {
  const preference = useSyncExternalStore(store.subscribe, () => store.preference)
  return [preference, store.setPreference]
}
