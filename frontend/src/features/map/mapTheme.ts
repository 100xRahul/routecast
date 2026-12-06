import type { Theme } from '../../lib/theme'

export interface MapColors {
  alternate: string
  alternateHover: string
  alternateCasing: string
  routeCasing: string
  marker: string
  markerStroke: string
}

export const MAP_COLORS: Record<Theme, MapColors> = {
  light: {
    alternate: '#8791A3',
    alternateHover: '#4B5668',
    alternateCasing: '#FFFFFF',
    routeCasing: '#0F172A',
    marker: '#0F172A',
    markerStroke: '#FFFFFF',
  },
  dark: {
    alternate: '#7B8799',
    alternateHover: '#C3CCD9',
    alternateCasing: '#0B0F14',
    routeCasing: '#05080C',
    marker: '#E6EAF0',
    markerStroke: '#0B0F14',
  },
}

export const BASEMAP_STYLE: Record<Theme, string> = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
}
