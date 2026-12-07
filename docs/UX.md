# RouteCast UX brief
This is the product and UX yardstick for RouteCast's interface. It respects `docs/SPEC.md` and `docs/API.md` as fixed contracts, and is based on the cited research rather than the current UI. Bracketed numbers refer to Sources.

## 1. Users and context of use

### Persona A — over-the-road driver, parked with a phone
Company drivers and owner-operators differ in who pays tolls, fuel and time, and therefore in route trade-offs; interviews used in truck route-choice research were conducted at rest areas and truck stops, not in office-like settings [4].
Drivers use phones for practical job information such as directions, maps, fuel and employer communication [3].
The primary RouteCast session is immediately before departure or during an HOS stop, often on a 360–430 px wide phone in a cab or truck stop, sometimes at night or with intermittent coverage; road-weather users value information immediately before departure and en route [5][13], while irregular, unpredictable long-haul schedules make fatigue a normal design condition [3].
FMCSA prohibits handheld phone use, texting and multi-button dialing while operating a CMV; visual-manual phone tasks are especially risky [1]. Night glare measurably degrades detection and steering performance [7], and rural dead zones remain a real operational constraint even if the best available connectivity survey is vendor-sponsored rather than definitive [6].
Top jobs, in order:

1. Decide which route to take and whether to leave at the planned time, in one parked session.
2. See where and when High, Severe or No-Travel conditions will be encountered, and whether the load-specific wind rule changes the answer.
3. Know the arrival time and where the simplified HOS model inserts breaks, without confusing those modelled points with verified truck parking.
4. Keep enough evidence to discuss the choice with a dispatcher or rely on it if connectivity drops.

### Persona B — fleet dispatcher or planner at a desk
Dispatchers plan further ahead, compare corridors across state lines, coordinate with drivers and weigh delivery commitments. In the Clarus commercial-operator focus groups, fleets wanted weather 12–24 hours before departure; information was shared between dispatchers and drivers, and changes were often joint decisions [5]. Their device is usually a wide desktop or laptop screen, but the output must still be explainable over a phone call to a driver who cannot safely read while moving. Truck routing research also shows that travel time is only one factor; employment terms, tolls, fuel responsibility and reliability alter preferences [4].
Top jobs, in order:

1. Compare all viable routes side by side and defend the recommendation with the first decisive criterion, not a black-box score.
2. Identify the hazardous miles and departure window that drive the decision.
3. Estimate driver arrival and HOS impact for a multistate trip whose local times cross zones.
4. Spot when every option is unacceptable and a delay, not a route choice, is the safer decision.

## 2. Decision and information hierarchy
Use **answer first, evidence second, detail on demand**. The order is safety significance, not data availability. Operators already cross-check NOAA/NWS, radio and DOT sources, so RouteCast should be a transparent evidence layer rather than claim sole authority; current timestamps, consistent rules and exact physical values build appropriate trust, while black-box scores and false precision invite appropriate skepticism [5][14]. The resulting order is:

1. **Action:** recommended route and whether departure should be delayed. Show the API headline, advisory, winner, arrival and first Severe-or-worse checkpoint.
2. **Route choice:** No-Travel, Severe and High miles; average risk; trip time; arrival; then toll, highway and ferry flags. This mirrors the fixed recommendation tuple and prevents a faster route from visually beating a safer route.
3. **Hazard location and timing:** mile, map position, forecast-at-ETA time, level, drivers and weather values. This is what lets the user avoid or prepare for the actual exposure [8][11].
4. **Load applicability:** cargo weight, sustained wind, gust context, and the exact load rule when it fires. Wyoming's weight-based wind restrictions use gross vehicle weight, so mixing cargo and gross weight would create a dangerous misunderstanding [12].
5. **Schedule feasibility:** trip time including modelled 30-minute breaks and 10-hour rests, with local times and the simplified-model caveat [2].
6. **Confidence and limits:** generation time, providers, checkpoint spacing, and a plain statement that RouteCast uses forecast weather, not observed pavement, closures, visibility, traffic or official advisories. Road-weather users value timely information but trust is earned; Clarus users scored need 8.5/10 and trust only 7.1/10 [5], while forecast uncertainty affects acceptance of weather-based routing [14].

## 3. Screen-level guidance

### Input form

