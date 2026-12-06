import type { Checkpoint } from '../../api/types'
import { formatDateTimeZone, formatNumber } from '../../lib/format'
import { LEVEL_COLOR, LEVEL_LABEL, LEVEL_TEXT_ON_COLOR } from '../../lib/risk'

function line(parent: HTMLElement, text: string, className = '') {
  const el = document.createElement('div')
  el.className = className
  el.textContent = text
  parent.appendChild(el)
}

export function checkpointPopupContent(checkpoint: Checkpoint, routeName: string): HTMLElement {
  const { weather, risk } = checkpoint
  const root = document.createElement('div')
  root.className = 'rc-popup'
  line(root, `Mile ${checkpoint.mile.toFixed(1)} · ${routeName}`, 'rc-popup-title')
  line(root, formatDateTimeZone(checkpoint.eta_utc, checkpoint.timezone), 'rc-popup-muted')
  line(root, `Wind ${formatNumber(weather.wind_mph, 0)} mph, gusts ${formatNumber(weather.gust_mph, 0)} mph`)
  line(
    root,
    `Rain ${formatNumber(weather.rain_in_hr, 2)} in/hr · Snow ${formatNumber(weather.snow_in_hr, 2)} in/hr`,
  )
  line(root, `${formatNumber(weather.temperature_f, 0)}°F · ${weather.description}`)
  const badge = document.createElement('div')
  badge.className = 'rc-popup-risk'
  badge.style.backgroundColor = LEVEL_COLOR[risk.level]
  badge.style.color = LEVEL_TEXT_ON_COLOR[risk.level]
  badge.textContent = `${LEVEL_LABEL[risk.level]}: ${risk.summary}`
  root.appendChild(badge)
  return root
}
