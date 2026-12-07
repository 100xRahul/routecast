# Frontend

Vite + React + TypeScript, MapLibre GL, TanStack Query, Tailwind CSS.

## Commands

Run from `frontend/`:

```bash
npm install
npm run dev     # :5173, proxies /api to http://localhost:8000 (override with VITE_API_PROXY)
```

Checks (all must pass before finishing):

```bash
npm run lint && npm run build && npm run test
```

`lint` runs prettier, eslint with zero warnings allowed, and knip. `build` type-checks first.

## Structure

- `src/api/`: `types.ts` mirrors `docs/API.md` exactly; fetch client; query hooks.
- `src/features/`: trip form, route list, map, heatmap, timeline.
- `src/lib/`: pure helpers (formatting, risk palette, geometry).

## Conventions

- Use MapLibre directly. Create sources and layers once and update them with `setData`;
  never re-create a source on render.
- The heatmap is a MapLibre custom layer (`features/heatmap/HeatmapLayer.ts`). `packHeatmap`
  turns a response into one texture array (every frame, all four layers) plus a corridor mask,
  uploaded once per response. Packing pre-filters the scalar field and mask with one small
  separable Gaussian; the fragment shader smooths with a cubic B-spline normalised by the
  mask and colours from a ramp texture. Scrubbing sets a frame uniform: no network requests, no
  CPU painting and no re-render of the map tree. A hidden layer is skipped by MapLibre, so keep
  hour changes from touching GL while it is hidden. Ramps and their opacity caps live in
  `heatmap/ramps.ts`, separate from the line and marker risk colours.
- The estimated position is a `maplibregl.Marker` (`map/PositionMarker.ts`), not a symbol layer: an
  hour change then moves a DOM transform and MapLibre never lays out symbols again. So are the route
  callouts (`map/CalloutMarkers.ts`): a symbol layer's data reaches the screen through a worker, so
  after a camera move it shows the previous choice at the new camera. `map/Labels.ts` chooses names,
  callouts and the estimated-position label's room against the visible map area after each
  `moveend` and swaps them in that task, except while a fit is waiting or moving the camera
  (`CameraFit.fitting`): callouts stay on their routes through the move and the fit's own `moveend`
  chooses them, and the estimated-position label stays hidden until that first choice. Callouts are
  chosen in strict priority (selected, rank 1, the rest; the selected one has a compact form) in
  `map/callouts.ts`; pins, stops with their badges and the selected route's High-or-worse glyphs
  are hard obstacles to them (`map/glyphBoxes.ts`), route lines only a cost. A place name takes the
  first side of its pin that fits (`map/camera.ts`). Text the map draws itself (names, badges) is
  measured with `drawnTextWidth`, because its glyph font is wider than the app's. The label is
  measured from its own rem-sized element, which is watched for size (`map/PositionMarker.ts`), and
  hides the callouts it must cover instead of drawing over them (`map/labelSide.ts`).
  The camera is one `fitBounds` (`map/CameraFit.ts`), skipped while the visible map is under 96 px
  tall (the full sheet) and made once the sheet settles; `map/fitPadding.ts` adds the room the
  place names need, up to the 85 % route span.
- Anything opaque that covers the map canvas (panel, sheet, dock) carries `rc-over-map`. Chromium
  without a GPU crops the WebGL canvas against an opaque layer above it and paints the uncovered
  strip blank.
- Exact cell values come from the API cells on the CPU (`heatmap/cellValue.ts`), never from pixels.
  `map/CellReadout.ts` is the popup; `map/CellCursor.ts` is its keyboard side (a crosshair at the
  centre of the visible map while the map has focus, Enter or Space to read, Escape to close, one
  polite live region).
- A theme switch is one `setStyle` with `transformStyle: carryOverlay`; `MapController.restyle`
  re-themes our layers and re-adds the heatmap layer inside the same `style.load`.
- A new plan removes the previous plan's heatmap query (`useHeatmap`) and frees its textures.
- The app shell is precached by a service worker (`vite-plugin-pwa`, `generateSW`, no manifest,
  never `/api/`), so a reload without a connection restores the stored plan.
- Format times with `Intl` and the IANA zone returned by the API.
- Risk colours are defined once in `src/lib/risk.ts`; read the values there, never copy them
  into other files or docs. Risk is always shown as text and colour.
- Lint and type settings live in `eslint.config.js` and `tsconfig*.json`. An
  `eslint-disable` needs a description.

## Tests

Only non-trivial pure helpers: route segmentation by mile, track interpolation, heatmap texture
packing and ramp tables, URL state codec. No render, snapshot or formatter tests; the GL layer
is checked in a browser.