- Make the first screen a planning form, not a general weather map. Required fields are origin, destination, departure date/time and cargo weight. On a 390×844 phone these four fields and the submit control must be visible without scrolling; put interval and HOS in an “Options” disclosure. Default HOS on per the contract; default interval to 25 miles because it localizes hazards without multiplying the checkpoint list on a phone.
- Use autocomplete for places with visible waiting/result feedback within 1 s of a qualifying query, recent input reuse within the session, numeric keyboard for weight, and preserve all input after validation or upstream errors. Typing is costly in the mobile, fatigue-prone context; the driver should not re-enter a long itinerary because one upstream failed.
- Label the field **“Cargo weight (lb)”**, add “not gross vehicle weight” and the valid range (1–80,000 lb), and show the returned gross weight in the result evidence. WYDOT's public wind rules use GVW, while RouteCast's rules use cargo weight; the UI must make that distinction explicit [12].
- Label departure as **“Departure time at origin”** and show the resolved origin zone after geocoding. Never present it as device time: a dispatcher may be in another state. Show the valid window — from 1 hour in the past through 7 days ahead — so users do not discover it through an error.
- Explain HOS in one sentence: “Simplified fresh-driver estimate, not compliance proof: 30-minute break after 8 driving hours; 10-hour rest after 11.” The expanded limitation must say that the 14-hour window, weekly limits, fuel stops and parking availability are not modelled.
- Include one parked-use reminder near the primary action: “Plan while parked — not turn-by-turn navigation.” This aligns the product with FMCSA handheld restrictions and its non-navigation scope [1].

### Results and recommendation

- The first answer is the recommendation card. It contains the API headline verbatim, the advisory banner when present, route id/name, maximum level, first Severe-or-worse checkpoint (mile and local ETA) when present, arrival, trip time, exposure stat tiles and one-sentence rationale (on narrow layouts the rationale may be one tap away). Do not add standalone safety badges or upgrade comparative language into an absolute claim: when `advisory` is `severe` or `no_travel`, visually pair the API headline with its advisory message and use words such as “lowest exposure” in UI-generated supporting copy.
- At 390×844, without scrolling, show at least: headline/advisory, recommended route id and name, arrival with zone, No-Travel/Severe/High miles, first Severe-or-worse checkpoint mile and ETA when present, and either the map preview or a compare control. At 1440×900, the recommendation rationale, all returned route cards and the map must fit in the first viewport.
- Show “Only N distinct truck routes found” whenever `routes_returned` is less than requested. This is a data limitation, not an error, and must not look like missing UI.
- Keep provider, generated time and the submitted input snapshot (origin, destination, departure, cargo weight, interval and HOS) visible in a small “Forecast basis” affordance. Freshness matters because users already compare multiple sources and trust current, consistent information more than opaque predictions [5][13].
- After results exist, editing an input must not mutate that snapshot. Mark the results as belonging to the previous inputs and show “Inputs changed — replan” until submission; silently mixing old results with new controls would destroy trust in a safety decision.

### Route comparison

- Sort cards by recommendation `rank`, not provider order. Badge the winner “Recommended”; use route letter and `via …` name consistently in cards, map and checkpoint list.
- In each card show the essentials first: maximum level, No-Travel miles, Severe miles, High miles, trip time including breaks and arrival. First High-or-worse checkpoint, average risk as `x.xxx / 4`, drive time, distance and flags remain in the card; on narrow layouts they may sit behind a details disclosure. The first three exposure figures are safety evidence; average risk is explanatory; time is the tie-breaker, not the lead.
- For non-winners render the API's first separating comparison verbatim under the metrics. This gives the driver a defensible reason and gives the dispatcher language suitable for a phone call.
- Selecting a card, route line or checkpoint list row must synchronize all three. Hover may preview on desktop, but every hover capability needs a tap/click and keyboard equivalent because the primary mobile context has no hover.
- Do not hide the trade-off behind a single score. Truckers weigh safety, cost, pay and reliability differently [4]; RouteCast recommends by its fixed rules but must still expose the evidence.

### Map: routes, risk, checkpoints and rest stops

