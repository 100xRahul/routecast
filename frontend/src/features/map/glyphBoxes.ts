import type { Map as MapLibreMap } from 'maplibre-gl'

import type { Box } from './boxes'
import { glyphBoxPx, isGlyphLayer } from './glyphs'
import { LAYER } from './layerIds'
import { stopIconPx } from './layers'

const BADGE_WIDTH_PX = 24
// A stop's "10h" or "30m" badge hangs 0.9 em under its icon, and a cluster's count sits up and right of the glyph.
const BADGE_TOP_PX = 10.8
const BADGE_HEIGHT_PX = 15
const COUNT_LEFT_PX = 6
const COUNT_RISE_PX = 3.6
const COUNT_HEIGHT_PX = 15
const COUNT_DIGIT_PX = 8

/** Screen boxes of the checkpoint glyphs, clusters with their counts and rest-stop badges the map draws now. */
export function glyphBoxes(map: MapLibreMap): Box[] {
  const layers = [...LAYER.checkpointMarkers, LAYER.clusters, LAYER.stops].filter((id) => map.getLayer(id))
  const seen = new Set<string>()
  return map.queryRenderedFeatures({ layers }).flatMap((feature) => {
    const key = `${feature.layer.id}:${String(feature.id)}`
    if (seen.has(key) || feature.geometry.type !== 'Point') {
      return []
    }
    seen.add(key)
    const [lon = 0, lat = 0] = feature.geometry.coordinates
    const { x, y } = map.project([lon, lat])
    const id = feature.layer.id
    if (id === LAYER.stops) {
      const half = stopIconPx(map.getZoom()) / 2
      return [
        {
          left: x - Math.max(half, BADGE_WIDTH_PX / 2),
          right: x + Math.max(half, BADGE_WIDTH_PX / 2),
          top: y - half,
          bottom: y + BADGE_TOP_PX + BADGE_HEIGHT_PX,
        },
      ]
    }
    if (!isGlyphLayer(id)) {
      return []
    }
    const half = glyphBoxPx(id) / 2
    const glyph = { left: x - half, right: x + half, top: y - half, bottom: y + half }
    // MapLibre hands a small cluster's abbreviated count back as a number, a larger one as text.
    const abbreviated = feature.properties.point_count_abbreviated as string | number | undefined
    const count = abbreviated === undefined ? '' : String(abbreviated)
    return id === LAYER.clusters && Number(feature.properties.point_count) >= 3 && count
      ? [
          glyph,
          {
            left: x + COUNT_LEFT_PX,
            right: x + COUNT_LEFT_PX + COUNT_DIGIT_PX * count.length,
            top: y - COUNT_RISE_PX - COUNT_HEIGHT_PX,
            bottom: y - COUNT_RISE_PX,
          },
        ]
      : [glyph]
  })
}
