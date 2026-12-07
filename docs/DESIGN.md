# RouteCast design direction

How the interface should look, behave and read. `docs/UX.md` holds the user research and the
acceptance checklist; this document turns it into concrete design decisions. When the two
disagree, evidence in UX.md wins and this file is updated. Where this file deliberately departs
from a UX.md suggestion, the reason is written next to the decision.

## Character

An instrument, not a marketing page: in Impeccable's terms an _Operate_ surface, where ambition
shows as precision and restraint. The reference points are dispatch consoles and the best
consumer map products: calm neutral chrome, typography-led hierarchy, dense but quiet data, and
colour reserved for meaning. Benchmarks for quality:

- Google Maps directions: route alternatives on the map, one selected route, padding-aware camera.
- Windy and Ventusky: a forecast timeline docked under the map with its legend beside it.
- Flighty: trips told as a timeline, exact typographic numbers, restrained status colour.
- Linear: borders over shadows, aligned columns, a neutral palette, nothing decorative.
- Apple Maps on iOS: the bottom sheet with exact snap points on phones.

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

**Desktop (≥ 1024 px).** Full-bleed map. A left panel `clamp(400px, 30vw, 440px)` wide, attached
to the edge (1 px right border, not a floating card). A timeline dock along the bottom of the map
area only, never under the panel. Map controls top-right.

**Tablet (768–1023 px) and phone landscape (height below 500 px).** A panel `min(340px, 46vw)`
wide, so a tablet map keeps at least about 420 px. A phone turned sideways gets this side panel
instead of a sheet, as Apple Maps does: 320 to 430 px of height leaves no room for a sheet and a
dock.

The panel collapses at every side-panel width (phone landscape, tablet and desktop). The
collapsed state is stored on the device and survives rotation and resizing across breakpoints.

**Phone (< 768 px).** Full-screen map with a bottom sheet:

- Snap points: peek = the handle and the action bar (106 px, with the bar's own padding covering the
  bottom safe area; 112 px plus the safe area while the bar has nothing to show); full =
  `calc(100dvh - 62px)`; half is measured, not fixed: the height that shows the trip summary, the
  verdict essentials (headline, advisory box, exposure stat tiles, trip-time and arrival tiles, first hazard)
  and the action bar, clamped between 40 % and 70 % of the screen height, and never so tall that
  less than a 96 px map strip stays visible above the dock, so the routes stay in view on a 320×568
  screen. At 390×844 the No Travel storm answer fits whole and leaves a 151 px strip; at 360×780 it
  needs about 77 %, so the sheet stops at 70 % (a 101 px strip) and the first-hazard line sits under
  the action bar and scrolls into view. The exposure tiles and the trip-time and arrival tiles outrank the
  strip: when they would sit under the action bar the half snap grows until they end 8 px above it,
  and the strip shrinks to make room, down to 48 px (101 px at 320×844). Where even that cannot
  bring them into view (320×568) the strip stays 96 px and the answer scrolls. A calm result leaves
  more map; a No Travel result gets the room its answer needs. This is what satisfies checklist item
  1 at 390×844.
- A sticky action bar sits at the bottom of the sheet at every snap, peek included. With the form it
  holds **Plan routes** and the parked-use line, so checklist 27 and 40 hold however long the form
  grows; with results it holds **Compare routes**, plus **Change departure** when there is an
  advisory and, when the timeline frame differs from departure, Use <time> as departure (the dock's
  departure slot on wider layouts) in the second place, and it steps aside while the comparison is
  on screen: the sheet keeps the height it has for the snap and the scroller takes the bar's place
  inside it, so neither the map strip nor the dock moves as the comparison scrolls in. Its buttons
  are 44 px high; the second one's label may wrap to two lines inside that height, so the bar is 61
  px at every hour.
- Before the first plan the form opens at full. When a plan arrives the sheet moves to half. The
  sheet scrolls as one column in this order: trip summary (two compact lines; the generation time is
  in the forecast basis strip; places in the short form "Salt Lake City, UT", with a postcode and
  the country dropped, and a street address kept to its street, city and state: "2100 South 4501
  West, Salt Lake City, UT"; the places line is clamped to two lines, with the full names in the
  Edit form and on focus), verdict, comparison,
  itinerary, forecast basis strip. "Compare routes" scrolls the same sheet to the comparison.
- Checkpoint detail replaces the itinerary part of the same sheet (never a second sheet), with
  "Back to itinerary" that restores the scroll position and returns focus to the row. Opening it
  moves focus to the detail heading and scrolls only the sheet's own scroller. The same holds when
  a detail is restored after rotation, resize, a breakpoint change or reload: the scroller shows
  the detail heading, and focus never lands on anything outside the visible scroller.
- Sheet geometry is derived, never stored: snap positions are recomputed on resize, rotation,
  breakpoint changes and reload, and nothing (focus, `scrollIntoView`, a restored detail) may
  scroll an ancestor of the sheet. Only application state is persisted.
- The sheet has a visible handle that is also a button cycling the snap points, with its state
  in `aria-expanded` and text, so it never depends on a drag gesture.
- At 320 px and at 200% text zoom the action bar stays sticky and the dock wraps instead of
  overlapping or leaving the viewport; the bar's two buttons stack, each full width, when either
  label would not fit half the bar (its longest word is wider than the button's half; a label that
  only needs two lines still sits beside the other). When the sheet's content continues under the
  action bar, a 16 px fade at the scroller's bottom edge says so (at 320×844 the first hazard sits
  there at the half snap, as designed).
- _Departure from UX.md §3 "map third":_ a stacked page pushes the map below the fold and loses
  the route-to-map link the comparison depends on; the sheet keeps the answer first and the map
  one drag away, as Google and Apple Maps do.