- Start fit to all routes and endpoints. Emphasize the recommended route by width and opacity, not by hiding alternates; Google Maps' durable pattern is a best route plus visible alternatives because user preferences can legitimately override the algorithm [15].
- Colour checkpoint attribution windows by level. Because risk is ordinal, use an ordered sequential ramp validated in colour-vision-deficiency simulations rather than a red/green categorical set [27][28]; on the light Positron basemap, pale low-risk segments need a darker casing rather than being allowed to disappear. Use the same ramp in cards, legend, checkpoint chips, route segments and heatmap. Colour is never sufficient alone: pair it with text in the legend, distinct checkpoint glyphs, and a heavier or patterned treatment for Severe and No Travel [25][26].
- Show checkpoints only for the selected route at first; alternate routes keep their risk-coloured lines but not every marker. Dense markers would obscure the corridor comparison and increase glare-prone visual clutter.
- Provide a text checkpoint list in mile order for the selected route, with a High-or-worse filter. This is the non-visual equivalent for small screens, screen readers and situations where the map is too dense to inspect safely.
- A checkpoint popover or bottom sheet shows: mile, attribution window, local ETA with zone, description/temperature, sustained wind, gust, rain, snow, level, drivers and summary. Label wind as **“sustained wind — used for classification”** and gust as context; users often see gust-first weather products, but RouteCast's fixed rule uses sustained wind.
- When a load rule fires, state the exact rule and input: for example “Load rule applied: cargo 42,000 lb exceeds the strict 40,000 lb threshold for 35–44 mph sustained wind.” This is more trustworthy than a generic red icon because it lets an experienced driver reconcile the output with what they know [5][10].
- Render HOS break/rest symbols distinctly from weather checkpoints. Label them “modelled HOS stop” and include “not verified parking”; their detail or adjacent information affordance repeats that the simplified timeline is not compliance proof. Truck-specific products make parking availability central [16], so omitting this caveat would invite a false inference RouteCast does not support.
- Do not add traffic, closure, bridge or community POI layers that the API does not provide. FMCSA warns that non-commercial navigation can omit CMV restrictions [9]; implying otherwise would overstate the product's authority.

### Heatmap and 0–48 h timeline

- Treat the heatmap as evidence for the chosen departure window, not as the primary answer. Explain in the legend/help that each frame is corridor weather at one valid time across the whole corridor, while the moving estimated-position marker is what links it to the truck's ETA. Render the recommendation as soon as `/plan` arrives; load `/heatmap` asynchronously and never block the route decision on it.
- Default to the risk layer, labelled with the entered cargo weight, because it answers “where is the worst exposure for this load?” Provide clearly labelled wind, rain and snow layer toggles for evidence. Wind deserves first-class access because high-profile vehicles are vulnerable to crosswinds and blow-over risk [10][11][22][23].
- Pin the timeline and legend together at the bottom, the pattern proven by time-scrubbing forecast maps [21]. Include play/pause, previous/next hour, the elapsed hour (`+14 h`) and the frame time. Playback never starts automatically; play is an explicit parked-user action. Do not hide time-step or playback controls inside expert panels; Windy's buried 1 h/3 h control has caused documented user confusion [19].
- Use the origin's local zone as the single timeline reference because departure input is origin wall time and the dispatcher's device zone may be irrelevant. Format it explicitly, for example `+14 h · Tue 8:00 PM CST UTC−6 (origin time)`, and mark actual departure on the timeline because frame 0 is the floored hour and can precede it.
  Checkpoints, rest stops and arrival use their own API-supplied location zone with the abbreviation visible. Do not show raw UTC `Z` as the primary representation.
  When zones differ, the first timestamp in a view includes abbreviation and UTC offset; later repetitions in the origin zone may omit the abbreviation when that zone is unambiguous, while times in another zone still carry theirs. The exact IANA zone remains available in detail. This adapts the clearer parts of Drive Weather and Ventusky, which distinguish timeline and location times [18][20].
- Prepare all 49 frames once. Scrubbing must neither issue network requests nor recreate map sources; perceived direct manipulation requires response near 100 ms [29].
- Label the heatmap as a union corridor around all returned routes; it must not imply route-specific weather data the API does not provide. Selecting a route changes the emphasized line and estimated-position marker, not the underlying corridor or its values.
- Overlay the API track position at the frame time while the truck is within its trip, interpolating along the route geometry between the 10-minute samples rather than implying false precision, and keep it stationary during modelled HOS stops. Label it “estimated position”, never live GPS, and remove or clearly park the marker after arrival.
- Do not label the heatmap control a departure-time slider: it scrubs corridor forecast time for the current plan. The user may identify a better window here, then edit departure time and submit a new plan; the post-inspection action should focus the prefilled departure field, not imply that scrubbing already replanned the trip. Because leave-now-or-wait is a primary decision, keep the prior plan's headline metrics available as a labelled departure comparison after replanning, without overlaying stale geometry or weather as current.
- If arrival is beyond +48 h, show an explicit end-of-forecast boundary and do not extrapolate weather or truck position beyond the final frame.
- Heatmap colour interpolation must not invent precision. Keep the five-level legend visible, make cells outside the corridor transparent with soft edges, expose exact returned cell values and units on hover/tap, and keep opacity/z-order balanced so routes, checkpoints and No-Travel segments remain unambiguous.
- If heatmap loading fails, keep the complete route answer on screen and show a local heatmap error with retry. A corridor can cross coverage dead zones [6]; losing already retrieved evidence is worse than degrading one layer.

