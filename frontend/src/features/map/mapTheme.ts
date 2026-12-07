import type { Theme } from '../../lib/theme'

export interface MapColors {
  alternate: string
  alternateHover: string
  alternateCasing: string
  routeCasing: string
  marker: string
  markerStroke: string
  calloutFill: string
  calloutBorder: string
  calloutDetail: string
  label: string
  labelHalo: string
}

export const MAP_COLORS: Record<Theme, MapColors> = {
  light: {
    alternate: '#8791A3',
    alternateHover: '#4B5668',
    alternateCasing: '#FFFFFF',
    routeCasing: '#0F172A',
    marker: '#0F172A',
    markerStroke: '#FFFFFF',
    calloutFill: '#FCFCFD',
    calloutBorder: '#7B8799',
    calloutDetail: '#475467',
    label: '#0F172A',
    labelHalo: '#FCFCFD',
  },
  dark: {
    alternate: '#7B8799',
    alternateHover: '#C3CCD9',
    alternateCasing: '#0B0F14',
    routeCasing: '#05080C',
    marker: '#E6EAF0',
    markerStroke: '#0B0F14',
    calloutFill: '#11161D',
    calloutBorder: '#5B6678',
    calloutDetail: '#A9B3C1',
    label: '#E6EAF0',
    labelHalo: '#11161D',
  },
}

export const BASEMAP_STYLE: Record<Theme, string> = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
}