**Camera.** Every fit (first result, panel collapse, sheet snap, rotation, resize) uses padding for
the UI covering the map: desktop left = panel width + 32 px, bottom = dock height + 24 px, top 56
px; phone bottom = visible sheet height + dock height + 16 px, top 12 px (the strip above a
half-open sheet is short), sides 24 px. A fit frames every route and the endpoint name boxes, not
only the coordinates: each side's padding grows by the size of the endpoint label that reaches past
the route bounds on it (computed from the scale the fit will have, so the labels end exactly inside
the window), and one `fitBounds` frames the route bounds in that window. Nothing measures and refits
after the camera settles (such a loop also reacts to the move that `map.resize()` emits). The routes
span at least 85 % of the window in the constraining dimension, and on a phone the fit targets the
visible strip above the sheet and dock. Fits run after the panel, sheet and dock have their final
size; selecting another route does not move the camera, and a layout change refits the last fit. No
fit runs while the visible map is under 96 px tall (the full sheet): the camera stays where it was,
so dragging the sheet back down shows the same region, and the fit for the snap the sheet settles at
runs once it settles. Only a real layout change refits (panel collapse, sheet snap, rotation,
resize): a side of the covered area that moves by 16 px or less, the margin the padding already
keeps, does not, so content changing inside the dock while the timeline moves never moves the map.

**State that survives interruption.** The form draft and the last successful plan (with its input
snapshot, selected route and checkpoint, layer, frame and generation time) are stored on the device.
A reload in the same tab restores them as they were, the departure comparison's previous-plan
summary included; pending writes are flushed when the page is hidden or unloaded, so a reload right
after scrubbing keeps the frame; a later visit offers "Restore plan generated Tue 2:05 PM CST"
instead of presenting it as current. Restored content always shows its generation time. Layouts are
designed and tested at 320 px width, in the 261 px phone-landscape panel and at 200% text zoom, with
no horizontal scrolling of the page, the panel or the sheet: long lines wrap, flex and grid children
take `min-width: 0`, and the checkpoint factor table stacks below 360 px.

**Shared links.** A link carries the inputs and the origin's IANA zone (`otz`), because its
departure is a wall time in that zone. A link without a valid `otz` is malformed and ignored like
any other malformed link: the app opens as if no link were given.

**Selection.** Every new plan selects the recommended route and clears the checkpoint selection;
user selections persist only within that plan.

## The panel, top to bottom

**1. Trip form.** Origin and destination stacked with a connecting rail and a swap control between
them, on the rail (a 44 px target named "Swap origin and destination"). Place search shows a waiting
state within 1 s, lists US places only, and keeps recent places for the session.

- **Departure time at origin**: a floating date and time, never interpreted in the device's zone.
  Each date and time segment has a target at least 24 × 24 px, 44 px tall on phones. It is disabled
  until an origin is chosen, with the helper "Choose an origin first. Departure uses the origin's
  local time." Once an origin is chosen and the field is untouched, it fills with the current origin
  time rounded up to the minute, with **Now** and **+1 h** shortcuts on the label row above the
  field, never overlapping its border or focus ring. The helper shows the resolved
  zone ("Central Time, CST"); the allowed window (1 hour ago to 7 days ahead) appears while the
  field has focus and again as validation, because the standing constraint text made the phone
  form harder to scan. Changing the
  origin keeps the entered wall time, revalidates the window and announces the new zone; nothing is
  silently converted.
- **Cargo weight (lb)**: empty until the user enters it, with the placeholder "For example 42,000".
  There is no default, because the value changes the risk rules. Numeric keyboard, helper "Cargo
  only, not gross vehicle weight."; the 1 to 80,000 lb range appears while the field has focus
  and as validation, for the same reason. Below it, every load rule this cargo triggers,
  worded from `GET /api/rules` so the thresholds have one source. Above 40,000 lb: "Because cargo is
  above 40,000 lb, sustained wind from 35 to under 45 mph is Severe, and from 45 to under 55 mph is
  No Travel." Above 30,000 lb: "Because cargo is above 30,000 lb, sustained wind from 45 to under 55
  mph is No Travel." Nothing at 30,000 lb or below.
- **Options** disclosure (collapsed on phones, open on desktop): checkpoint spacing as a
  segmented control (10, 25, 50 mi; default 25) and the HOS switch with its rule as the
  description: "Simplified fresh-driver estimate, not compliance proof. 30-minute break after
  8 driving hours, 10-hour rest after 11."
- Full-width primary button **Plan routes**, with one quiet line under it: "Plan while parked.
  RouteCast is not turn-by-turn navigation."
- Any service limit on trip length or coverage is stated when the destination field has focus,
  and violations show under the field that caused them.

After planning, the form collapses to a two-line summary ("Dallas, TX to Denver, CO" over
"Leaves Mon 6:00 AM CST with 42,000 lb cargo") and an **Edit** button. Editing any input after
a plan marks the results "These results are for your previous inputs. Plan again to update."
until resubmitted.

**2. Verdict block.** In order:

1. The route badge, "Route C Recommended", the via name and the maximum-level chip, so the answer
   reads as a route rather than a paragraph. The API headline follows verbatim in the supporting
   small role (`text-wrap: pretty`); making the prose smaller is deliberate, because at phone width
   it repeated the route name and pushed the numbers below the half-snap fold.
2. The advisory box, when there is an advisory (below).
3. Exposure at this departure for the winner as three risk-tinted stat tiles: No Travel, Severe
   and High miles. The tiles share one `StatTile` component with the time pair; their labels keep
   the risk readable without colour, and their flex basis is in rems so larger text wraps whole
   tiles instead of truncating values.
4. Trip time and arrival as two neutral stat tiles. The trip summary has already established the
   origin zone, so a same-zone arrival omits the repeated abbreviation; an arrival in another zone
   keeps its abbreviation and UTC offset. An icon-only info button in the
   trip-time tile, named "About trip time", opens the HOS limitation: "Simplified fresh-driver
   estimate, not compliance proof. The 14-hour window, weekly limits, fuel stops and parking
   availability are not modelled." With HOS off it opens "Driving time only. No breaks modelled."
   Moving the limitation one tap away keeps it adjacent to the value it qualifies without making
   the first answer a paragraph.
5. The first decisive hazard as a 44 px structured row: level shape, "First Severe", mile and ETA
   (the zone is omitted when the trip summary already established it); if nothing Severe or
   worse, "First High"; if none, "No High or worse checkpoints on this route."