### Checkpoint detail

- The detail view is evidence, not a second dashboard. Lead with level and one-line API summary, then the factor table (wind/rain/snow), then time/place metadata. Raw continuous score is optional advanced detail; the ordinal level and physical values carry the decision.
- Use fixed labels `Low`, `Moderate`, `High`, `Severe`, `No Travel` — never backend snake case, numeric-only colours, or synonyms such as “extreme” that are not in the rules. Because No Travel sounds authoritative, its detail or legend copy must say “modelled risk, not a legal prohibition or official closure”.
- Rain and snow rates must include `in/hr`, with snow labelled snowfall rate rather than accumulation; wind and gust `mph`; temperature `°F`; cargo `lb`. Precision follows the API rounding; do not add decimal places that imply unsupported accuracy.
- State “forecast at estimated arrival” beside the ETA. This is the core mental model that route weather products use to replace manually checking city forecasts [17].

### Empty, loading, error and no-travel states

- Empty state: one sentence explaining what RouteCast answers, the four required inputs, and no sample map or fabricated route. Samples would violate the product's no-synthesized-data rule and can be mistaken for a real plan.
- Loading: keep the form visible, describe the work honestly and offer cancel. `/plan` is a single request, so the UI cannot know its stage and must not invent one. Show immediate feedback within 100 ms, change the status before 10 s so it never sits unchanged, and never show a bare spinner; target a readable recommendation within 10 s on the reference network because that is the established attention boundary [29].
- Validation errors appear beside their fields in plain language and preserve input. `no_route` offers editing of origin/destination; upstream and timeout errors show the API message verbatim, name the failed stage, and offer retry; rate limiting shows the retry delay.
- No Travel is a result state, not an exception. It gets the strongest visual treatment and a delay-oriented action that returns to a prefilled departure field, but the routes remain inspectable so the user can judge evidence and use the timeline as evidence before replanning. If the verbatim advisory mentions the forecast slider, adjacent helper copy must clarify that scrubbing inspects the current plan and does not itself change departure.
- If connectivity is lost after a plan loads, retain the plan and display its generation time. Do not clear the screen or auto-retry in a way that destroys the last usable evidence.

### Mobile vs desktop and lighting

- Mobile: one-column flow with recommendation first, comparison cards second, map third, details in a bottom sheet. Primary actions sit in the lower half of the viewport for one-handed use. Do not shrink a desktop table into horizontal scrolling.
- Desktop: persistent left column for inputs/recommendation/comparison and a large map on the right. Use the width for simultaneous comparison, not denser weather controls; dispatch decisions are comparative and conversational [5].
- Support a high-contrast dark theme and avoid large pure-white surfaces. Night mode is a standard trucker-product expectation [16], and glare/dark adaptation make low-contrast themes a safety-relevant usability issue [7].
- RouteCast is a planning surface. Do not add alarms, attention-seeking motion, gestures or layouts that invite interaction while the vehicle is moving; nothing in the interface should depend on continued visual attention [1].

## 4. Patterns to adopt and anti-patterns to avoid
Adopt:

- **Weather at the truck's ETA along the route** — the central useful pattern in Drive Weather [17]. It answers “what will I drive into?” rather than “what is the weather in a city?” Pair it with inspection of alternate departure windows, but do not mislabel a forecast scrubber as a replanning control.
- **Best route plus visible alternatives on one map** from Google Maps [15], adapted so RouteCast's winner is safety-ranked and alternatives remain inspectable.
- **Bottom timeline fused with its legend** from forecast-map products [21], because the scale must be visible exactly where the user manipulates time.
- **Location-local timestamps with explicit zone labels** [18][20], tightened to use origin time as the single trip timeline reference.
- **Truck-specific operational context** from Trucker Path: parking/stop awareness and night mode are expected baseline patterns [16]. RouteCast must borrow the clarity, not invent unavailable POI data.
- **Wind as a first-class hazard**, as in truck navigation products with wind overlays or alerts [22][23] and official high-profile-vehicle guidance [10][11].
Avoid:

- **City-forecast or current-weather framing.** The user needs forecast conditions at future route positions; Drive Weather's product exists because static city forecasts do not answer that question [17].
- **Black-box recommendations.** Trust in road-weather tools lags perceived need [5], and forecast uncertainty makes unexplained rerouting harder to accept [14].
- **Hover-only evidence, hidden time controls, or expert-layer clutter.** A Windy user thread shows buried timestep controls are easy to miss [19]; drivers need direct, parked interaction.
- **Red/green or colour-only severity coding.** It fails common colour-vision deficiencies and washed-out cab displays [25][26][27].
- **Overclaiming.** Do not imply pavement state, closures, official advisories, parking availability or protection from the need to slow down. FMCSA attributes a substantial share of large-truck crashes to driving too fast for conditions, and NWS winter guidance tells drivers to check conditions and change plans when travel is hazardous [8][30].
- **Fabricated continuity.** Do not fabricate the third route, missing weather, offline updates or a travel-safe state. Explicit uncertainty is safer than false precision.

## 5. UI acceptance checklist
A reviewer must be able to test every item in a browser. “Reference mobile” means 390×844; “reference desktop” means 1440×900.

**Answer and comparison**

1. On reference mobile, the first results viewport contains the recommendation headline, any advisory, winning route id/name, arrival with zone, No-Travel/Severe/High miles, first Severe-or-worse checkpoint when present, and a route or compare action without scrolling.
2. On reference desktop, recommendation rationale, all returned route cards and the map are visible in the first viewport without scrolling; when the plan carries a Severe or No Travel advisory, the advisory takes precedence and at least the recommended and runner-up cards are fully visible.
3. Cards are sorted by API recommendation rank and exactly one card is labelled “Recommended”.
4. Each non-winner shows the API comparison sentence with both values or the time difference.
5. Each card shows maximum level, all three exposure mileages, trip time and arrival; first High-or-worse checkpoint, average risk to three decimals with `/ 4`, drive time, distance and toll/highway/ferry flags with units remain in the card, behind a details disclosure on narrow layouts.
6. Departure is labelled origin time; arrival destination time; checkpoint/rest times their location time. When zones differ, the first timestamp in each view has a zone abbreviation plus UTC offset or exact IANA zone; repetitions in an unambiguous origin zone may omit the abbreviation, while other zones keep theirs and the exact zone remains available in detail.
7. Severe/No-Travel results use the API advisory wording, never the unqualified phrases “safe” or “safe to travel”, and identify No Travel as modelled risk rather than a legal prohibition or official closure.
8. When fewer than three routes return, “Only N distinct truck routes found” is visible once.

**Map and checkpoints**

9. Initial map fit includes every returned route plus origin and destination without manual zoom.
10. Selecting a card, route line or checkpoint row highlights the same route/point everywhere in ≤100 ms and never requires hover.
11. The five risk levels are present in a text legend; Low through No Travel are distinguishable without reading a tooltip.
12. Risk meaning is redundantly encoded by text plus colour, and Severe/No Travel have a distinct shape, symbol or line treatment.
13. Checkpoint detail exposes mile, window, local ETA date/time, description, temperature, sustained wind, gust, rain, snow, level, drivers and summary.
14. Wind detail explicitly says sustained wind drives classification and gusts are contextual; any fired load rule states cargo weight and the exact strict threshold.
15. HOS stops show type, mile, start/end local times and “modelled HOS stop — not verified parking”; the compliance-proof caveat is visible or one tap away.
16. Every map checkpoint and rest stop has an equivalent keyboard-focusable row in a list or table.

**Heatmap and performance**

17. The timeline displays elapsed hour, frame date/time in origin-local time with zone label/UTC offset, the actual departure marker, and an explicit boundary if the trip extends beyond +48 h.
18. Play/pause, previous hour, next hour and the slider are keyboard operable with visible focus.
19. The legend is adjacent to the timeline, identifies all five risk bands or the active layer's units, and states that frames show corridor weather at one valid time rather than per-ETA checkpoint weather.
20. After initial heatmap load, scrubbing all 49 frames issues zero network requests.
21. Using browser performance tooling, slider input-to-painted-frame median is ≤50 ms and p95 ≤100 ms.
22. Risk, wind, rain and snow layers are switchable; the estimated-position marker follows the selected route, and tapping/clicking a corridor cell shows the exact returned value with its unit.
23. At every in-trip frame inside the 0–48 h forecast, estimated truck-position markers are visible and labelled as estimates; route lines, checkpoint markers and No-Travel treatments remain visible rather than being hidden by heatmap opacity or z-order.
24. If `/heatmap` fails, the complete `/plan` result remains visible and only the heatmap region shows a retryable error.
25. On a cache-miss test network throttled to 20 Mbps down and 100 ms RTT, p75 time from submit to a readable recommendation is ≤10 s, even if the heatmap is still loading.
26. Text input and control feedback paint in ≤100 ms; autocomplete shows a waiting or result state within 1 s of a qualifying query.

