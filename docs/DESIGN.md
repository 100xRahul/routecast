# RouteCast design direction

How the interface should look, behave and read. `docs/UX.md` holds the user research and the
acceptance checklist; this document turns it into concrete design decisions. When the two
disagree, evidence in UX.md wins and this file is updated. Where this file deliberately departs
from a UX.md suggestion, the reason is written next to the decision.

## Character

An instrument, not a marketing page: in Impeccable's terms an *Operate* surface, where ambition
shows as precision and restraint. The reference points are dispatch consoles and the best
consumer map products: calm neutral chrome, typography-led hierarchy, dense but quiet data, and
colour reserved for meaning. Benchmarks for quality:

- Google Maps directions: route alternatives as callouts on the map, one selected route.
- Windy and Ventusky: a forecast timeline docked under the map with its legend beside it.
- Flighty: trips told as a timeline, exact typographic numbers, restrained status colour.
- Linear: borders over shadows, a neutral palette, one accent, nothing decorative.
- Apple Maps on iOS: the bottom sheet with snap points on phones.

RouteCast is a planning surface used while parked (UX.md §1). Nothing autoplays, flashes or
asks for continued attention.

## Answer first

Every screen answers in this order (UX.md §2):

1. **Action**: which route to take, and whether to leave at the chosen time.
2. **Route choice evidence**: No Travel, Severe and High miles, then average risk, then time.
   Safety leads; time is the tie-breaker and never visually beats a safer route.
3. **Where and when**: the hazard stretches along the chosen route, with local clock times.
4. **Detail on demand**: individual checkpoints, raw weather values, the rule that fired.

Levels 1 and 2 are visible without scrolling at 1440×900 and 390×844 (checklist 1 and 2).

## Layout

**Desktop (≥ 1024 px).** Full-bleed map. A 400 px left panel attached to the edge (1 px right
border, not a floating card). A timeline dock along the bottom of the map area only, never under
the panel. Map controls top-right.

**Tablet (640–1023 px).** Same structure with a 360 px panel.

**Phone (< 640 px).** Full-screen map with a bottom sheet that snaps to three heights: peek,
half and full. When a plan arrives the sheet opens at half, and the half snap must satisfy
checklist item 1 on its own (verdict, advisory, winning route, arrival, exposure miles, first
Severe-or-worse checkpoint, compare action). The timeline dock rides on top of the sheet. Before
the first plan the form fills the sheet. *Departure from UX.md §3 "map third":* a stacked page
pushes the map below the fold and loses the route-to-map link that the comparison depends on;
the sheet keeps the answer first and the map one drag away, as Google and Apple Maps do.

## The panel, top to bottom

**1. Trip form.** Origin and destination stacked with a connecting rail and a swap control
between them. Place search shows a waiting state within 1 s and keeps recent places for the
session.

- **Departure time at origin**: date and time picker working in the origin's zone, showing the
  resolved zone once the origin is chosen ("Central Time, CST") and the allowed window (1 hour
  ago to 7 days ahead).
- **Cargo weight (lb)**: numeric keyboard, helper text "Cargo only, not gross vehicle weight.
  1 to 80,000 lb." Below it, the one wind rule this load triggers, if any ("Above 40,000 lb, wind
  of 35 to 44 mph counts as Severe.").
- **Options** disclosure (collapsed on phones, open on desktop): checkpoint spacing as a
  segmented control (10, 25, 50 mi; default 25) and the HOS switch with its rule as the
  description: "Simplified fresh-driver estimate, not compliance proof. 30-minute break after
  8 driving hours, 10-hour rest after 11."
- Full-width primary button **Plan routes**, with one quiet line under it: "Plan while parked.
  RouteCast is not turn-by-turn navigation."
- Any service limit on trip length or coverage is stated in the form, and violations are shown
  under the field that caused them, never discovered as a generic failure.