6. Why it won: the API comparison sentence for the rank 2 route, verbatim (omitted with one
   route). Below 1024 px it sits behind a 44 px "Why Route C won" disclosure; wider layouts show it
   directly. When the fastest route is neither the winner nor rank 2, one more line answers "why
   not the faster route": its trip-time difference from the winner in sentence form like the API's
   ("Route A is 15 min faster.", "1 h 5 min") followed by its API comparison sentence verbatim.
   The desktop budget below holds with this line present.

The limits line ("Forecast weather only. No road surface, visibility, closures, traffic or
official advisories.") lives in the forecast basis strip, which stays on screen on desktop and
tablet, not in the verdict.

**Advisory box.** `severe` uses the warning tint and icon; `no_travel` is visibly stronger (deepest
risk colour, heavier border, the dashed No Travel pattern). It holds the API advisory verbatim in a
shared `AdvisoryBanner`. An icon-only button beside it, named "About this advisory", carries the
qualifying notes one tap away: for No Travel, "No Travel is modelled weather risk, not a legal
prohibition or official closure.", and always "Scrubbing inspects this plan. It never changes
departure." **Change departure** (expands the form, then focuses the departure field) remains in the
banner on wide layouts; on a phone it lives only in the sheet's action bar. This keeps the required
limitations adjacent to the advisory while leaving the API sentence as the only standing prose.

**Departure comparison.** Shown only when the previous plan had identical inputs except
departure. It lists both plans, current marked, with full date and zone: departure, the
recommended route's No Travel, Severe and High miles (always "0.0 mi", never "none"), trip time
and arrival. Its first row names each plan's recommended route (letter and via name), because the
winner can change between departures. It sits after the route comparison, so it never pushes the
rows out of the first viewport. Old geometry and weather are never drawn.

**3. Route comparison.** The "Routes" heading carries an info button that explains the ranking (No
Travel, Severe and High miles, then average risk, then trip time). When a departure comparison
exists, the heading row also carries a link at its end, "Compare with 6:00 AM departure", that
scrolls to the comparison below the rows and moves focus to its heading, so the comparison is
discoverable in the first viewport without pushing the rows down. The link names the previous plan's
departure as origin time of day, with its weekday when that was another day, and truncates with an
ellipsis at 320 px; the heading row keeps its height. Below it, a radio group of rows
sorted by `rank` (arrow keys move, visible focus):

- Header on one line: route letter, `via …` name (truncates with an ellipsis; the full name is in
  the accessible name, the tooltip, and wraps out in full while the row has keyboard focus),
  "Recommended" on rank 1, and the maximum level chip, which never truncate.
- The **positional risk strip**, 10–12 px high and full width: exact proportional checkpoint
  windows, quartile mile ticks, a stronger tick at the first High-or-worse point. It is
  focusable: arrow keys move between checkpoints, pointer position picks the nearest checkpoint,
  and both sync the map and itinerary.
- Primary metrics in one line of label-over-value cells: No Travel, Severe, High (miles), trip
  time, and arrival in its compact form (weekday, time and zone: "Mon 2:50 PM MST"; the full
  date stays in the itinerary and the detail). A time such as "23 h 43 m" never wraps and a
  label never truncates; a cell that cannot fit moves to the next line whole. On a phone the
  arrival takes its own full-width line under the four others.
- Secondary metrics in the 12 px caption role, labelled "Avg risk" (`0.256 / 4`), "Drive time",
  "Distance" and "First High or worse", with the toll, highway and ferry chips at the end,
  flowing onto a second line only where the width requires it. They sit behind a per-row "Route
  details" disclosure at every width; on desktop the closed control is a 24 px text row, and on
  a phone it keeps the 44 px touch target. Showing ten facts on every card made the essential
  exposure figures harder to compare; the disclosure is per card rather than only the selected
  card so a non-selected route can be inspected without changing the plan emphasis.
- For every non-winner, the API comparison sentence verbatim, full width. No separate delta
  line: the aligned columns and the sentence carry the difference, and the vertical budget
  needs the space.
- Each radio's accessible name is short ("Route C, via I-70 & East Highway 6, recommended,
  maximum No Travel"); the metrics are its description. The risk strip is a sibling control,
  never inside the radio's label.

The selected row has a left accent bar. "Only 2 distinct truck routes found" appears once when
two return. With one: "Only 1 truck route found. No alternatives were returned, so there is
nothing to compare." and the comparison affordances collapse.

A route row is at most 145 px high on desktop. Get there by density (spacing tokens, one-line
header, compact arrival, caption-size secondary line), never by dropping a checklist 5 metric,
shortening the API sentence or setting a role below its size. The vertical budget is stated as
three outcomes, proven with the synthetic backend:

- 1440×900, three routes and no advisory (Salt Lake City to Denver, post-storm departure): the
  verdict and all three rows sit above the forecast basis strip.
- 1440×900, the No Travel storm (advisory box, four-line 22/28 headline, and the
  fastest-challenger line when it applies): the verdict and the first two rows are fully visible
  with at least 8 px to spare; the third follows after a short scroll.
- 1920×1080, the No Travel storm: everything fits.

_Measured._ At 1440×900 (panel 432 px, 847 px above the 53 px basis strip): header 36, summary 60,
then with no advisory a 201 px verdict (headline 88) and collapsed rows of 109, 127 and 126; with the
No Travel storm a 435 px verdict (headline 116, advisory box 160, the fastest-challenger line)
and the same rows leave the first two fully visible above the strip. Closed details rows are shorter
than the caption line they replace because the desktop control is 24 px with negative margins. The room came from a 36 px summary row on desktop (the copy-link button is 36 px
where the pointer is fine), 8 px less verdict padding, 4 px less above the Routes label and the
basis strip's two lines without the 8 px gap the button's own spacing had put between them. At
1920×1080 (panel 440 px, 1027 px available) the storm stack fits with more room. At 1280×800 (panel
400 px) the arrival cells wrap sooner and the first row is the one fully visible; that width is
reported, not a rule.

**4. Itinerary for the selected route.** A vertical timeline, read like a flight itinerary:
Depart, then **stretches**, HOS stops inline at their real position, then Arrive. A stop splits
the stretch that contains its mile into two rows at that mile (same level and cause), so the list
stays in road order.

- A stretch merges consecutive checkpoints with the same level _and_ the same driver set; a
  change in either starts a new stretch.
- Structure: the mile range and level label lead; each driver's maximum is its own icon-prefixed
  line ("Sustained wind up to 38 mph", "Snowfall up to 1.4 in/hr"), and a clock icon introduces
  "ETA 9:20–11:05 AM" (the first and last checkpoint ETAs in the stretch; the UI never invents
  times at window edges). Once the departure row has established the trip zone, repetitions in
  that zone omit the abbreviation; when the range crosses zones, both ends carry their
  abbreviation ("9:20 AM CST to 11:05 AM MST"). A day header appears whenever the local date
  changes.
- A checkpoint row leads with the values of the conditions that set its level (its drivers),
  such as "Snowfall 1.02 in/hr"; a Low row shows sustained wind. A lower factor is never shown
  alone when another one sets the level.
- When High or worse stretches exist, the list opens filtered to them with a count ("6 of 34
  stretches") and **Show all stretches**. Low stretches are compact.
- Each stretch expands to its checkpoints; every checkpoint and HOS stop is a keyboard-focusable
  row (checklist 16).
- HOS rows: "Modelled 30-minute break, mile 470.2" or "Modelled 10-hour rest, mile 612.8", with
  start and end local times, and an info button revealing "Simplified HOS estimate, not
  compliance proof. Not verified parking."

**5. Checkpoint detail**, in the panel or sheet at every width, the way Google Maps opens a place in
its side panel: it replaces the itinerary section, the panel scrolls it into view inside its own
scroller, and the map rings the checkpoint, panning only when it sits outside the padded visible
area. A popover over the map collides with the panel and the dock. Level and the API summary first;
then the weather line (description and temperature in separate columns); then a factor table:
sustained wind ("Used for classification"), gust ("Context only"), rain in in/hr, snowfall rate
in in/hr with "Rate, not accumulation" as its note, and a Drivers row naming the conditions that set the level in the factor
table's words, in sentence case ("Sustained wind and snowfall", or "None"); then "Represents miles
212.5–237.5" and "Forecast at estimated arrival" with date, time, zone and, on first use, UTC
offset. When a load rule fired, one sentence states it: "Load rule applied: cargo 42,000 lb is above
40,000 lb, so sustained wind from 35 to under 45 mph is Severe." Every No Travel detail repeats that
it is modelled risk, not a legal prohibition or official closure.

Selection is one shared state: a checkpoint or stop is _selected_ from a row, a strip or the map,
and the row, both strips' `aria-valuetext` and the map ring change in the same frame. Whether its
detail is open is separate state, so Back closes the detail and keeps the selection. A map click
selects, opens the panel when it is collapsed or at its smallest, and shows the detail there.

**6. Forecast basis strip.** Persistent below the scrolling area of the desktop panel, never
overlapping it, and the last item of the phone sheet: "Generated Tue 2:05 PM CST" (origin zone) over
"Forecast basis", with **Update forecast** beside them. The text is a button opening the submitted
inputs snapshot, gross weight from the API, providers, and the limits: "Forecast weather only. No
observed road surface, visibility, closures, traffic or official advisories." It also links **How
risk is scored** (threshold table and load rules). Offline, the strip starts with "Offline." and
keeps everything else. Beside the generation time, **Update forecast** resubmits the same inputs,
keeps the current plan until the new one arrives, and is disabled offline with the reason shown.

**7. Panel header.** The product name and a compact menu button labelled "Theme" that shows the
current choice and opens System, Light and Dark, persisted on the device. On phones the header
is the last item of the sheet.

## The map

Each risk encoding has one job: row strips for choosing a route, map colour for geography, the
itinerary for miles and times, the timeline for the departure window.

**Layer stack, bottom to top:** basemap non-label layers, heatmap, basemap labels, unselected
routes, selected-route casing and risk segments, checkpoint, HOS and endpoint symbols, then the
route callouts and the estimated-position marker: HTML markers above the canvas. The map places a
marker on every frame of a move, and a new choice of callouts replaces the old one in the same
task as the `moveend` that prompted it; a symbol layer would have shown the previous choice at the
new camera until a worker had laid the new one out (measured: up to 2 s on this host, drawn
clipped under the panel or absent). Moving the estimated position with the timeline is a DOM
transform and never makes MapLibre lay out its symbols again. Heatmap opacity at most 0.55 in
light and 0.45 in dark (saturated weather must not become glare in a dark cab), no
blend modes; check No Travel dashes over the worst red and purple cells in both themes.

- Basemap: OpenFreeMap Positron in light mode and Dark in dark mode.
- Unselected routes: risk-coloured like the selected route but 3 px at about 65% opacity with a
  neutral casing, so a dispatcher sees where each corridor's hazards are without selecting it.
  Their No Travel segments are dashed like the selected route's, so that hazard never depends on
  colour alone.
  Where routes share road, the selected route draws on top; the rows' strips remain the exact
  comparison. Invisible hit stroke 24 px wide (32 px on coarse pointers).
- Selected route: 6 px, coloured by risk per checkpoint window, with a thin dark casing so every
  colour, including Low, separates from the basemap and the heatmap. No Travel segments are also
  dashed, so risk never depends on colour alone.
- **Route callouts**: HTML markers, whose collision and priority our own search decides in screen
  space. Two lines: the route letter beside its maximum-level exposure ("Severe 12 mi", or "Low"
  when clean), then trip time; "Recommended" on rank 1. Candidate anchors along each route where it
  is farthest from the others, each tried on every side of its point. Priority is strict: the
  selected route's callout is placed first, then rank 1's, then the rest, and a lower-priority
  callout is never shown while a higher-priority one is missing. Where the full selected callout
  fits nowhere, it takes a compact one-line form (letter and maximum-level exposure, "C No Travel
  75.0 mi") before any other route's callout is tried; if even that fits nowhere, no callout shows.
  A callout is chosen after every camera move that ends and after a change of the covered area,
  against the visible map area (the canvas minus the panel, sheet and dock). It must lie whole
  inside that area, off the map controls, any drawn endpoint name, the endpoint pins, every HOS stop
  glyph with its "30m" or "10h" badge and the selected route's High-or-worse checkpoint and cluster
  glyphs, and clear of the other callouts; otherwise it is dropped, never clipped: evidence always
  wins over route furniture. Route lines under a callout only count against a placement. Callouts
  already shown stay while they still fit, so a small pan does not move them. Through a camera move,
  a sheet snap included, they stay on their routes and stay drawn; they are only re-chosen when the
  move ends. While the full sheet leaves no visible map, nothing is chosen and the last choice
  stays, so the move back out of it still shows the callouts on their routes. An endpoint name takes
  the first side of its pin (right, left, below, above) that keeps it whole inside the visible map
  area, off the map controls and off the other pin and name; with none, it is dropped and its pin
  stays. Endpoint names use the short place form, and the room they add to a camera fit never takes
  the routes below the 85 % span: a name that would need more is dropped instead. Clicking selects
  the route; the rows are the keyboard equivalent, so the callouts are hidden from assistive
  technology.
- Checkpoints only on the selected route: risk-coloured markers with a white stroke and distinct
  shapes for High (triangle), Severe (diamond) and No Travel (octagon). Hit targets at least 24×24
  px. At low zoom thin Low first, then Moderate; never hide the first High-or-worse checkpoint, any
  No Travel checkpoint, HOS stops or endpoints. Overlapping Severe or worse markers cluster instead
  of dropping: a cluster takes the shape and colour of its worst member with a count from three
  members up (12 px with a halo), and tapping it zooms to its members. Glyphs are 10 px on phones
  and 12 px on larger screens.
- HOS stops: one neutral shape with a "30m" or "10h" text badge, never a weather shape. Origin is
  a solid dot and the destination a pin, each with its place name. Letters are reserved for
  routes.
- Estimated position: a heading-aware chevron on the selected route at the timeline's time,
  interpolated along the route geometry between the API's 10-minute track samples, stationary during
  modelled stops, always labelled "Estimated position" beside the chevron (UX.md item 23). The label
  takes the first side that keeps all of it inside the visible map area and off the endpoint names,
  route callouts, HOS badges, checkpoint and cluster glyphs and the map controls (tried right, left,
  below, above, then hanging off the chevron to either side below and above). When every side inside
  the visible map touches something, it takes a side whose only obstacles are route callouts (one
  that covers only unselected callouts first), and those callouts are hidden while the label covers
  them and come back 0.4 s after it moves on, so a label passing a callout does not make it blink;
  they are not re-chosen for it. Only when no side is clear even of everything else does it take the
  inside side with the least overlap of names, pins, glyphs, badges and controls and draw above it
  with its halo; the callouts it covers there are hidden too, so it is never drawn over a callout
  that is drawn. It is measured as drawn, so a larger text size makes it a larger box, and labels,
  callouts and names are laid out again when the text size changes, not only after camera moves. It
  is never clipped and never dropped, and it first appears once the initial camera fit has settled,
  so it is never painted under the panel while the camera moves. The marker's accessible name is
  that text. It parks at the destination after arrival. The map does not rotate or tilt, because the
  chevron's heading assumes north is up.
- Heatmap: smooth, with no visible cells at any zoom and soft corridor edges, drawn on the GPU
  as a MapLibre custom layer. All 49 frames are uploaded once as small textures at grid
  resolution (the grid is square in Web Mercator, so one quad covers it). Packing first applies
  one small separable Gaussian to the scalar field and corridor mask; the fragment shader then
  smooths them with a cubic B-spline normalised by the corridor mask, which also feathers the
  edge, and colours them from a ramp texture. Scrubbing changes a uniform: nothing is painted on
  the CPU per frame, and a hidden layer does no work. During playback adjacent hours crossfade; a
  paused frame is exactly one hour. Alpha follows meaning: on the risk layer Low is about a third
  of the theme cap, Moderate two thirds, High and above the full cap; the wind, rain and snow
  ramps start transparent at zero. In dark theme the storm scenario's map with the heatmap on
  keeps a mean relative luminance at or below 0.20.
- Clicking or tapping the corridor shows the exact returned value for that cell and hour with the
  frame time: "High, score 2.7 / 4" on the risk layer, the physical value and unit on the others.
  While open it follows the frame and the layer, and it anchors away from the panel and the dock.
  The keyboard equivalent: while the map has keyboard focus a crosshair marks the centre of the
  visible map; Enter or Space opens the same readout for the cell under it, arrow keys pan the map
  and the readout follows the centre, Escape closes it, and the readout text is announced politely:
  once when it opens and once when the map stops moving, in the one live region the readout owns,
  never while the frame changes. The crosshair shows only while there is a heatmap to read, and the
  map's accessible description says what Enter does. The readout opens beside the crosshair, and a
  centre outside the corridor reads "Outside the corridor" rather than closing it.
- Responses are keyed to the plan they were requested for; a heatmap that arrives for an older
  plan is discarded, and a new plan drops the previous heatmap from the cache and frees its
  textures.
- Switching theme migrates the overlay atomically (`setStyle` with `transformStyle` carrying our
  sources and layers, the custom layer re-added in the same style load), so routes never vanish
  in between.
- Hover sync on desktop (row and line, stretch and segment, marker and row); every hover has a
  click, tap and keyboard equivalent.

## Timeline dock

The forecast slider is also the trip's clock, so the dock shows both. It scrubs corridor forecast
time for the current plan and is never labelled as a departure control.

**Content.**

- Previous hour, play/pause, next hour (44 px targets), and the time: "Tue 2:00 PM CST" over
  "+8 h, origin time, UTC−6". Below 600 px the visible sub-line is only "+8 h"; the zone
  abbreviation stays in the clock and "origin time" with the UTC offset moves to the legend help,
  because the phone dock otherwise spends two lines repeating the same reference.
- The scrubber: hour ticks, labelled majors every 6 h, day names at midnight in the origin zone.
  Labels are placed only where they fit without touching, measured at the real text size: +0 h, then
  the end of the track ("+48 h", or "End" where only that fits beside +0 h), then day names, then
  the other majors by importance (every 24 h, every 12 h, every 6 h), so at larger text sizes the
  majors thin towards +24 h. A day name that collides with an inner major wins it (at 200 % on a
  phone that can cost +24 h), and no label ever overlaps another. On the track, for the selected
  route: the actual departure marker (frame 0 is the floored hour), shaded HOS stops, an arrival
  flag, and **checkpoint runs**: one thin bar per run of consecutive checkpoints with the same
  level, from the first to the last `eta_utc` in the run, coloured by that level (Low included, so
  every trip shows when it is sampled); a run of one checkpoint is a dot. Runs are never joined, so
  no time is invented between checkpoints of different levels. High, Severe and No Travel runs carry
  their shape at the run start, thinned by a minimum spacing that never drops the first Severe or
  worse. Per-checkpoint ticks overplot: a 9-hour trip at 25-mile spacing puts 23 checkpoints in
  under 80 px of a phone scrubber. Past +48 h the track ends with a labelled "End of forecast"
  boundary and nothing is extrapolated. The label row is one rem tall under a 32 px track, so it
  grows with the text size: at 200 % its labels sit below the track and above the legend and never
  draw over it (the scrubber is 44 px at 100 %).
- Layer control (Risk for 42,000 lb, Wind, Rain, Snow) and a show/hide heatmap control.
- Legend: Risk is a five-segment gradient with ticks at scores 1, 2, 3 and 4 and the five band
  names, plus the No Travel caveat in its help. Each name sits under its own segment while every
  name fits its segment's width at the current text size; otherwise the scale becomes a wrapped list
  of five swatch-and-name pairs, so a name never sits under another band's colour. Wind, Rain and
  Snow are single-hue continuous ramps (not the risk hues) with units and ticks at the thresholds
  from `GET /api/rules` for the current cargo, so wind is labelled "Sustained wind, levels for
  42,000 lb cargo" and its ticks move with the load rules. Only band edges are labelled: the last
  band reads open-ended ("45+"), or ">1.00" where the band below includes its upper edge (rain and
  snow Severe, SPEC §7.1; the threshold table then says "over 1.00") and the bar's far end carries
  no number, because a number there would read as a threshold. The caption "Corridor weather at this
  hour, not at checkpoint ETAs." is the first paragraph of the legend's help at every width, together
  with the origin-time/UTC-offset note and the longer note ("Covers the area around all routes. The
  chevron shows this plan's estimated position."). Desktop keeps the exact origin-time reference in
  the time readout, but even there the standing caption repeated the same mental model beside every
  frame; moving it one tap away shortens the dock without losing the caveat.
- When the frame differs from departure, a secondary action reads "Use Tue 8:00 PM CST as
  departure", visible in the dock itself, never only inside Frame data. On tablet, the
  phone-landscape side panel and desktop its slot is always reserved: at the departure frame it
  holds the quiet label "Plan from another hour" at the same height, so the dock keeps
  one height across all 49 frames and scrubbing never moves the sheet or refits the camera. Phones
  carry the action in the sheet's action bar ("Use Tue 8:00 PM as departure"), so their dock has no
  departure row. The time readout uses tabular figures in a fixed width for the same reason. It
  expands the form, fills that origin-local time and focuses the field; it never submits, and the
  current plan only becomes stale once the field changes.
- A "Frame data" disclosure gives the text equivalent for the committed frame: time and zone,
  highest corridor risk with its score, and maximum sustained wind, rain and snow, computed from the
  returned cells.

**Arrangement.** The dock picks its arrangement from its own measured width, not the viewport,
because the panel takes room from it, and in rems, so the widths below are for 16 px text and grow
with the text size (at 200 % a 1024 px viewport stacks the dock). From 600 px: two rows, 88 px at
1440×900 (the same at every hour; 128 px at 1024×768, where the row wraps): (1) transport, time and
scrubber; (2) the "Layer: Risk" dropdown, legend with its help, Frame data and the departure
slot, wrapping when they do not fit. From 1000 px the heatmap switch and the "Frame data" label sit
in row 2 too; narrower, the switch lives in the Layer popover and Frame data is an icon button named
"Frame data". Below 600 px: three rows, the same height at every hour. (1) previous, play and next
(44 × 44 px), the time, the two-line Layer button and the Frame data icon; (2) the full-width
scrubber; (3) the legend with all five names visible from 360 px without sideways scrolling, then,
on the 768 px tablet beside the panel, the departure slot: 177 px. A phone's dock
has no departure row (its action is in the sheet's action bar), so it is rows 1 to 3 without the
slot: a measured 133 px from 360 to 430 px and 149 px at 320 px. The time readout never takes more
than two lines from 390 px up: it is sized by an invisible copy of its widest reading ("Wed 12:00 AM
MST" over "+48 h, origin time, UTC−7"), so it never changes size. "End of forecast" is not in its
visible text (the scrubber's End of forecast boundary says it) but stays in the accessible text. At
360 px and below the readout has no room for the zone name beside the three transport buttons, Layer
and Frame data: it reads "Wed 6:00 AM" over "+8 h, MST", the rest ("origin time", the UTC offset,
"end of forecast") stays in the accessible text, and row 1 still holds every control; nothing wraps
onto a row of its own. Where the viewport is under 30 rem tall (480 px at 16 px text, so a 568 px
phone at 200 % text too, and phones in landscape) a stacked dock keeps two rows: the scrubber, and
one compact row with previous, play, next, the time and Layer, whose popover then opens with the
legend, then the layers, then Frame data, and shows a fade at its bottom edge whenever it scrolls.
It never drops to the scrubber alone, because the time and hour stepping are content, and no
arrangement lets the dock reach above the top of the screen. At the full sheet snap, where the sheet
covers the map, the dock condenses to the scrubber. The departure action is 44 px tall wherever it
is a button. Ramp layers (Wind, Rain, Snow) add a name and unit line above the bar, so those docks
are a line taller. No numeric score ticks sit under the risk gradient; the band names carry it.

**Behaviour.** All 49 frames load once; scrubbing makes no network requests and does not recreate
sources. Play never starts on its own, advances about 4 hours per second and stops at the end.
Shortcuts are scoped to the dock: Space or Enter on the focused play button, arrows step one hour on
the slider, Shift+arrows six, declared with `aria-keyshortcuts`. The plan renders as soon as `/plan`
returns; while `/heatmap` loads the dock shows a thin progress line, and if it fails only the dock
shows the error, in the legend's place on one line ("Corridor forecast unavailable" and Retry, with
the full message in its help), so the dock keeps its height.

## Visual system

**Type.** IBM Plex Sans with tabular figures on all data. Sizes are in rem, so a larger browser text
size scales text, rails and swap controls together instead of letting them collide. Roles: verdict
22/28 desktop and 20/26 phone, weight 600; route titles and primary numbers 16/24; primary evidence
14/20; secondary metadata 13/18; 12/16 only for non-critical captions. Section headings ("Routes",
"Itinerary") take a quiet label role, 13/18 weight 600 in the secondary text colour, so the verdict
and route titles carry the hierarchy. Weights 400, 500, 600. Units may be one step smaller than
their number but never below 12 px, and never in the lightest text colour when they disambiguate a
safety value. A button's label takes the role of its size: 14/20 at weight 500 (600 when primary) by
default, 13/18 for the compact ones (Layer, Frame data, Theme, the departure presets, the example
trip), 16/22 for Plan routes and Back to itinerary. The phone action bar's buttons are 14/18 so a
label may wrap to two lines inside 44 px; at 16/22 the second button could not.

**Spacing tokens.** 4 (number to unit, icon to label), 8 (related metrics), 12 (row padding on
phones), 16 (panel and row padding on desktop), 24 (between panel sections), 32 (only before a
new decision region). No ad-hoc values.

**Themes.** Light and dark, following the system with a manual toggle. Light: canvas `#F6F7F9`,
surface `#FCFCFD`, borders `#E4E7EC`, text `#0F172A`, `#475467`, `#667085`. Dark: canvas
`#0B0F14`, surface `#11161D`, borders `#232B36`, text `#E6EAF0`, `#A9B3C1`, `#8A95A5`. Both
meet WCAG 2.2 AA for text and 3:1 for meaningful non-text UI. Primary actions in ink (`#0F172A`,
inverted in dark); blue only for focus rings and links.

**Risk colour.** Semantic only, one token set per theme, used for lines, markers, legend glyphs
and the strip. Starting values to validate, not to accept blindly:

| Level     | Light     | Dark      |
| --------- | --------- | --------- |
| Low       | `#0F766E` | `#2DD4BF` |
| Moderate  | `#D97706` | `#FACC15` |
| High      | `#C2410C` | `#FB923C` |
| Severe    | `#B91C1C` | `#F87171` |
| No Travel | `#6B21A8` | `#A855F7` |

Moderate to No Travel must run in monotonic lightness in each theme, adjacent levels must stay
distinguishable under protanopia, deuteranopia, tritanopia and greyscale, and each must reach 3:1
against its surface. Measure the heatmap's risk stops as composited on screen: encoded-sRGB
source-over blending over the measured basemap at the layer's opacity, with Machado 2009
colour-vision-deficiency simulations applied in linear light. Lightness runs darker with severity in
light theme and lighter with severity in dark theme, monotonically and with adjacent bands at least
5 in CIELAB L* apart under normal vision, protanopia, deuteranopia and tritanopia. Each composited
stop stays within 15 degrees of its reference hue in OKLCH (teal, gold, orange, red or rose, violet
or lavender), composited Low keeps OKLCH chroma at least 0.02, and within those constraints the
weakest composited OKLCH chroma from Moderate through No Travel is maximised. Adjust values until
the check passes and record the results. Chips use neutral text on a tint (about 14% of the risk
colour mixed into the surface), not white text on every hue. The heatmap has its own colour and
opacity tokens per theme (`frontend/src/features/heatmap/ramps.ts`), separate from these: washes
under the lines, not strokes. Measured on the storm scenario at 1440×900 with the heatmap on, the
dark map's mean relative luminance is 0.059.

**Shape and depth.** Radius 6 px on controls, 8 px on floating surfaces, fully round only for
dots and the play button. Borders separate in-flow content; shadows only on surfaces floating
over the map, soft and low.

**Icons and motion.** Lucide, 16 px, 1.5 stroke, only where they speed up scanning. 150–200 ms
ease-out for panel changes, about 800 ms for map fly-to, nothing that plays on its own. Honour
`prefers-reduced-motion` element by element: the sheet spring, fly-to and heatmap crossfade
become instant, focus and state feedback stay. No universal `*` duration override.

## States and accessibility

- **First visit:** the continental US (about 24.5 to 49.5° N, 125 to 66.9° W) fitted with the same
  padding as a plan, so it is centred in the visible map area, the form and one sentence on what
  RouteCast answers.
  Concrete placeholders and recent places teach the fields; desktop alone has one quiet "Fill an
  example trip" link (the user still presses Plan routes). No sample map or fabricated route.
- **Planning:** feedback within 100 ms, the form stays visible, skeletons in the final layout, an
  honest status ("Planning truck routes and sampling weather at each checkpoint") and Cancel, which
  aborts the request and restores the last completed plan (or the editable form) with "Planning
  cancelled". The status and Cancel always sit where the user is looking: on a phone the sticky
  action bar shows them in place of Plan routes while the request runs, and "Planning cancelled"
  appears in that same place, never after the form. A submit while the browser reports no connection
  shows the No connection error at once instead of a request that hangs, and so does a connection
  that drops under a running request (the browser's `offline` event). On wide layouts the same
  status, Cancel and "Planning cancelled" sit where Plan routes sits, at the end of the form, and
  that place is scrolled into view, so the confirmation is visible after the form is restored. After
  8 s the status adds "Long trips sample more weather points." No invented stage progress: `/plan`
  is one request. A new submit aborts any request still running.
- **Errors:** inline, specific and actionable. The API message verbatim, the failed stage named
  from the error code (routing, weather, geocoding), all inputs kept, Retry where it can help,
  and the retry delay for rate limits. Validation errors sit under their field. No connection
  is distinguished from a service error: the heading "No connection" over "Your inputs are kept
  on this device. Try again when you are back online."
- **A chunk that fails to load** (the plan's views and the map are lazy chunks; a deploy replaced
  the page's files, the connection dropped) shows "RouteCast could not finish loading" with a Reload
  button instead of a blank page. The draft is kept on the device.
- **Offline:** a service worker (`vite-plugin-pwa`, app shell only, never `/api/`) lets a reload
  without a connection restore the stored plan; the heatmap then shows its retryable error.
- **No Travel** is a result, never an error state. **Fewer than 3 routes** is stated once.
- **Announcements:** a polite live region for planning progress and "Results ready"; errors are
  announced. On a failed submit, focus moves to the first invalid field, including a field the
  server's error names (checkpoint spacing focuses its selected option); on success from a keyboard
  submit, focus moves to the results heading.
- **Focus order:** the panel or sheet comes before the map in the DOM, and map attribution is
  the compact "i" control at every width, so the first Tab stops are the product's own. The
  map's focus ring is drawn inset on the visible map area, never on the canvas edge under the
  panel, sheet or dock (2 px in the focus colour, along the visible area's own edges). Map
  controls sit inside the visible map area; when the sheet covers the map they are inert. The zoom
  buttons need 96 px of visible map and the credit 140 px (it sits above whatever covers the map);
  with less, that control is hidden and inert, and the panel footer repeats the credit.
- **Stability:** cumulative layout shift stays under 0.1 on phone and desktop. A shared link on a
  phone shows only a planning card until the answer is in, and the plan is adopted in a transition
  after the views it needs have loaded, so the sheet, dock, forecast strip and answer appear in one
  frame at their final size and push nothing aside. The sheet is placed for its answer in the commit
  that brings it, the heading font is preloaded, and the map credit follows the sheet by transform.
  The sheet scroller ends at the action bar instead of running under it, and an error with its Try
  again is scrolled into view above the bar and kept there while the layout above it settles.
- **Long content:** every row and callout has `min-width: 0`, wraps names to two lines, and
  truncates only with the full text available on focus or tap.

## Writing

Sentence case. Plain, factual, short. Risk levels are always written exactly as Low, Moderate, High,
Severe and No Travel. Numbers carry units and keep the API's precision, never re-rounded: 42,000 lb,
37.6 mph, 0.30 in/hr, 851.4 mi, 13 h 22 m. Clock times and durations are rounded to the nearest
minute, and a difference is always taken between the shown values, so departure plus trip time
gives the shown arrival and subtracting two shown trip times gives the shown difference.
Accessible names are joined from their non-empty parts with normal punctuation ("Route C, via
I-70 & East Highway 6, recommended, maximum No Travel"), and counts agree in number ("plus 1
hour"). Times always carry a zone; the first time in a view whose
zones differ also carries the UTC offset. Use "Today" and "Tomorrow" where they help. Never write
"safe" or "safe to travel". Separate facts with layout (columns, lines, labels), not with strings of
middle dots or spaced dashes. No exclamation marks, no emoji, no marketing language.

## Building blocks

Use proven, maintained libraries for interaction-heavy pieces; style every one of them with the
tokens above so no library's default look survives.

| Need                                                                                                                              | Use                                                                                                                     | Why                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Place search, date/time in the origin zone, slider, segmented controls, radio group, switch, disclosure, tooltip, popover, dialog | `react-aria-components` with `@internationalized/date`                                                                  | The most complete accessible set, including floating date and time values and a touch-ready slider                                                                                                                                                                    |
| Map engine                                                                                                                        | `maplibre-gl` with the existing `MapController` (GeoJSON sources updated via `setData`)                                 | Already fast and owned by us                                                                                                                                                                                                                                          |
| Map DOM pieces: controls, popovers, markers                                                                                       | Evaluate `mapcn` (shadcn-style MapLibre components); adopt where it removes custom code without fighting the controller | Maintained, built directly on MapLibre                                                                                                                                                                                                                                |
| Phone bottom sheet with snap points                                                                                               | Own component on Motion: one animated `height` is the whole geometry                                                    | `react-modal-sheet` translated a full-height container inside a clipped root, so focus or `scrollIntoView` scrolled the root and left the sticky bar off screen (measured: container top −45 px after opening detail, −462 px after a resize); `vaul` is unmaintained |
| Motion                                                                                                                            | `motion`                                                                                                                | Sheet physics and the few deliberate transitions                                                                                                                                                                                                                      |
| Icons                                                                                                                             | `lucide-react`                                                                                                          | One consistent family                                                                                                                                                                                                                                                 |
| Type                                                                                                                              | `@fontsource-variable/ibm-plex-sans`                                                                                    | Self-hosted                                                                                                                                                                                                                                                           |
| Long lists                                                                                                                        | `@tanstack/react-virtual`                                                                                               | Expanded checkpoint lists                                                                                                                                                                                                                                             |
| Offline app shell                                                                                                                 | `vite-plugin-pwa` (Workbox `generateSW`, no manifest)                                                                   | Precaches the hashed build so an offline reload can restore the stored plan                                                                                                                                                                                           |

Do not add a full component kit (MUI, Chakra, Mantine, Ant) or shadcn's stock theme: each brings
a recognisable default look.

## What this must never look like

The visual tells of a generated UI, all banned: gradients outside data ramps and legends;
glassmorphism or backdrop blur; shadows on in-flow cards; cards inside cards; coloured icon
tiles; emoji; decorative illustrations; badges on things that are not statuses; all-caps or
tracked-out eyebrow labels; meta strings joined with middle dots; labels built as "Word —
fragment"; everything centred; radii above 8 px; text below 12 px; low-contrast grey on grey;
uniform padding with no hierarchy; a spinner as the only loading state; toasts for things that
belong inline. Run `impeccable detect` on `frontend/src` and on the running page; it must come
back clean.
