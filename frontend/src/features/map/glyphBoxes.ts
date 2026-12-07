import type { Map as MapLibreMap } from 'maplibre-gl'

import type { Route } from '../../api/types'
import type { Box } from './boxes'
import { hazardPositions } from './camera'
import { stopBadge } from './geojson'
import { glyphBoxPx, isGlyphLayer } from './glyphs'
import { LAYER } from './layerIds'
import { stopIconPx } from './layers'
import { drawnTextWidth } from './textWidth'

const BADGE_TEXT_PX = 12
// A stop's "10h" or "30m" badge hangs 0.9 em under its icon, and a cluster's count sits up and right of the glyph.
const BADGE_TOP_PX = 10.8
const BADGE_HEIGHT_PX = 15
const COUNT_LEFT_PX = 6
const COUNT_RISE_PX = 3.6
const COUNT_HEIGHT_PX = 15
const COUNT_DIGIT_PX = 8
// High and worse: the glyphs of the Low and Moderate circles are quiet enough to lie under a label.
const EVIDENCE_LAYERS: readonly string[] = ['checkpoints-high', 'hot-points', LAYER.clusters]

/** A rest stop's icon with its badge under it, as the stops layer draws them at `zoom`. */
function stopBox({ x, y }: { x: number; y: number }, badge: string, zoom: number): Box {
  const icon = stopIconPx(zoom)
  const half = Math.max(icon, drawnTextWidth(badge, BADGE_TEXT_PX)) / 2
  return { left: x - half, right: x + half, top: y - icon / 2, bottom: y + BADGE_TOP_PX + BADGE_HEIGHT_PX }
}

/**
 * Screen boxes of the checkpoint glyphs, clusters with their counts and rest-stop badges the map draws now.
 * `evidenceOnly` leaves out the Low and Moderate circles.
 */
export function glyphBoxes(map: MapLibreMap, evidenceOnly = false): Box[] {
  const layers = [...LAYER.checkpointMarkers, LAYER.clusters, LAYER.stops].filter(
    (id) => map.getLayer(id) && (!evidenceOnly || id === LAYER.stops || EVIDENCE_LAYERS.includes(id)),
  )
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
      return [stopBox({ x, y }, String(feature.properties.badge), map.getZoom())]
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

/**
 * The selected route's High-or-worse checkpoints and rest stops where its data puts them, whether or not their
 * layers have caught up with a new selection yet. A checkpoint inside a cluster is covered here too, which only
 * keeps a little more clear than the cluster's own glyph does.
 */
export function routeEvidenceBoxes(map: MapLibreMap, route: Route | null): Box[] {
  const half = glyphBoxPx('checkpoints-high') / 2
  const hazards = hazardPositions(route).map((position) => {
    const { x, y } = map.project(position)
    return { left: x - half, right: x + half, top: y - half, bottom: y + half }
  })
  const stops = (route?.rest_stops ?? []).map((stop) =>
    stopBox(map.project([stop.lon, stop.lat]), stopBadge(stop), map.getZoom()),
  )
  return [...hazards, ...stops]
}