After planning, the form collapses to a two-line summary ("Dallas, TX to Denver, CO" over
"Leaves Mon 6:00 AM CST with 42,000 lb cargo") and an **Edit** button. Editing any input after
a plan marks the results "These results are for your previous inputs. Plan again to update."
until resubmitted; old results never silently mix with new inputs.

**2. Verdict block.** The API headline verbatim as the largest text, then: the winning route
letter and name, arrival with its zone, the exposure figures, and the first Severe-or-worse
checkpoint ("First Severe at mile 214, Tue 9:20 AM MST") when there is one. When the advisory is
`no_travel` or `severe`, the block itself carries the warning: tinted surface, icon, the API
advisory message verbatim, then one helper line: "Scrubbing the timeline inspects this plan. To
plan a later departure, change the departure time." with a button that focuses the departure
field. No Travel copy says it is modelled risk, not a legal prohibition or official closure.

After the user replans with a different departure, the block keeps one line comparing the
previous departure's exposure ("Leaving 6:00 AM: 48 mi Severe. Leaving 2:00 PM: none."), the
leave-now-or-wait decision UX.md calls primary. It never redraws the old geometry or weather.

**3. Route comparison.** Rows, not cards, sorted by `rank`. Each row:

- Line 1: route letter, `via …` name, its maximum level as a labelled chip, and "Recommended"
  on rank 1.
- Line 2: the **positional risk strip**: the route drawn as a thin bar from origin to
  destination, coloured by checkpoint windows, so you see *where* the risk is.
- Line 3: No Travel, Severe and High miles as labelled figures, then trip time (including
  breaks) and arrival.
- Line 4, secondary text: average risk as `0.256 / 4`, drive time, distance, first High-or-worse
  checkpoint, and toll, highway or ferry flags.
- For every non-winner, the API comparison sentence verbatim, explaining why it lost.

The selected row has a left accent bar. Rows, route lines and callouts select the same route.
"Only 2 distinct truck routes found" appears once when fewer routes return.

**4. Itinerary for the selected route.** A vertical timeline, read like a flight itinerary:
Depart, then consecutive checkpoints merged into **stretches** of equal risk, HOS stops inline at
their real position, then Arrive. A stretch row uses columns: miles (210–260), risk level, cause
("Sustained wind 38 mph"), and time range (9:20–10:05 AM CST). Low stretches are compact; High
and worse stand out. A "High or worse only" filter sits above the list. Each stretch expands to
its checkpoints, and every checkpoint and HOS stop is a keyboard-focusable row (checklist 16).

HOS rows read "Modelled 30-minute break" or "Modelled 10-hour rest", with start and end local
times and "Not verified parking" beside them.

