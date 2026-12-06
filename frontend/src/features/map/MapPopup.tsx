import { type Map as MapLibreMap, Popup } from 'maplibre-gl'
import { type ReactNode, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  map: MapLibreMap
  lngLat: [number, number]
  label: string
  onClose: () => void
  children: ReactNode
}

/** A MapLibre popup whose content is rendered by React, so it shares styles and state with the panel. */
export function MapPopup({ map, lngLat, label, onClose, children }: Props) {
  const [container] = useState(() => document.createElement('div'))
  const [lon, lat] = lngLat

  useEffect(() => {
    container.setAttribute('role', 'dialog')
    container.setAttribute('aria-label', label)
    const popup = new Popup({ closeButton: true, closeOnClick: false, offset: 14, maxWidth: '380px' })
      .setLngLat([lon, lat])
      .setDOMContent(container)
      .addTo(map)
    popup.on('close', onClose)
    return () => {
      popup.off('close', onClose)
      popup.remove()
    }
  }, [map, container, lon, lat, label, onClose])

  return createPortal(children, container)
}
