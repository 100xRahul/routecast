import type { FilterSpecification, Map as MapLibreMap, SymbolLayerSpecification } from 'maplibre-gl'

/** Painted extent of a shape in its 32 px sprite, so an icon scale of 1 draws it this many px wide. */
const SPRITE_SHAPE_PX = 26
const PHONE_QUERY = '(max-width: 767px)'
const GLYPH_PX = { phone: 10, wide: 12 }
/** Low and Moderate are quieter circles; a cluster is a little larger than the shape it stands for. */
const GLYPH_FACTOR = {
  'checkpoints-low': 0.7,
  'checkpoints-moderate': 0.8,
  'checkpoints-high': 1,
  'hot-points': 1,
  'hot-clusters': 1.3,
} as const

export const glyphSize = (id: keyof typeof GLYPH_FACTOR): number =>
  (GLYPH_PX[window.matchMedia(PHONE_QUERY).matches ? 'phone' : 'wide'] / SPRITE_SHAPE_PX) * GLYPH_FACTOR[id]

function applyGlyphSizes(map: MapLibreMap): void {
  for (const id of Object.keys(GLYPH_FACTOR) as (keyof typeof GLYPH_FACTOR)[]) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, 'icon-size', glyphSize(id))
    }
  }
}

/** Phones draw 10 px glyphs and larger screens 12 px; resizes them when the viewport crosses that line. */
export function watchGlyphSizes(map: MapLibreMap): () => void {
  const query = window.matchMedia(PHONE_QUERY)
  const listener = () => {
    applyGlyphSizes(map)
  }
  query.addEventListener('change', listener)
  return () => {
    query.removeEventListener('change', listener)
  }
}

/** A checkpoint marker layer for one level; Low and Moderate carry a minimum zoom so they thin out first. */
export function markerLayer(
  id: keyof typeof GLYPH_FACTOR,
  source: string,
  filter: FilterSpecification,
  minzoom = 0,
): SymbolLayerSpecification {
  return {
    id,
    type: 'symbol',
    source,
    filter,
    minzoom,
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': glyphSize(id),
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  }
}