**5. Checkpoint detail** (popover on desktop, sheet on phones). Lead with the level and the API
summary, then a factor table: sustained wind ("Used for classification"), gust ("Context
only"), rain and snowfall rate in in/hr, temperature; then mile, window, and "Forecast at
estimated arrival" with the local ETA and zone. When a load rule fired, one sentence states it
exactly: "Load rule applied: cargo 42,000 lb is above the 40,000 lb limit for 35 to 44 mph
sustained wind."

**6. Forecast basis.** At the end of the panel: providers, generation time, the submitted
inputs snapshot (including gross weight from the API) and what RouteCast does not know: "Forecast
weather only. No observed road surface, closures, traffic or official advisories." Plus a
**How risk is scored** link that opens the threshold table and load rules. If the connection drops
after a plan, everything stays on screen with "Generated 2:05 PM" visible.

## The map

- Basemap: OpenFreeMap Positron in light mode and Dark in dark mode. Insert the heatmap layer
  **below the first symbol layer** so city and road labels stay readable above the weather.
- Initial view fits every route and both endpoints.
- Unselected routes: 4 px neutral grey with a casing, clickable, darker on hover. *Departure from
  UX.md §3 "alternates keep their risk colour":* three overlapping risk-coloured lines are
  unreadable where routes share roads, which is most of their length. Each route's risk is shown
  positionally in its comparison row, and one tap colours that route on the map.
- Selected route: 6 px, coloured by risk per checkpoint window, with a thin dark casing so every
  colour, including Low, separates from the basemap and the heatmap. No Travel segments are
  additionally dashed, so risk never depends on colour alone.
- **Route callouts**: a small label per route with its letter and trip time, and "Recommended"
  on rank 1, placed where that route is farthest from the others so labels never stack.
- Checkpoints only on the selected route: risk-coloured markers with a white stroke, with
  distinct shapes for High (triangle), Severe (diamond) and No Travel (octagon) so the level
  reads without colour. Thin them at low zoom so a route never reads as a string of beads.
- HOS stops: a distinct pause icon, never a weather checkpoint shape. Origin is a solid dot and
  the destination a pin, each with its place name. Letters are reserved for routes.
- Estimated position: a heading-aware chevron on the selected route at the timeline's time,
  stationary during modelled stops, labelled "Estimated position" on hover or focus, and parked
  at the destination after arrival.
- Heatmap: smooth, with no visible cells at any zoom and soft corridor edges. Clicking or tapping
  the corridor shows the exact returned value and unit for that cell and hour.
- Hover sync on desktop (row and line, stretch and segment, marker and row); every hover has a
  click, tap and keyboard equivalent.

## Timeline dock

The forecast slider is also the trip's clock, so the dock shows both. It scrubs corridor
forecast time for the current plan; it is never labelled as a departure control.

- Left: previous hour, play/pause, next hour (44 px targets), then the time on two lines:
  "Tue 2:00 PM CST" (tabular, semibold) over "+8 h, origin time, UTC−6".
- Centre: the scrubber. Hour ticks, labelled majors every 6 h, day names at midnight in the
  origin zone. On the track, for the selected route: the actual departure marker (frame 0 is the
  floored hour), shaded HOS stops, an arrival flag, and a thin band under the track coloured by
  the risk the truck meets at each hour. If arrival is past +48 h, the track ends with a labelled
  "End of forecast" boundary and nothing is extrapolated.
- Right: layer switch (Risk for 42,000 lb, Wind, Rain, Snow) and a show/hide heatmap control.
- Legend beside the scrubber: for Risk, the five named swatches; for Wind, Rain and Snow, a
  gradient bar with ticks **at the rule thresholds** (wind 25, 35, 45, 55 mph). One line explains:
  "Corridor weather at the selected hour."
- All 49 frames load once; scrubbing makes no network requests and does not recreate sources.
  Play never starts on its own, advances about 4 hours per second and stops at the end. Space
  toggles play, arrow keys step one hour, Shift+arrow steps six.
- The plan renders as soon as `/plan` returns; while `/heatmap` loads the dock shows a thin
  progress line, and if it fails only the dock shows the error with Retry.

## Visual system

- **Type:** IBM Plex Sans: engineered, highly legible, true tabular figures, and not the usual
  default. Sizes 12, 13, 14, 16, 20, 28; weights 400, 500, 600. `tabular-nums` on all data.
  Units render smaller and secondary beside their number.
- **Themes:** light and dark, following the system setting with a manual toggle. Light: canvas
  `#F6F7F9`, surface `#FCFCFD`, borders `#E4E7EC`, text `#0F172A`, `#475467`, `#667085`. Dark:
  canvas `#0B0F14`, surface `#11161D`, borders `#232B36`, text `#E6EAF0`, `#A9B3C1`, `#8A95A5`.
  Both meet WCAG 2.2 AA for text and 3:1 for meaningful non-text UI.
- **Accent:** primary actions in ink (`#0F172A`, inverted in dark mode); blue only for focus
  rings and links.
- **Risk palette:** semantic only, the same in rows, legend, chips, route segments, markers and
  heatmap. Low is a calm teal set apart from the warning hues; Moderate to No Travel run yellow,
  orange, red, deep purple with strictly decreasing lightness, so the order survives protanopia,
  deuteranopia and tritanopia simulations and greyscale. Validate the final values with a
  simulator and record them in `src/lib/risk.ts`.
- **Shape:** 4 px spacing grid. Radius 6 px on controls, 8 px on floating surfaces, fully round
  only for dots and the play button.
- **Depth:** borders separate in-flow content. Shadows only on surfaces floating over the map
  (popovers, map controls, callouts), soft and low.
- **Icons:** Lucide, 16 px, 1.5 stroke, only where they speed up scanning.
- **Motion:** 150–200 ms ease-out for panel changes, about 800 ms for map fly-to, nothing that
  plays on its own. Honour `prefers-reduced-motion`.

## States

- **First visit:** the continental US, the form, one sentence on what RouteCast answers, and
  three example trips that fill the form (the user still presses Plan routes). No sample map or
  fabricated route.
- **Planning:** feedback within 100 ms, the form stays visible, the results area shows skeletons
  in the final layout and an honest status ("Planning truck routes and sampling weather at each
  checkpoint"), plus Cancel. After 8 s the status adds "Long trips sample more weather points."
  No invented stage progress: `/plan` is one request.
- **Errors:** inline, specific and actionable. The API message verbatim, the failed stage named
  from the error code (routing, weather, geocoding), all inputs kept, and Retry where it can help.
  Rate limits show when to retry. Validation errors sit under their field.
- **No Travel** is a result, never an error state.
- **Fewer than 3 routes:** stated once in the comparison.

## Writing

Sentence case. Plain, factual, short. Risk levels are always written exactly as Low, Moderate,
High, Severe and No Travel. Numbers carry units: 42,000 lb, 38 mph, 0.30 in/hr, 851 mi,
13 h 22 m. Times always carry a zone; the first time in a view whose zones differ also carries
the UTC offset. Use "Today" and "Tomorrow" where they help. Never write "safe" or "safe to
travel". Separate facts with layout (columns, lines, labels), not with strings of middle dots or
spaced dashes. No exclamation marks, no emoji, no marketing language.

## Building blocks

Use proven, maintained libraries for interaction-heavy pieces; style every one of them with the
tokens above so no library's default look survives.

| Need | Use | Why |
|---|---|---|
| Place search, date/time in the origin zone, slider, segmented controls, switch, disclosure, tooltip, popover, dialog | `react-aria-components` with `@internationalized/date` | The most complete accessible set, including zone-aware date and time fields and a touch-ready slider |
| Map engine | `maplibre-gl` with the existing `MapController` (GeoJSON sources updated via `setData`) | Already fast and owned by us |
| Map DOM pieces: controls, popovers, markers, route callouts | Evaluate `mapcn` (shadcn-style MapLibre components); adopt where it removes custom code without fighting the controller | Maintained, built directly on MapLibre |
| Phone bottom sheet with snap points | `react-modal-sheet`, non-modal over the map; if it cannot be non-modal, Motion drag with snap points | Maintained and Motion-based; `vaul` is unmaintained |
| Motion | `motion` | Sheet physics and the few deliberate transitions |
| Icons | `lucide-react` | One consistent family |
| Type | `@fontsource-variable/ibm-plex-sans` | Self-hosted |
| Long lists | `@tanstack/react-virtual` | Expanded checkpoint lists |

Do not add a full component kit (MUI, Chakra, Mantine, Ant) or shadcn's stock theme: each brings
a recognisable default look.

## What this must never look like

The visual tells of a generated UI, all banned: gradients outside data ramps; glassmorphism or
backdrop blur; shadows on in-flow cards; cards inside cards; coloured icon tiles; emoji;
decorative illustrations; badges on things that are not statuses; all-caps or tracked-out
eyebrow labels; meta strings joined with middle dots; labels built as "Word — fragment";
everything centred; radii above 8 px; text below 12 px; low-contrast grey on grey; uniform
padding with no hierarchy; a spinner as the only loading state; toasts for things that belong
inline. Run `impeccable detect` on `frontend/src` and on the running page; it must come back
clean.