**Input and states**

27. On reference mobile, origin, destination, departure, cargo weight and submit are visible before scrolling; interval and HOS are discoverable under Options.
28. The weight field says “Cargo weight (lb)”, “not gross vehicle weight” and the valid range; result evidence echoes submitted cargo weight and returned gross weight.
29. Departure help text says the time is wall-clock at the origin and displays the resolved zone; result evidence echoes the submitted departure time.
30. Validation errors are inline, human-readable, and leave all valid input intact; editing an input after results marks the results as belonging to the previous inputs until replanned.
31. Loading begins with immediate feedback that describes the work, provides cancel, invents no stage progress for the single `/plan` request, and changes its status before 10 s so it never sits unchanged.
32. API errors show the returned message verbatim, identify the failed stage, preserve inputs, and provide retry when appropriate; No Travel never renders as an error.
33. Losing connectivity after a successful plan does not clear or fabricate result content; retained content displays its generation time.

**Accessibility and responsive behaviour**

34. Text contrast is at least WCAG 2.2 AA 4.5:1 (3:1 for large text), and meaningful non-text UI has at least 3:1 contrast [24].
35. Every UI-control pointer target is at least 24×24 CSS px; dense map pins may use WCAG's essential-position exception only when equivalent rows exist. Primary mobile actions and timeline controls are at least 44×44 CSS px [25].
36. The full planning and inspection flow is operable by keyboard, focus order is logical, focus is visible, and dynamic result/error status is announced to assistive technology.
37. In protanopia, deuteranopia and tritanopia simulations, the five risk swatches remain ordered and distinguishable, and the full UI remains understandable with colour removed [26][27][28].
38. Dark theme preserves the same contrast and risk ordering; reduced-motion settings disable autoplay and nonessential animation.
39. At 320–390 px widths and 200% text zoom there is no horizontal page scroll or loss of content; rotating or resizing the browser does not lose selected route, checkpoint or timeline state.
40. No UI copy instructs or encourages use while driving; the parked-use/non-navigation notice is visible before submission.

## 6. Sources

1. https://www.fmcsa.dot.gov/driver-safety/distracted-driving
2. https://www.fmcsa.dot.gov/regulations/hours-service/summary-hours-service-regulations
3. https://pubmed.ncbi.nlm.nih.gov/27807256/
4. https://doi.org/10.3141/2354-12
5. https://ntlsearch.bts.gov/ntl/md.do?id=43201
6. https://www.dcvelocity.com/articles/54427-off-the-grid-and-into-harms-way
7. https://doi.org/10.1518/001872000779656453
8. https://www.fmcsa.dot.gov/safety/driver-safety/cmv-driving-tips-too-fast-conditions
9. https://www.fmcsa.dot.gov/ourroads/tips-truck-and-bus-drivers
10. https://doi.org/10.21949/1502960
11. https://www.weather.gov/safety/wind-during
12. https://dot.state.wy.us/home/travel/wyoming-wind.html
13. https://doi.org/10.3141/1745-06
14. https://doi.org/10.1109/sccc.2017.8405124
15. https://maps.googleblog.com/2009/05/would-you-like-some-extra-suggestions.html
16. https://truckerpath.com/trucker-path-app
17. https://driveweatherapp.com/
18. https://driveweatherapp.com/support/
19. https://community.windy.com/topic/33493/where-is-the-1h-3h-setting
20. https://www.ventusky.com/faq
21. https://my.ventusky.com/guide/help/user-guide-7/
22. https://help.randmcnally.com/product/overdryve-8-pro-2
23. https://www.garmin.com/en-US/p/1281534/
24. https://www.w3.org/TR/WCAG22/
25. https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum
26. https://www.w3.org/WAI/WCAG22/Understanding/use-of-color
27. https://jfly.uni-koeln.de/color/
28. https://colorbrewer2.org/learnmore/schemes_full.html
29. https://www.nngroup.com/articles/website-response-times/
30. https://www.weather.gov/wrn/getting-traction
