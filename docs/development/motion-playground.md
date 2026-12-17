# Cozy Commander motion playground

An isolated experiment for #135 and the PO feedback on PR #136. This does **not**
change `docs/product/frontend-redesign.md` or implement #134. Production adoption
requires a separate PO decision/specification, recorded under the
[visual design guidelines](../product/visual-design-guidelines.md) where it
establishes a reusable design rule. Experiments are not approvals. No production routes, GameEditor,
game details, production backend or persistence changes are involved. The frame experiment
added in #140 reuses the authenticated read-only lookup described below.

## Open locally

```sh
cd frontend
npm ci
npm run dev
```

Open **http://localhost:5173/dev/lounge.html** (or the private forwarded Vite URL).
Lounge and Mana work without a backend or login. Commander-Rahmen requires the
regular application session and online lookup (see below). The ordinary build
imports/emits neither this HTML nor its code/assets. `/dev/theme.html` remains separate. Do not add either to build inputs.

The signed-out **Open Tech Playground** link is available in development and
hidden in production builds. The signed-in app has no Playground entry (#191); use the
direct development URL above when signed in.

## Starting-seat astrolabe (#541)

Open `/dev/lounge.html` and choose **Astrolabium**. After page load, this
experiment uses only local sample games. The dial shows the last 20 games
of the selected table size, or fewer when the sample is shorter. Select a
seat to read its win rate. Expand the cream summary for the winner breakdown.
Try five players and seat three for a measured zero, or six players for a draw.

Tap a numbered gear or focus it and press Space or Enter. The gold,
underlined hub marks the requested player count and the statistics change
immediately. The diamond below the gears travels one notch per seating
step. Neighbouring wheels turn in opposite directions while their numbers
stay upright. The diamond and seat share a single catch, so enabling
**Mechanisches Klicken** gives one click per step. Reduced motion moves
both controls to the final state immediately and silently.

Each intermediate layout takes
220 ms to redistribute the seats, 180 ms to move one seat and 40 ms to settle.
The default 2 → 6 transition therefore takes about 1.76 s. The shared clock
caps progress at 32 ms per frame, so stalls may extend that duration.
**Mechanik einstellen** tunes the next transition. Sound and vibration are
independent, off by default and local to this experiment. A browser can
accept a vibration request even if the device has no actuator.

### Repeatable phone check

1. Use a secure browser context on the phone. Record the device, OS, browser,
   screen refresh rate, viewport, motion preference, timing and feedback settings.
   Begin at the defaults with reduced motion off.
2. Repeat 2 → 6 → 2 twice, allowing each change to finish. Check for four
   separate reposition-and-catch steps each way. Watch for readable upright
   labels, finger-sized controls and distinct pauses. In a performance trace,
   compare the transition durations and frame intervals against the display
   refresh period (about 16.7 ms at 60 Hz). Record stalls separately from
   intentional pauses.
3. Tap 6 from 2 and select 5 while seat 4 extends. The seat and diamond
   should continue without a second rotation or a missing click. Try the
   same while retracting seat 6 from 6 to 2 by selecting 4. For a reversal,
   tap 6 from 2 and select 3 during the second step. Check that the dial
   ends at three without extra clicks. Repeat with sound and vibration
   enabled individually and together where supported.
   Record whether each catch is audible and felt in sync.
4. Hide the page or enable reduced motion mid-transition. Verify immediate
   settlement without further feedback. Check that the selected result is
   still readable and that resetting the controls restores the defaults.

Run `npm run test -- src/playground/astrolabe` in `frontend/` for the
controlled-clock checks. The experiment stays outside the production report,
API and build. Physical handset checks, especially an older mid-range phone,
remain pending. CPU throttling does not reproduce a phone's graphics hardware,
speakers or vibration motor.

## Mana colour alchemy

Open `/dev/lounge.html` and choose **Alchemie**. This companion to the
Astrolabium shows the Mana colour win rates as six vials above a cauldron. It
uses the synthetic snapshots of `manaData.ts` (see the
[Mana statistics experiment](#mana-statistics-experiment-138)), with all player
counts and 2–6 players, and works offline after page load.

Six parchments lie on a desk below the cauldron. They and the cauldron's tag
use the shared `ParchmentCard`: the approved compact list-card sheet with its
ink-wash hover and press, without the rolled edge. The desk's walnut, the
loose scatter and the lift while dragging remain experimental. Drag one upwards: once the
finger has moved 6 px, the sheet lifts and sways with the hand. A rune circle
then opens over the cauldron. Over the generous drop area the sheet is drawn
gently towards the cauldron's mouth. Releasing there brews; releasing anywhere
else, Escape, a cancelled pointer or losing focus returns the sheet to its
place. A tap, Enter or Space brews directly. The sheet in the cauldron leaves a
dashed slot and cannot be picked up. Only the parchments block native scrolling
(`touch-action: none`); scroll from the lab or the margins.

The new statistics apply at once: vial labels, the cauldron's tag, the
selected-colour summary and the ranked recipe. The brew is presentation only.
It takes 2.4 s by default and can be tuned from 1.2 s to 4.2 s. The sheet
dissolves into the cauldron in sparks, the old liquids flow back, the colours
swirl, and streams fill each vial. During the brew, numbers count with the
liquid and fade while a vial is empty, so a transition never looks like a
measured zero. A missing colour stays empty and corked and reads “—”, while a
measured zero reads “0 %”. A star marks every colour sharing the best exact
ratio. A new parchment mid-brew continues from the painted levels. One bounded
frame clock drives the brew and is stopped at rest; sparks, steam and the
cauldron's bubbles are CSS. Reduced motion or a hidden page settles immediately
and silently.

The liquids hold shimmering flakes, like a vial of water, glycerine and
pearlescent pigment (`currents.ts`). Flakes follow a divergence-free flow from
an analytic stream function, catch the light as they turn and leave fading
trails, so the currents draw visible swirls. A pouring stream shakes its vial
into lively vortices that calm over a few seconds into a slow silky drift; the
cauldron's surface turns as a whirlpool. Each vial and the cauldron have one
canvas, drawn by a single loop at about 30 Hz, including at rest. It pauses
while the lab is scrolled away or the page is hidden. Reduced motion shows one
still frame. In headless Chromium with 4× CPU throttling and no GPU, the
resting page kept a 16.7 ms median frame interval; during a brew the median
stayed 16.7 ms, with a p95 of 50 ms against 33 ms without flakes. A soft bubbling sound and a short vibration at the drop and at the
end are optional, off by default and reuse the Astrolabium's feedback hook.

### Phone check

1. Record device, browser, viewport and motion preference. Start with defaults.
2. Drag “4” slowly to the cauldron and back without releasing over it, then
   drag it in. Check that the sheet follows the finger without the page
   scrolling, that the circle is easy to hit with a thumb, and that the brew
   reads as dissolve → drain → mix → fill.
3. Tap “6”, then drag “2” in while the vials are still filling. Check the
   corked white and black vials at six players and the measured white zero
   at five. Watch the flakes swirl after each fill and calm down; note
   battery warmth after a few minutes at rest.
4. Repeat with sound and vibration, then with reduced motion and after
   hiding Safari mid-brew. Note visible stalls separately from the
   deliberate phases.

Run `npm run test -- src/playground/alchemy` in `frontend/` for the timeline,
drag and settle checks. Physical phones, VoiceOver and PO visual acceptance
remain pending; the experiment approves no production design.

## Interaction implementation

- No new runtime dependencies. MUI and the existing theme; exploratory CSS is imported only
  by the development entry.
- Only the grip has `touch-action: none` and pointer capture. Text/outside areas retain
  native touch scrolling. A 6px activation distance avoids converting taps to drags.
  Unchanged drops never notify the parent or reset confirmed selection.
- ResizeObserver measures unequal card dimensions. A fixed whole-card overlay tracks
  viewport coordinates; pointer penetration of 5% of each original target determines insertion.
  CSS transforms preview reflow before drop, independent of animated DOM bounds.
- A valid release commits insertion immediately, but retains the same whole-card
  overlay for a 260ms measured landing. A layout effect records the new keyed DOM
  rectangles and inverts each intervening card's pre-commit visual displacement
  (including an unfinished live preview). Web Animations then glide those cards to
  zero displacement and move/derotate the overlay onto the exact measured target.
  The release pose is captured from the rendered CSS matrix before pointer-up
  coordinates update state. The filled animation endpoint remains until React
  reveals the real card; cancellation happens after that commit in a layout effect.
  One temporary requestAnimationFrame clock supplies native animation currentTime
  for the overlay and reflow together. It caps elapsed progress to 32ms per frame
  so a WebKit/main-thread stall cannot consume the visible landing. Native WAAPI
  still interpolates transforms/easing; the endpoint paints before React reveals
  the card. The nominal duration/easing remain 260ms/ease-out, extending naturally
  when frames stall. No new runtime motion library is used.
- Scroll and height-only window/visual-viewport changes retarget the overlay from
  its current displayed matrix to the new measured slot, without revealing the
  card early. Keyed list reordering opts out of browser scroll anchoring. Drop-zone
  bounds allow one CSS pixel for fractional native scroll rounding.
- A new drag, keyboard action, changed order, width change/rotation, visibility
  change, blur, unmount or live reduced-motion change retires landing effects.
  Stale pointer cancellation after release is ignored. Post-release interruptions
  retain the already committed order; cancellation
  before release still restores the original order. Reduced motion skips landing
  entirely. Keyboard alternatives retain their existing instant focus behavior.
- An active gesture owns one requestAnimationFrame edge-scroll loop. Within 80px of
  the visible viewport edge, a quadratic ramp increases to at most 480px/s. Actual
  elapsed time is capped at 32ms. Instant native scroll increments and live list
  bounds limit travel so the list edge cannot scroll past the held pointer.
  Horizontal excursions stop scrolling. Scroll remeasures targets while the overlay
  stays aligned to the finger. The visual viewport is used where available.
- Valid/invalid drop, Escape, pointercancel, lost capture, blur, visibility change,
  resize/rotation and unmount synchronously cancel the scheduled frame. Document
  scroll itself no longer cancels. Resize deliberately cancels rather than continuing
  with stale overlay dimensions; retry after rotation.
- Up/down buttons provide insertion semantics and live announcements. After React
  moves DOM nodes, focus is explicitly restored to that card's same direction; if it
  becomes disabled at a boundary, focus moves to the opposite direction. Native
  Chromium Space/Enter checks supplement JSDOM coverage.

## Materials and motion

- `LoungeWindow.tsx` contains original procedural SVG artwork. One continuous closed
  arch path paints walnut grain, brushed brass, subdued patina and bevel layers.
  A clip path bounds moonlit hills, trees, stars, glass grain/reflections, and at
  most one horizontal/vertical glazing bar. The caption is real HTML.
- Removing CSS `ridge` avoids separate edge/bevel rendering at curved joins. The
  precise cause of the reported iPhone defect remains unconfirmed without that
  device. The continuous replacement is inspected in Chromium; Safari still needs
  device verification.
- No downloaded/generated raster artwork or third-party materials: no external
  licenses or runtime assets. All patterns/paths are original source in the dev
  import graph; nothing is in Vite `public/`. The two chat boards were unavailable
  and were **not inspected**.
- Mobile uses 16px gutters and an actual window near 1.2:1 width:height. At
  320/375/390px it measures roughly 288×240 / 343×286 / 358×298 CSS px.
- Six independent exterior fireflies render **inside** the glass clip, behind glass
  reflections, mullions and frame. Two measured upper exterior pockets avoid the
  arch/rim, both glazing bars and the live HTML caption; insufficient space hides
  flies instead of allowing overlaps. ResizeObserver watches SVG and caption.
- Far/mid/near bands couple radius (.75/1.15/1.65 CSS px), brightness, halo and
  non-overlapping nominal screen-speed budgets (2–2.6 / 4.3–5.2 / 8–9.5 px/s).
  Individual curved legs ease into near-pauses and have independent destinations.
  Durations derive from measured CSS-pixel travel and the selected depth budget;
  short-leg safeguards avoid accidentally slow near flies. Instantaneous speeds
  naturally approach zero during pauses; the hierarchy is perceptual over flight.
  Separate irregular glow clocks include long bright holds and full fades.
- The existing room/glass/brass gradients, colors, placement and CSS are unchanged.
  Firelight uses a persistent base, a wandering low-frequency baseline with no
  compulsory high/low alternation, two small smoothly interpolated flutter signals,
  and up to three overlapping flare events. Typical attacks take 150–350ms and
  releases 550–1200ms, with some shorter rounded releases. Variable waits allow
  clusters and quiet gaps. The two light variables share the same source signal.
- Dezent gently modulates the existing .4/.3 base. Deutlich uses a wider temporal
  excursion and reserves headroom for the existing 2.1× CSS gain: soft compression
  keeps room-layer A below .9765 opacity after gain, avoiding flattened clipped
  peaks. Changing intensity repaints the same phase without restarting clocks.
  Off hides every light surface. No flames, strobe or animated screen blur.
- Hidden tabs stop decorative scheduling. Disable/unmount cleans up frames,
  observers and listeners. Reduced motion, including a live OS change, removes
  fireflies and light updates, restoring static light even at strong intensity.
  Functional drag, edge scrolling, keyboard reorder and buttons remain usable.
- Performance: one bounded six-point loop plus layered light envelopes (CSS writes capped
  near 30Hz), only during enabled visible ambience. A separate scroll loop exists
  only during dragging. No React updates per decorative frame, animated viewport
  blur, particle engine, WebGL or remote requests. SVG patterns/shadows are static.

## Reviewer manual checklist

### Lounge card reflections (#156)

The Lounge now locates its indirect fireplace at the lower right. Both room
gradients spread from that side; cards receive an amber right/bottom edge and
surface wash with a darker opposite side and an upper-left cast shadow. Existing
textures, window and production design rules are unchanged. The hall retains its
own gradients and reflection mapping.

`cardLightLevel` maps the **same** slow/flutter/flare sample as `reflectedLevels`
through soft compression (Dezent .16–.44, Deutlich .32–.84). One inherited
`--card-fire` write accompanies the room writes, capped near 30Hz. The card wash,
inset edge and cast-shadow opacity/distance all derive from it; there are no
card timers, per-frame React renders or extra geometry reads for lighting.
The surface wash is capped separately from the edge: even the theoretical .84
peak over the brightest base color retains over 4.5:1 contrast for small note
text. This conservative bound does not rely on the gradient's darker right side.
The existing irregular event timing is preserved, including phase-preserving
intensity changes, hidden-tab pausing and cleanup.

The fixed overlay inherits that signal in viewport space. A registered numeric
`--card-lift` increases neutral depth plus cast-shadow distance/softness while
held. Its 1→0 landing uses the existing paused WAAPI transform animation and
bounded 260ms landing clock. Scroll retargeting captures the displayed lift
before cancelling the old effect. The filled endpoint has the resting shadow
before the keyed card is revealed. Insertion slots have no card lighting/shadow.
This is a distant-source 2D approximation: no per-card source-distance, rotation
or occlusion simulation, animated blur filter, or new runtime dependency.

Off sets card light to zero and hides room/glass/brass reflections; neutral
rest/drag depth remains. Reduced motion paints .30/.58 static card light and
schedules no decorative frames, including live OS preference changes. The
existing pointer/touch/keyboard behavior and focus styling remain in use.

Run `npm test -- src/playground` and `npm run test:browser -- e2e/firelight.pw.ts
e2e/landing.pw.ts` (Chromium and WebKit projects). The new browser checks cover
320/375/390/1280px, off/quiet/strong screenshots, keyboard/reset, 25 seconds of
shared room/card/held-overlay variation, continuous lift reduction and live
reduced motion. Existing landing regressions remain unchanged. Browser CI
retains screenshots/videos in `playground-browser-evidence`.

For PO review, compare off → Dezent → Deutlich over 20–30s, then drag during a
flare: edge/wash and opposite shadow must strengthen together. Check text/focus
at peaks, other cards during live reflow, unequal heights and upward/downward
landing. Repeat with touch/edge-scroll, scroll during landing, rapid new drags,
outside drop, Escape, resize/rotation and keyboard focus recovery. Compare the
static reduced-motion modes and toggle the OS setting live. Physical iPhone
Safari, VoiceOver, device performance and aesthetic approval remain separate
manual checks; desktop WebKit does not establish physical-device acceptance.

1. At 320/375/390px and desktop, inspect the entire arch (especially upper-right),
   materials, readable HTML caption, both intensity levels and no horizontal overflow.
   On iPhone Safari, inspect at native scale and after rotation/zoom.
2. Drag Mira past several unequal cards. **Before release**, see intervening cards
   reflow and a dashed whole-card insertion slot. Drop at both ends and repeat with
   the tallest card. This must insert/shift, rather than swap. Release while others
   are still reflowing: the whole dragged card should travel into its slot while
   intervening cards glide across the DOM commit. No flash, double card or ghost.
   Repeat quickly, starting a new drag during landing. Scroll during landing: the
   card must continue from its displayed position to the moving slot. Rotate/hide
   or use keyboard during landing and check cleanup. Retain the committed order.
3. On a short phone viewport, hold at the bottom edge: progressive scrolling should
   reveal offscreen cards while the overlay follows the finger. Repeat upward.
   Drop and verify immediate stop. Release horizontally outside the list and verify
   rollback. Scroll normally from text/outside the grip. Repeat with mouse/real touch.
4. Cancel with Escape, pointer/OS interruption, capture loss, blur, tab hiding,
   resize/rotation and navigation/unmount. No overlay, continuing scroll or changed
   committed order. Retry immediately. Scroll remeasures; rotation cancels.
5. Tab to up/down and activate with Space/Enter, including moves to first/last.
   Focus stays on the same card's available direction; announcements identify position.
   Confirm selection then tap a grip: Spiel starten stays enabled. Reorder: confirmation
   resets. Test rapid mouse/touch/keyboard activation of both action styles and reset.
   No actual game is saved or request sent.
6. Watch 30+ seconds at all viewports: six points live in the exterior night scene,
   behind the glass, avoiding rim/bars/caption. Smaller/dimmer/tight-halo far points
   should move more slowly than larger/brighter/soft-halo near points, with natural
   pauses/holds/full fades. Resize preserves confinement. Compare Dezent/Deutlich.
   Look for visible organic light brightening/dimming over several seconds without
   a metronomic pulse. Watch 15–30s for persistent low glow, continuous small flutter
   and brief faster-rise/softer-decay flare moments. Switch intensity during a flare:
   phase should continue and Deutlich should not flatten at full opacity. Compare
   off/static reduced motion; spatial gradients stay the same.
7. Change OS reduced motion **while open** at strong intensity: no decorative
   flight/fade/light updates; static light and instant functional states. Hide/reopen,
   toggle effects and navigate away/back; no duplicate loops.
8. Check `/dev/theme.html`; build production and confirm only ordinary index/assets,
   no lounge HTML, SVG material IDs or playground effects/text in `dist`.

Physical iPhone/Android touch, Safari rendering and screen-reader speech remain
unverified unless separately recorded. Chromium touch emulation is not a device
claim. Visual approval and independent review remain the PO's decisions.

## Reference analysis and approved temporal model

The PO supplied `fireplace-reference-for-iphone.zip` in Codex chat. Its MP4 decoded
without errors: 25s, 640×360 H.264, 30fps, 750 frames. The reference remains in temporary
storage; **neither ZIP nor MP4 is committed, bundled, or added to the PR**.

Analysis used a timestamped overview throughout 0–24s, 10fps visual sequences at
4.2–5.8s and 11.8–13.6s, and a warm-pixel brightness proxy over all 750 frames.
The strong peak near 4.93s had a ~0.30s half-prominence rise and ~0.91s fall; the
12.67s peak was shorter and nearly symmetric. Activity was generally quieter at
16–25s. These observations informed distributions, not an exact waveform replay.
Camera exposure, flame motion/clipping and the crop prevent treating image
luminance as calibrated wall illuminance. Indirect lighting therefore retains a
positive floor and compresses the observed variations for a calm readable UI.

The findings and proposed model were presented before implementation. The PO then
explicitly approved implementation in Codex chat, following the gate in
[the PR handoff](https://github.com/GandalfTheJunior/mtg-commander-stats/pull/136#issuecomment-6440134337).
`firelightModel.ts` implements that approved model; injected random input permits
repeatable tests. It reuses existing opacity variables with no new rendering
layers, dependencies or changes to fireflies or card interactions.

## Reference-model verification (2026-10-27)

- `npm ci --cache /tmp/mtg-npm-cache --no-audit --no-fund`: passed.
- `npm run lint`, `npm run typecheck`, `npm run build`: passed (existing production
  bundle size advisory remains).
- `npm test`: 771 passed / 33 files. Focused playground suite: 45 passed / 6 files.
- Seeded regressions cover asymmetric flare envelopes, irregular event intervals,
  persistent glow, bounded frame changes, soft headroom after the 2.1 gain,
  phase-preserving intensity changes, hidden-time pause, disable/reduced-motion
  cleanup and listener retirement. The old large alternating-swell range test was
  replaced with a post-gain variation/headroom check for the newly approved model.
- Chromium: a 12s Dezent sample measured ~.372–.473 room-layer A opacity; a 25s
  Deutlich sample measured ~.602–.946 after gain, with no clipped plateau. Off hid
  all light surfaces. A live OS reduced-motion change stopped decorative scheduling
  and retained the unchanged static lighting. Fresh 320/375/390/1280px captures
  showed no horizontal overflow. The isolated firelight clip uses the existing
  firefly toggle to turn fireflies off for inspection; their implementation is unchanged.
- Gradient CSS, firefly modules and drag/drop modules have no diff in this follow-up.
  Only the Firelight intensity prop is added to the Lounge composition.
- Production output remains ordinary index/assets, with the same asset hashes and
  no playground/model identifiers. No reference or recording media is committed.
- Physical iPhone/Android, WebKit/Safari and screen-reader speech remain unverified.
  Final-revision CI and session-local screenshots/recording are in PR #136; PO
  phone visual approval and independent review remain required. No merge performed.


## Release continuity follow-up (2026-10-27)

The [latest PO feedback](https://github.com/GandalfTheJunior/mtg-commander-stats/pull/136#issuecomment-6441180932)
is limited to release/landing; accepted fireplace, fireflies and design are unchanged.
Actual unpaused Chromium traces exposed three distinct discontinuities:

1. `move(pointerup)` could replace the last rendered overlay coordinates before
   the landing layout effect. Capture/freeze the actual rendered pose first.
2. Cancelling the filled Web Animation in its finish callback restored the release
   transform before React removed the overlay. A sampled last frame jumped back
   81–178 CSS px in the reproduced cases. Hold the endpoint through React's reveal
   commit, then cancel effects in the layout effect. Mocked or paused animations
   did not expose this frame; browser tests now require the last visible frame to
   be within 2 CSS px of the real card's final position.
3. At an upward edge-scroll stop, native pointer y=20 with list top=20.4375 was
   rejected as outside, reverting the order. A one-pixel measured-bound tolerance
   handles rounding. Real outside drops still cancel. Scroll/toolbar movement no
   longer cancels a committed landing; it retargets from the current rendered pose.

The persistent overlay follows the same ownership principle as
[dnd-kit DragOverlay](https://dndkit.com/react/components/drag-overlay/); measured
transform reflow follows the principle in
[Motion layout animations](https://motion.dev/docs/react-layout-animations).
Repairing the existing lifecycle is smaller than replacing the accepted pointer
sensor, live insertion and edge-scroll behavior. No runtime library was added.
The nominal 260ms ease-out is driven by rendered frames, with a 32ms maximum
progress step. Cold WebKit upward-edge captures repeatedly jumped from a release
sample to +215ms, already near the wall-clock endpoint; observer changes and a
compositing hint did not resolve this. The bounded clock preserves meaningful
intermediate motion after such gaps, for the overlay and surrounding cards
together. It pauses native WAAPI timelines and supplies currentTime without React
updates or geometry reads per frame. Extending duration alone would not fix the
state/cleanup races. The one clock exists only during landing and is retired on
every finish/interruption/unmount path.

### Repeatable browser verification

**The Playground experiments are no longer covered by browser tests** (#397,
PO decision of 2026-12-01). The Playwright specs that exercised `/dev/lounge.html`
and `/dev/theme.html` (`commander-art`, `firelight`, `firelight-performance`,
`hall`, `hall-online`, `landing`, `mana`, `mana-materials`, `parchment`,
`pointer-threshold`, `stone-wall` and `wax-seal`) were removed, and CI no longer
publishes `playground-browser-evidence-*` artifacts. The Playground's Vitest unit
tests (`npm test -- src/playground`) remain. Production browser tests and their CI
jobs are described under
[browser tests in CI](testing.md#browser-tests-in-ci).

Verification notes in this document that name `e2e/*.pw.ts` commands, browser
CI jobs or `playground-browser-evidence` artifacts record how each experiment was
checked at the time. They are historical: the specs remain available in Git
history before #397, but they are not maintained or run. Physical-device and PO
visual review steps below are unaffected.

### Physical iPhone Safari acceptance

1. Open this branch's `/dev/lounge.html` with OS reduced motion disabled. Drag
   Mira down and Fenn up, keeping the card under your finger; release in the
   middle of a slot and immediately after edge scrolling stops.
2. Watch the whole card through finger-up: no teleport at release, no flash back
   at the endpoint, no early reveal. Surrounding cards must continue from their
   current preview positions into their slots. Repeat with unequal heights,
   unchanged placement, immediate release mid-preview and rapid consecutive drags.
3. While a landing is running, scroll or collapse/expand Safari's toolbar. The
   overlay must follow the moving slot without disappearing. Rotate, hide/reopen
   the page or use keyboard controls: no leftover overlay or continued scrolling.
4. Release clearly outside the list, cancel an active gesture and retry. Original
   order remains for cancellation; a valid committed drop retains its new order.
5. Turn reduced motion on, including a live change: landing is instantaneous.
   Confirm selection, tap/return to the same position: Spiel starten stays enabled.
   Test VoiceOver announcements and keyboard focus independently where available.

Physical iPhone visual acceptance remains with the PO; do not merge this PR.

### Local verification of the landing follow-up

- Clean `npm ci --cache /tmp/mtg-npm-cache --no-audit --no-fund`: passed.
- `npm run lint`, `npm run typecheck`, `npm run build`: passed. The existing
  production chunk-size advisory remains; production JS/CSS hashes are unchanged
  and no lounge/geometry/effect code is emitted.
- Before the final clock refinement, `npm test`: 773 passed / 34 files.
- Final focused `npm test -- src/playground`: 49 passed / 8 files, including
  bounded progression after a 200ms frame gap and frame cancellation on retirement.
- `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:browser -- --project=chromium`:
  Chromium landing regressions passed with real layout/application animation. Intermediate/finish samples
  verify continuity and reveal. Recording follows the overlay lifecycle through
  handoff, including consecutive releases. A former 700ms window clipped evidence
  when cold WebKit stalled and the bounded clock extended wall time to ~1041ms;
  it no longer truncates the actual landing. Observation
  stays inside the browser during landing. Removing repeated locator/trace DOM
  snapshots did not resolve the cold WebKit upward-edge failure; it is not treated
  as a proven sampling-only issue. Position assertions still require intermediate
  movement, an exact start and final slot.
- `node --test tools/demo/*.test.mjs`: 22 passed;
  `node --test .devcontainer/seed-demo.test.mjs`: 7 passed.
- Rendered desktop/mobile captures and native-touch/desktop recordings were taken
  after the last UI change. Observed release-to-animation displacement was below
  .02 CSS px; final visible positions reached the target within .02 CSS px in the
  sampled up/down/touch/unchanged cases. Shared-workspace artifacts and exact
  final-revision CI outcomes are linked in PR #136.
- Local backend verification was not run: this environment has JDK 21 rather
  than the repository's JDK 25. The required backend CI remains mandatory.

## Mana statistics experiment (#138)

Choose **Die Farben des Manas** in the experiment switch at `/dev/lounge.html`.
The original lounge remains the default; switching experiments unmounts the old
view, retires its effects and resets its temporary demo state when reopened.
`/dev/theme.html` and production entry points are unchanged.

- `manaData.ts` owns synthetic aggregate snapshots for exactly 2–6 participants.
  All is their sum, percentages use integer HALF_UP rounding, and the existing
  `rankedColors` comparator orders by exact ratio, games, then WUBRGC. These are
  overlapping deck/color appearances, not distinct matches or live records.
- Six keyed rows retain identity. Before changing a filter, the current visual
  rectangles (including interrupted transforms) are captured. A layout effect
  inverts the new positions with WAAPI, then eases to the final order over 605ms.
- One temporary RAF clock interpolates every numeric percentage and fluid width
  with the same cubic ease-out over nominally 605ms. The existing bounded landing
  clock also drives paused WAAPI row animations: a frame gap advances at most
  32ms, extending wall time under stalls rather than skipping visible motion.
  Browser tests follow actual progress/endpoints rather than a fixed sampling
  window (cold WebKit can delay its first frame beyond 220ms). Interruptions start from the last
  painted values. Source data is never interpolated. Missing data has no fluid
  and is never announced as measured zero. Accessible text exposes final values;
  only the concise filter status is live, not the frame-by-frame counter.
- Three small independently phased CSS bubbles per channel are clipped inside
  the changing fluid width. No React frame updates, new dependency, external
  assets, API calls or storage. Six shallow width updates cause bounded local
  layout; bubbles use transforms/opacity. This is not a real-device FPS claim.
- Reduced motion (including live changes) immediately paints final values/order
  and disables bubbles. Hidden tabs finalize/cancel transitions and disable
  bubbles; switching experiments or unmount cancels scheduled work.
- Warm parchment/brass, burgundy controls, semantic Mana tokens and explicit
  letter/name identifiers follow the kickoff reference. The narrowest phones
  use a 3×2 radio layout; other widths use six columns. Native radios support
  arrow-key navigation and retain focus during row reordering.

Repeatable checks: `npm test -- src/playground`, and
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:browser` with
`--project=chromium` for the system browser, or the normal browser command for
installed Chromium/WebKit. `e2e/mana.pw.ts` samples actual browser frames for
up/down interpolation, interruption and reorder continuity; also checks all
filters, exact results, reduced motion, cleanup, 320/375/390/1280px overflow,
keyboard focus and captures screenshots. CI retains browser videos/screenshots
in the `playground-browser-evidence` artifact.

For PO iPhone review: open the branch in the development environment, forward the
Vite port privately, then visit `/dev/lounge.html` and select the Mana experiment.
Try Alle → 2 → 3 quickly, 5 (measured white zero), and 6 (missing white/black).
Watch bubbles, shrinking/growing counters and entire-row movement; scroll and
rotate, hide/reopen Safari, enable OS reduced motion, and check VoiceOver.
Physical iPhone/Safari rendering, thermal performance and speech require device
acceptance; desktop Chromium and CI WebKit do not substitute for that decision.


## Commander frame atelier (#140 / draft PR #145)

Choose **Commander-Rahmen** at `/dev/lounge.html`. The [revised issue](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/140)
supersedes the parchment experiment. Its old material and unused texture are
removed; there is one frame view. Lounge and Mana keep their existing behavior.

### Search, artwork and authentication

`CommanderSearch` retains its English-name search, two-character minimum, 300 ms
debounce, bounded results and loading/empty/error/retry feedback. Selection calls
`listArtworks` with the complete gameplay reference, including `gameplayFaceIndex`
when present. Native radio options select an illustration; the first usable image
is selected automatically. Selection is in memory and resets on leaving the view.
Aborted/keyed request lifetimes ignore old results and late 401s after reselect,
retry or unmount. Safe image/source URL validation, image retry and attribution
remain in use. These are existing same-origin read-only GETs; no deck writes,
storage, additional endpoints or backend/security changes are involved.

Lounge and Mana work without login/backend. This experiment needs the normal
backend/database and a session established by signing into the **regular app on
the same browser origin**. Vite proxies `/api` to `localhost:8080`. A 401 links to
the main app in a new tab and offers retry after sign-in. No separate login or
auth bypass exists. The backend needs HTTPS access to `api.scryfall.com`, while
the browser needs `cards.scryfall.io` for images and `scryfall.com` for source links.
Offline fixtures/mocked application routes do not prove live backend/provider
availability. Network/503, empty/unsafe imagery and blocked/broken images retain
explicit feedback and retries.

### One landscape frame, with mana metal finishes

The [PO-uploaded gold reference](https://github.com/GandalfTheJunior/mtg-commander-stats/pull/145#issuecomment-6478427614)
is the visual direction: profiled gold/brass rails, curling acanthus/scroll corner
ornaments, cabochons, top/bottom crests and smaller side accents. The implementation
is an original local SVG/CSS interpretation, not the uploaded PNG copied into the
UI. No reference image bytes or third-party assets are bundled. No dependencies,
external frame requests, raster processing, script-driven graphics or animation.

`ArtworkFrame.tsx` owns one geometry, with mirrored/reused SVG ornament definitions
and beveled CSS rails. Corners/crests keep square/proportional view boxes rather
than stretching a single SVG over an arbitrary rectangle. CSS rail size and outer
ornament clearance scale down on phones. The opening follows the original image's
natural dimensions (`width: 100%; height: auto`), including unusual aspect ratios;
no universal 4:3 crop or full-card portrait is imposed. Corner decoration is
clipped away from the opening, and captions/identity labels sit outside the frame.
SVG relief filters and metallic gradients belong only to decorative geometry;
there is no overlay, blend, tint or filter on the original Scryfall image.

`frameFinish.ts` uses only the selected **single Commander's base color identity**,
in canonical WUBRG order. It never samples image colours or derives a deck/partner
identity. All finishes share precisely the same frame design:

| Base identity | Frame finish |
| --- | --- |
| 0 colours | Silver; text label **Farblos** |
| W / U / B / R / G | Pearl / blue / dark metal / red / green |
| 2 colours | First WUBRG colour on the left half, second on the right half |
| 3, 4 or 5 colours | Gold |

The two identical decoration layers are clipped at the exact horizontal midpoint,
including the top/bottom rails and central crests. Only their material palette
differs. The split never applies to the picture. Selecting another illustration
of the same Commander preserves the finish; changing Commander recomputes it.
Identity and finish are readable text, with existing keyboard focus indicators.
This is a single portrait in a landscape picture frame, not a gallery, tier/rank,
partner, achievement or playgroup-performance feature.

### Verification and PO visual review

From `frontend/`, run:

```sh
npm run lint
npm run typecheck
npm test -- src/playground/CommanderArt.test.tsx src/playground/frameFinish.test.ts
npm run build
npm run test:browser -- e2e/commander-art.pw.ts
```

Use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium` with
`--project=chromium` for a system browser; CI runs Chromium and WebKit. Behavior
tests cover 0–5 colours, canonical half order, colourless text, Commander/artwork
reselection and existing request/auth/error/fallback behavior. Browser tests cover
320/375/390/1280 px, natural and panoramic image proportions, identical ornament
geometry across finishes, no overflow/animation/image filters, keyboard radios,
401/503 and blocked-image retry. Automated artwork responses are synthetic and
application routes are mocked. Separate visual captures can use unchanged real
Scryfall images directly in the browser with ordinary TLS verification; mocked
metadata does not establish a live authenticated-backend flow.

For PO review on the branch's Codespace/iPhone:

1. Sign in through the main app and open the frame experiment. Compare silver,
   all five mono finishes, W/U or U/R split, and several 3–5-colour gold identities.
   Assess relief/patina, balanced ornaments and image size against the reference.
2. At 320/375/390 px and desktop, inspect the whole landscape frame, source/artist
   text and focus. Change artwork: preserve mana finish. Change Commander while
   requests are pending: old art/colour must disappear without stale restoration.
3. Scroll/rotate and try touch plus radio arrow keys. Compare ordinary and unusually
   wide crops; the full source illustration must remain visible and undistorted.
4. Exercise signed-out/unavailable/empty/broken-image states and retry. Switch to
   Lounge/Mana and back; temporary selection resets and the offline demos still work.
5. Build production: only normal index/assets, no `Commander-Rahmen`, `art-frame`,
   `frame-metalwork`, ornament definitions or development HTML in `dist`.

Physical iPhone Safari, VoiceOver speech and final visual acceptance remain with
the PO. CI WebKit/emulation is not real-device approval. Keep PR #145 draft; no merge.

## Die Ruhmeshalle (#147)

The fourth selector at `/dev/lounge.html` opens an offline-first visual study.
The optional online mode below was explicitly requested in the PO follow-up on PR #148.
`hallData.ts` defines six deterministic fictional decks (all with at least five
fictional games), owners, mana identities and captions. The sparse snapshot has
three unique decks and three vacant wall hooks in the same six physical slots.
It deliberately encodes no future ranking, tie-breaking or small-group allocation
rule. This default mode uses no API or authentication. Neither mode uses storage
or a production gallery.

`HallArtwork.tsx` contains original lightweight vector illustrations and three
separate raised-gold honor ornaments: laurel, heraldic banner/shield and rune
crown. The default mode uses no third-party artwork, textures, fonts or runtime
asset requests. Every portrait composes the existing, unchanged `ArtworkFrame` and
`frameFinish` mapping. Each winning slot independently selects A/B/C (initially
one each); fixture changes preserve its trial choice, leaving the view resets
it. Losers have static -3/+4/-5 degree whole-frame rotations and metal-only
rail oxidation/pitting; the artwork surface has no tint/filter/overlay. These
angles and embellishments are design samples, not production performance rules.

The warm panelled wall has timber divisions, mounting wires/hooks, material
variation and contact shadows. Desktop has two groups of three; below 850px
portraits flow vertically at readable widths. Local native controls expose
fixture, independent honors and Kaminlicht ein/aus with visible keyboard focus.
Labels/captions identify category, condition, identity, owner and sample results.

The existing `Firelight`/`firelightModel` supplies irregular low-frequency light
without coupling to Lounge interactions. Light surfaces sit behind portraits;
frame reflections use the same signal. Off shows neutral static lighting;
reduced motion shows warm static lighting, including live OS changes.
IntersectionObserver pauses scheduling when the hall leaves the viewport; the
shared light component stops in hidden tabs and cleans up on disable/unmount.
No React state is updated per animation frame.

Verification: `HallOfFame.test.tsx` covers independent controls, fixture uniqueness,
empty hooks, light/offscreen/reduced-motion cleanup and navigation state reset.
`e2e/hall.pw.ts` checks 320/375/390/1280px overflow, landscape ratios, controls,
light variation, live reduced motion, unmount and no external requests, with
full-wall screenshots for both browser projects and extra sparse/off/static
captures. Run `npm run test:browser -- e2e/hall.pw.ts`; for system Chromium set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium` and `--project=chromium`.
Chromium passed locally at all four widths. Local WebKit installation was blocked
by HTTP 403 domain policy; the browser CI job supplies WebKit verification.
Physical iPhone Safari, VoiceOver and real-device performance remain unverified.
PO visual approval and independent review are required; green tests do not
constitute aesthetic approval.


### Optional real Commander artwork mode (PR #148 PO follow-up)

Enable **Echte Commander-Artworks** to preview real MTG art crops. Sign into the
main application first (same browser/session); the notice links there in a new
tab. The default SVG wall still works entirely without backend/login. This
explicit PO extension permits read-only backend calls in this dev experiment.

`hallCommanders.ts` owns 14 fully named, distinct standalone Commanders without
chosen-color requirements. A Fisher–Yates draw picks six names without replacement;
**Neu mischen** excludes the previous six, guaranteeing a different set. The
selection survives fixture/ornament/light changes and off/on, until another mix
or leaving the view. Fixtures still control which slots are occupied: sparse
slots remain empty hooks. The batch prepares six stable slot assignments, even
when some are not currently hung; fixture changes make no requests.

One sequential batch makes at most six `searchCommanders` and six `listArtworks`
reads. Exact name, standalone eligibility, no chosen-color requirement and unique
printing identity are checked before artwork discovery; both image and source
URLs must pass `safeArtworkUrl`. No browser Scryfall API calls, new endpoints,
backend changes, dependencies, persistence or downloaded art files are added.
AbortController plus per-request result identity retire rapid rerolls, mode
changes and unmount; stale results cannot repaint another generation. A 401
stops the remaining batch and explains sign-in. Other errors, empty/unsafe crops
and image errors leave each affected slot's original SVG. No automatic retries.
The explicit mix control can request a fresh round after login or recovery.

Real images use intrinsic width/height ratio with no crop, tint, overlay or
filter. While loading/failed, the local image and its fictional frame colors
remain; after successful image load the frame uses that Commander's actual
`colorIdentity`. Name, artist, artwork mana identity and safe Scryfall link sit
outside the tilted frame. The mode explains that these are random art samples,
not actual Commanders/color identities of the fictional players' decks; plaques
are explicitly labelled fictional. Copyright and unofficial Fan Content notice
appear in the footer. Honor choices, fixed tilts and light remain independent.

`hallCommanders.test.ts` and `HallOfFame.test.tsx` test unique draws, exact metadata
validation, bounded errors, original SVG fallback, image failure, real colors,
independent controls, sparse hooks, aborts and stale generations.
`e2e/hall-online.pw.ts` stubs backend JSON **and synthetic image bytes** at varying
600×440 / 900×300 dimensions. It checks mode/mix/fixture/focus-independent controls,
source attribution, intrinsic ratio, no filter/crop, 401/503/image fallback,
late responses and 320/375/390/1280px overflow in Chromium and WebKit. Screenshots
from these tests are clearly synthetic layout evidence, not live Scryfall art.
Use the existing browser CI artifact for both engines. Physical iPhone Safari
and a live authenticated provider session still require PO visual acceptance.

## Stone relief backdrop (#158)

`StoneWall.tsx` is a finite original SVG masonry drawing in the Lounge's dev-only
import graph. Unequal courses, staggered joints, split blocks, chipped contours
and a few deeper stones suggest the forms in the two issue-comment references.
The references guide relief only; the drawing uses the Lounge's warm earth tones,
without copying the photos, downloading runtime assets or adding dependencies.
Neutral faces/contact shadows remain when fire is off. Right/bottom bevels catch
the conceptual lower-right fire; upper/left contact shadows deepen synchronously.
Both use the existing inherited `--card-fire` (with explicit zero opacity when
`data-fire=false`). There is no second timeline, per-stone random model, React
frame render, observer or timer. Firelight's phase, 30Hz CSS writes, static
reduced-motion levels, live preference changes and hidden/unmount cleanup are
unchanged. No animated SVG filters, noise, WebGL or layout reads are used.

The clipped backdrop is before room reflections and content. Its SVG is hidden
from accessibility and unfocusable; the entire layer ignores pointer events.
A minimum drawing width keeps blocks large on phones, with a continuous central
crop rather than tiling. A quiet translucent veil lowers contrast behind text;
the bottom fades into the base wall on unusually tall pages. Content sizing,
focus order, window and drag/landing mechanics are unchanged.

For PO review, compare Off/Dezent/Deutlich at 320, 375, 390 and 1280px, including
a tall desktop viewport. Inspect joints, protrusions, text and focus contrast,
window layering and no horizontal scrolling. Watch 25s in strong mode: brighter
right/bottom edges and darker upper/left gaps must share the cards' irregular
flare and soft return. Switch intensity mid-flare, toggle off/on, reset, hide
and reopen the tab; change OS reduced motion live and check static warm relief.
Repeat drag, touch scrolling and keyboard reorder. Inspect Chromium and WebKit,
then physical iPhone Safari when available; emulation is not device evidence.
`e2e/stone-wall.pw.ts` records mode screenshots and a 25s coupled-light sample;
the existing interaction and Firelight suites retain lifecycle coverage.

### PO relief/contrast refinement (PR #159)

Sixteen of the 156 stones (10.3%) are explicitly selected at unequal intervals,
including the narrow-screen crop. Their neutral bevel depth is 34 SVG units
versus 5 on ordinary blocks, with larger upper-left cast/contact shadows and
broader bottom/right facets. The neutral relief survives fire-off.

Joints/contact tones use cool anthracite (`#1b1e22`), not black. `StoneJoints`
paints one static even-odd negative-space path **after** the diffuse room wash,
using the exact same precomputed face contours as `StoneWall`. Only gaps paint;
faces retain the room reflections. This avoids turning every joint orange under
strong fire without masking content or introducing filters. Both layers remain
decorative, clipped, unfocusable and pointer-transparent.

Wall facets use the square of the existing `--card-fire` as an energy response,
not a new timeline. Raised edge opacity is `.04 + 1.3*f²`, opposing shadow
`.04 + 1.25*f²`; ordinary stones use gentler `.1 + .9*f²` / `.06 + .85*f²`.
For the existing maximum `f < .84`, raised edges stay below .958 and shadows
below .923: peaks gain contrast without opacity clipping or a hard threshold.
Quiet/reduced-motion modes keep their original signal levels; off explicitly
zeros fire-only paths. Firelight, room/card curves and scheduling are unchanged.

Compare the pre-review and refined wall in Off/Dezent/Deutlich on desktop and
320/375/390px, including neutral raised relief and grey gaps under strong light.
Watch 25s of the same live fire driving both raised facets and opposite shadows;
verify greater peak-to-trough contrast, soft return, text/focus readability and
unchanged drag/landing. Repeat the existing live reduced-motion and tab checks.
Updated browser tests cover raised-facet coupling, maximum-signal headroom,
static mode comparisons and joint colour/layering; the semantic test checks an
irregular approximately 10% raised population. Physical iPhone Safari and final
visual acceptance remain PO checks when a device is available.

## Lounge wax seals and upward preview (#160)

The [PO reference's upper row](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/160#issuecomment-6521042053)
guides three ordinary actions: confirm selection, start demo, reset. Local
`WaxSealButton` SVG/CSS interprets the burgundy irregular rim, small drips,
matte embossed core and cream/gold symbols. Readable 15px labels sit below the
seal inside the same native button. Hover/focus brighten; pressing compresses
briefly and releases intact. Disabled is muted; confirmed has an underlined,
checked label. No breaking, parchment, finalized-deck action, runtime assets,
new dependencies or production theme changes. Reduced motion removes transitions,
including live OS changes; static interaction states remain recognizable.

**Wachssiegel-Design** switches all three actions between the original MUI and
wax presentation without changing selection, round or ambience. Initial state
is on. **Demo zurücksetzen** restores every demo default, including design on;
switching design alone preserves the current demo state. The entire experiment
remains in the existing dev-only import graph.

`insertionIndex` uses pointer Y relative to live list bounds and measured card
heights. Both directions now share axis-relative entry/hysteresis logic (#164):
above pickup, enter at target bottom − 5% of its height; below pickup, enter at
target top + 5%. A 120px target requires exactly 6px penetration, including
equality. Touching an edge or crossing a gap alone does not enter. Retreat must
exceed 6 CSS pixels past the same threshold; exactly 6px still holds the preview.
Multiple unequal targets use untransformed original order, including multi-slot
jumps and reversals across pickup. Preview reflow never moves thresholds.
Scrolling updates list-relative pointer Y through the existing refresh; grip
offset and overlay edges never participate. The shared signed entry-edge math
can apply to another axis later; no horizontal interaction is implemented.
Drop still commits insertion with the original whole-card 260ms landing;
cancellation, keyboard movement and edge-scroll scheduling are unchanged.

Verification: `npm test -- src/playground`; `npm run test:browser --
e2e/wax-seal.pw.ts e2e/landing.pw.ts e2e/firelight.pw.ts` for Chromium/WebKit.
The new tests cover exact penetration, variable heights, six-pixel jitter and
reversal, symmetric downward thresholds, action/reset comparison, focus,
Enter/Space, live reduced motion and 320/375/390/1280px overflow/screenshots.

For the physical iPhone comparison: on the previous main, pull Fenn upward and
observe the late midpoint preview. On this branch, pull at the grip into the
bottom 5% of Lumi: preview should appear immediately after that threshold,
stay steady on tiny reversals and revert after a deliberate retreat. Continue
past Orin/Mira, release, repeat downward, scroll/rotate/cancel, then compare
wax on/off and repeatedly confirm/start/reset. Check labels, touch and keyboard
focus at narrow widths. Physical iPhone Safari, VoiceOver and aesthetic approval
remain PO checks; browser WebKit emulation does not establish device approval.

### Symmetric pointer verification (#164)

`npm test -- src/playground/insertionIndex.test.ts src/playground/SortableTable.test.tsx`
covers before/on/after thresholds, unequal heights/gaps, mirrored directions,
6px hysteresis, multi-slot jumps, grip offsets, scroll and commit-only-on-drop.
`npm run test:browser -- e2e/pointer-threshold.pw.ts e2e/landing.pw.ts e2e/firelight.pw.ts`
checks browser reflow, reversal, landing/cancellation and firelight regression.
For iPhone acceptance, compare downward entry against the old midpoint behavior:
enter just 5% into the original target, reverse slightly then deliberately,
continue across several cards and back through pickup. Repeat upward, at both
grip edges, with scrolling and Kaminlicht on/off. Physical touch feel and Safari
performance remain PO checks; desktop browser emulation cannot establish them.

## Parchment player rows (#165)

Dependency note: refreshed main `9b43a27` includes #164/#166 but omitted #163,
which was merged into the earlier wax feature branch. This implementation
restores the accepted #163 lighting source/tests, comparison documentation and
opt-in benchmark from `e4c8f91` in a separate commit. The obsolete stacked CI
branch trigger is not restored. This is supporting work, with no lighting redesign.

The Lounge defaults to **Pergament-Karten**. Its switch compares the existing
classic dark cards with warm honey/cream paper without remounting the list or
changing order, confirmation, round, wax design, intensity or ambience. Reset
restores parchment on alongside all other demo defaults; reload has the same
local defaults. There is no persistence or new URL parameter for card design.

The approved [issue reference](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/165#issuecomment-6524063340)
was inspected. Compact horizontal rows retain all four original players, decks,
notes and symbols. Static local SVG grain, softly mottled gradients and a subtly
irregular paper edge suggest aged material. Coloured symbol fields and dark ink
retain the hierarchy. These are an interpretation of the reference, subject to
PO iPhone visual approval. No reference bitmap, remote art or new dependency is
bundled. Longer notes deliberately make unequal rows, especially at 320px.

The right-hand grip, arrows and their overlay equivalents retain 44px targets;
keyboard tab order and announcements are unchanged. Paper controls have dark
focus rings and distinct hover/pressed/disabled states. The insertion slot stays
transparent with a quiet dashed warm outline; held and landing overlays share
the paper surface and show the existing valid/invalid label. Only the existing
`--card-lift` landing clock changes elevation; paper grain, surface and shadows
do not consume animated `--card-fire`, add loops, or promote layers.

Run `npm test -- src/playground` and `npm run test:browser -- e2e/parchment.pw.ts
e2e/pointer-threshold.pw.ts e2e/landing.pw.ts` in Chromium/WebKit. The material
suite captures 320/375/390/1280px, focus, classic comparison, fire off/reduced
motion, held insertion and invalid drop. Existing landing and pointer regressions
exercise actual measured unequal paper heights. Historical coupled-light tests
explicitly select classic cards to preserve their original lighting contract.
Landing test coordinates now stay inside the measured right-hand grip rather
than assuming a left-hand grip plus a 100px offset.

For PO review, compare paper/classic with light on/off, then drag both ways across
several cards, reverse around 5% entry, cancel outside/Escape, drop during reflow,
scroll at edges and during landing, use keyboard and switch reduced motion live.
Check paper colour, restrained edges, note readability and focus at native iPhone
scale. Physical Safari performance, VoiceOver and final visual acceptance remain
PO checks; desktop WebKit is not physical-device evidence.

## Firelight performance comparison (#162)

The Lounge defaults to `?firelight=optimized`. `?firelight=baseline` retains the
previous live signal on wall facets, window reflections and classic dark-card shadows;
`?firelight=static` explicitly selects static warm light. Unknown/missing values
select optimized. Demo reset retains the URL test configuration. The existing
Kaminlicht switch supplies the off control; fireflies remain independent.
These configurations exist only in the dev entry, with no production route/build
input added. The hall keeps its original lighting behavior.

Inspection found one 30Hz CSS-write clock (no React updates per decorative
frame), but inherited custom properties reached 312 fire paths across 156 stones,
SVG window surfaces and every opaque card gradient/shadow. Dragging separately
updates React/overlay position, and landing still animates elevation/shadows.
There are no per-stone timers or dynamic SVG filters. Window drop-shadow is
static, although painting its changing descendants can still cost work.

Optimized mode retains the neutral relief and warm resting card treatment,
including intensity/off and the original lift/landing geometry. Those shadows,
window reflections and stone facets no longer track individual flares. The same
irregular model and intensity mapping drive only the opacity of two room-light
surfaces; no frame writes occur on the room ancestor. Their tiny baseline
translations are fixed. A `will-change: opacity` hint is limited to the two room surfaces while fire
is enabled, visible and moving; it is absent in static/reduced/hidden/off modes.
Opacity-only writes without this hint still produced high frame intervals in
the local Chromium comparison. No new filters or raster assets are introduced. This trades local moving highlights for
cheaper diffuse flicker; PO visual approval is still required. Large light
surfaces and their promotion can still have GPU/memory cost; device profiling
is required and compositing is not assumed to be universally cheaper. Static fallback is never auto-selected.
Reduced motion and visibility cleanup retain their existing behavior.

### Reproduce automatic measurements (explicit opt-in)

Start Vite with `cd frontend && npm run dev -- --host 127.0.0.1 --port 5173`.
From `frontend/`, run e.g.:

```sh
node ../tools/firelight-benchmark.mjs baseline 10 chromium /tmp/baseline.json
node ../tools/firelight-benchmark.mjs off 10 chromium /tmp/off.json
node ../tools/firelight-benchmark.mjs optimized 10 chromium /tmp/optimized.json
node ../tools/firelight-benchmark.mjs static 10 chromium /tmp/static.json
# Run ONCE per authorized Codex session, not once per variant/engine or in CI:
node ../tools/firelight-benchmark.mjs optimized 300 chromium /tmp/stress.json
```

Use `webkit` instead of `chromium` when that engine is actually installed.
Chromium uses `/usr/bin/chromium` by default (override with
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`). The tool rejects durations above 300s;
it does not install browsers or silently switch engines. Run measurements
serially with no competing tests/builds. It drives real mouse pointer drags up
and down with actual capture/landing, fire ON except in the explicit off control,
fireflies OFF, quiet intensity, wax seals ON, 1280×1200 viewport. It reports
completed active-drag sessions, bounded rAF samples, p50/p95/p99, >2-refresh
intervals/rate, >50ms intervals, actual elapsed duration, JS errors, crashes,
unexpected main-frame navigations and Vite update/full-reload/error messages.
Refresh period is calibrated on a blank page before the workload, not inferred
from already-stuttering fire. A 0.1ms comparison tolerance avoids timestamp noise
at exactly two periods. rAF is an indicator, not GPU render time. Sampling starts
only once an actual overlay exists and stops on pointer release/cancel; landing
frames are excluded. The elapsed window is 300,000ms for the stress test, with
actual timer/automation scheduling overshoot reported rather than hidden.
Chromium additionally reports CDP main-thread/script/style/layout time and final
JS heap. JS heap is not total process/GPU memory; CPU utilization, GPU allocation
and WebKit process memory require external/device tooling.

This dev-server test logs HMR separately. A clean navigation log cannot prove why
the PO's iPhone previously reloaded. For controlled device comparison prefer an
equally configured isolated preview without HMR for both revisions; the normal
production build deliberately excludes the Lounge. Do not expose it as a product
route to obtain measurements. Compare server restart logs, WebSocket full-reload
messages and Safari Inspector/OS crash logs before attributing a reload to WebKit.

### Physical iPhone acceptance (still required)

Record device, iOS/Safari, orientation, build SHA, card heights, battery/power-save
mode, thermal state and background load. On that same device compare A off,
B baseline, C optimized, D static: each 3×60s active drag after warm-up, alternating
order; fireflies initially OFF, then separate runs ON. Report p50/p95/p99,
calibrated refresh period, >2-refresh counts/rate, >50ms counts, errors/reloads and
actual duration. Use Safari Timelines for paint/layout/composite, main thread,
CPU and memory if available; record inspector overhead and unsupported metrics.
Then perform the separate **10-minute continuous iPhone Safari** stress test with
fire ON and regular up/down movement. This is a PO/device test, not an extension
of the single 5-minute automatic run.

The provisional goals are zero spontaneous reloads/crashes in that 10-minute
device session; median-of-three C p95 <=1.20× A; and >=50% fewer >2-refresh
intervals than B when B has enough events for a meaningful rate comparison.
Report absolute counts for sparse events. At observed 60Hz, p95 near/below 20ms
is aspirational; normalize other refresh rates. Do not extrapolate desktop values
to iPhone. Inspect wax seals, 5% upward insertion/hysteresis, downward insertion,
landing, focus, independent controls and live reduced motion. If C misses goals,
propose D as an explicit PO compromise. Neither a clean short run nor the automatic
stress run establishes permanent stability or authorizes merging #161.

### PO roll-edge refinement (PR #167)

The [PO feedback](https://github.com/GandalfTheJunior/mtg-commander-stats/pull/167#issuecomment-6527319022)
and both attached photos were inspected. The paper now uses a more golden honey
centre with restrained pigment differences. A small cylinder at the left has a
vertical axis: the sheet appears to unroll to the right, while the four rows keep
their existing dimensions, content and controls. The original local SVG depicts
a rounded barrel, bright longitudinal highlight, dark tucked seam and an
elliptical spiral top; the reference photos are not bundled. The
[PO perspective sketch](https://github.com/GandalfTheJunior/mtg-commander-stats/pull/167#issuecomment-6532104284)
guides a slightly elevated view: only the top cap is visible, with no repeated
upward-facing ellipse/spiral at the bottom. Parallel side contours maintain the
roll thickness; a convex front rim closes the lower silhouette while the barrel
occludes the underside. The tucked right seam joins the sheet. Palette, layout,
CSS surface, lighting and behavior are unchanged by this SVG-only refinement.

`paper-roll.svg` paints one static, pointer-transparent `::after` background,
18px wide, overhanging 7px into the existing left gutter. It occupies no layout
space, adds no animation/filter/GPU hint and stays clear of the symbol even at
320px. The same pseudo-element follows the whole-card overlay through landing.
The insertion slot suppresses both paper pseudo-elements to keep the dashed
marker clear. All new styling is scoped to parchment; classic appearance,
lighting and all pointer/keyboard/landing logic are unchanged.

The existing parchment browser cases now also check that the roll stays clear of
symbols, stays within the viewport, shares the overlay material, remains static
under firelight and disappears for classic/insertion. Inspect fresh normal,
held/insertion and landing captures at 320/375/390/1280px, with fire off and
reduced motion as well as defaults. PO iPhone confirmation is still required;
this revision is not a merge authorization.

### PO paper-surface refinement (PR #167)

The subsequent surface review and its three attached parchment references guide
the material only. The original local `paper-grain.webp` (896×384, 5.2 KiB)
replaces the smooth gold gradient and repeating SVG grain with one static sheet.
Seeded multiscale noise, short pale/dark fibres and sparse pigment dots provide
fine texture; diffuse sepia patches age selected corners and edge segments more
than the cream/honey centre. No source photo is bundled or copied. The texture
is generated offline and decoded as an ordinary image: no runtime noise filter,
animation, blending layer, GPU promotion, remote asset or dependency is added.
It fills the existing paper pseudo-element once without tiling. The narrow
edge shadow is softened to avoid a uniform dark frame.

The roll SVG is byte-for-byte unchanged. Normal, held and landing surfaces use
the same background; insertion still suppresses the material. Layout, content,
controls, classic design, lighting and drag/landing behavior remain unchanged.
Existing browser checks cover the responsive views, firelight stability,
comparison and interaction; fresh screenshots and physical iPhone PO acceptance
remain the visual evidence and final acceptance steps.


## Compact mobile Mana study (#173)

The PO explicitly authorized implementation and the 320×568 natural-scrolling
exception in the implementation conversation. The issue's DRAFT marker does not
represent a new design approval for production.

At 375×812 and 390×844 CSS pixels, the entire Mana view includes the Playground
navigation, brand, title/subtitle, collapsed explanatory panel, six 44px radio
filters, all six complete rows and footer without page scrolling. Only this
view's mobile navigation becomes a compact two-column grid; Lounge styling is
unchanged. Counts and liquid channels sit next to each other below name/rate.
At 320px the filters use three columns to preserve 44px targets, with normal
page scrolling when necessary (especially 320×568). Expanded explanations and
text enlargement may also scroll; there is no clipped or nested scroll region.
Desktop retains its spacious vertical rows.

The panel references the existing local `paper-grain.webp` once, stretched over
the surface without tiling, added filters or animation. The Lounge-specific roll
is not reused. No Lounge source/style, data, ranking, production entry or build
input changes are required.

Counters show conventionally rounded integer text only while that row’s
percentage is changing. Initial values and unchanged rates (such as Red at
33.33% on All → 6) stay exact even while rows reorder.
Liquid widths retain fractional precision and interruptions resume from the last
painted value/position. At the endpoint, original German-locale target values
with up to two decimals return; accessible text always contains those exact
values. The original bounded clock now supplies 605ms (550ms + 10%) to both the
cubic counter/fill easing and paused WAAPI row movement. The 32ms stall cap and
cleanup/reduced-motion behavior are unchanged.

Run `npm test -- src/playground/ManaStatistics.test.tsx src/playground/manaData.test.ts`
and `npm run test:browser -- e2e/mana.pw.ts` for both engines. Browser evidence
includes 320×568, 320×844, 375×812, 390×844 and 1280×1000 screenshots and page
scroll measurements; checks include missing-data rows, expanded information,
44px filter dimensions, keyboard focus, real-frame interruption and the shared
605ms timing. Inspect the PR's session-local animation demonstration as well.
Physical-phone browser chrome, safe areas, VoiceOver and aesthetic acceptance
remain PO checks; emulation does not establish iPhone approval.

## Mana walnut surfaces (#180)

Only the player-count selector's single interior and the six existing outlined
Mana row interiors use wood. The parchment, header, section labels and footer
retain their materials. The compact layout and 605ms transitions already on
`main` from #173 remain unchanged, as do seals, liquid channels, bubbles,
statistics, native radio semantics and reduced-motion behavior.

`mana-walnut.webp` is original procedural artwork authored for this experiment:
1536×768 pixels, 61,282 bytes. No reference photo pixels, third-party artwork or
external texture license is used. The third wood reference in the
[issue discussion](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/180#issuecomment-6601420956)
was inspected for warm horizontal grain; it is not redistributed. The original
source is `tools/ui/generate-mana-wood.py` (seed 180). To regenerate, run
`python tools/ui/generate-mana-wood.py` from the repository root with NumPy and
Pillow installed as offline authoring tools; neither is an application or CI
dependency. The committed WebP requires no runtime generation.

One local texture is decoded and cropped at a fixed 768×384 CSS-pixel scale
(2 image pixels per CSS pixel), with no tiling or stretched grain. Each keyed
colour gets a different vertical crop, stable across sorting. A small static
glaze and inset edge shadows suggest stained walnut without adding boards,
shine, filters or animation. CSS background clipping follows the existing
rounded outlines. The asset lives in the dev import graph, outside `public/`,
so the ordinary production build emits neither it nor its styles.

Cream names/percentages/filter text and warm light counts/missing-data messages
contrast with the wood. Across every decoded texture pixel, conservatively
including the brightest top glaze, minimum WCAG contrast ratios are 8.38:1
for primary text and 5.93:1 for counts. Unselected hover text remains at least
6.47:1; selected burgundy and selected hover give 9.12:1 and 7.68:1.
The selected segment has a brass inner edge and bold text. A 3px cream
`:focus-visible` ring sits inside each segment with a dark adjacent keyline,
avoiding clipping at the selector's edges even in the 320px two-row layout.
Existing 44px touch targets are unchanged.

Run the frontend lint/typecheck/test/build commands and
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium npm run test:browser -- e2e/mana.pw.ts --project=chromium`
from `frontend/`. The same suite runs in CI WebKit. In addition to existing
functional/animation assertions, it verifies local texture decoding on all
seven surfaces, retained paper, and visible keyboard focus through all six
choices. It captures normal, keyboard-focused alternate-filter and zero/missing
states at 320×568, 320×844, 375×812, 390×844 and 1280×1000. Compare each state
against the parent revision at the same viewport; desktop mouse hover should
also remain distinct. Browser artifacts retain the after screenshots for 14 days.
Local WebKit installation was blocked by HTTP 403 domain policy. Physical iPhone
Safari, VoiceOver and PO visual acceptance of the before/after material remain
separate review steps; automated passes do not establish aesthetic approval.

### WebKit radio focus follow-up (PR #181)

The review's native-focus diagnosis compared the unchanged Mana component with
the complete `mana.css` from base `e558da7` and the PR revision `a93e143`, in
Chromium and WebKit 27.2 on both mobile/touch and desktop profiles. In WebKit,
Tab from the summary focuses the checked radio with `:focus-visible=true`.
The next ArrowRight moves `document.activeElement` and `:focus` to radio 2,
but `:focus-visible=false` and the span's outline style becomes `none`.
This happens with both CSS versions: an existing accessibility gap, rather
than a regression introduced by the walnut material. Chromium retains the
pseudo-class throughout the same sequence. The JSON and screenshots are in
the `mana-focus-diagnostic-webkit` and `mana-focus-diagnostic-chromium`
[diagnostic CI artifacts](https://github.com/GandalfTheJunior/mtg-commander-stats/actions/runs/41630365538)
(14-day retention). Temporary diagnostic workflow/source files were removed.

The Mana fieldset now retains a local keyboard-modality flag when native
arrows, Space or Tab are used inside the group. A scoped `input:focus` fallback
uses the same cream ring while that flag is set; ordinary `:focus-visible`
still supplies keyboard entry from outside the fieldset. Pointer-down clears
the flag for both mouse and touch. Blur clears it only when focus leaves the
group, preserving it during native arrow movement. Native radio selection,
focus movement and boundary behavior are not intercepted or reimplemented.
No global listeners, production component/theme changes or animation-clock
changes are involved.

The browser regression checks the expected radio's actual active element,
`:focus` and checked state separately from `:focus-visible`, then requires a
solid 3px cream outline on its visible span. It walks all six options in both
directions, tests leaving/re-entering, mouse/touch selection and keyboard
resumption, and separately exercises a desktop profile. It does not assume
that native arrows wrap at a group boundary (WebKit and Chromium differ).
Responsive screenshots now also assert the visible ring after ArrowRight.

## Inverse Mana material study (#182)

This branch explores **B: parchment cards / wood backdrop** in the existing
Mana experiment. **A: wood cards / parchment backdrop** remains the merged
[PR #181](https://github.com/GandalfTheJunior/mtg-commander-stats/pull/181)
reference at `2e83ab5940bb865951132aeaa1969fc34a2dad42`.
The PO's general, material-agnostic **dark background / light foreground**
direction is recorded in the
[visual design guidelines](../product/visual-design-guidelines.md#approved-high-level-surface-hierarchy).
The specific wood/parchment treatment and preference between A and B still
require PO visual selection; this experiment approves no production material
or component and does not authorize restyling existing production screens.

The existing `.mana-parchment` section keeps its name and geometry but now
uses the original local `mana-walnut.webp` as one centered, non-repeating
`cover` background. Unlike A's fixed 768×384px card crops, its scale follows
the panel dimensions: aspect ratio is preserved and excess grain is cropped,
including when the explanation expands. A uniform 8% dark glaze keeps the
wood restrained without a vignette. The selector and all six rows use the
existing `paper-grain.webp` with proportional cover crops, stable per color
identity. Brass borders, shapes, spacing, channels and seals are unchanged.
No additional assets, external textures, runtime dependencies or production
imports are introduced. The outside frame/navigation is unchanged.

Title, explanation, section labels and footer use warm light ink directly on
wood. Names, percentages, counts and missing-data labels use dark ink on
parchment. Conservative pixel-wide WCAG contrast calculations over the decoded
local textures, including the wood glaze, give minima of 9.69:1 for primary
wood text, 6.87:1 for secondary wood text, 6.49:1 for primary parchment text,
4.74:1 for counts and 5.73:1 for unselected hover text. Selected burgundy and
hover retain 9.12:1 and 7.68:1. These calculations supplement browser inspection;
they do not establish physical-device or aesthetic acceptance.
The cream keyboard ring and its dark keyline, native radio behavior and
WebKit modality fallback from #181 remain intact. The summary's keyboard ring
is also cream for contrast against wood. Data, sorting, exact values, 605ms
motion, bubbles and reduced-motion behavior are unchanged.

### Reproducing the visual comparison

Historical: `mana.pw.ts` and `mana-materials.pw.ts` were removed in #397 and CI
no longer checks out the comparison history. The steps below describe how the
comparison was produced at the time; see
[repeatable browser verification](#repeatable-browser-verification).

From `frontend/`, with the merged reference available in Git history:

```bash
npm run test:browser -- e2e/mana.pw.ts e2e/mana-materials.pw.ts
```

For local system Chromium, prefix with
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium` and append
`--project=chromium`. `mana.pw.ts` retains the functional, timing, overflow,
44px target and mobile/desktop keyboard regressions; its material assertions
now require parchment on all seven foreground surfaces and wood on the panel.

`mana-materials.pw.ts` reproduces A with the **exact CSS from the merged
reference**, replacing only its relative asset URLs for the Vite page. It
requires the component, data, animation clock and both textures to be unchanged
from that reference; no historical branch is modified. B uses the checkout's
CSS. Each pair asserts identical content/filter and captures the same viewport
with reduced motion to remove incidental bubble/transition differences:
320×568, 375×812, 390×844 and 1280×1000. States are `all`, `keyboard-2` (alternate
filter selected by native arrow, visible focus) and `zero-missing-6` (measured
zero and missing data). Full-page captures intentionally include natural
scrolling at 320×568; the screenshot labels retain the actual viewport size.
The original A was also captured locally before changing its styles.

Each test attaches individual A/B images, a directly viewable side-by-side
`AB-<state>-<viewport>.png`, and JSON with source commits and dirty-worktree
status. Browser CI checks out history for this reproduction. Before importing
the tests, the browser container trusts only its exact `$GITHUB_WORKSPACE`
checkout path and verifies `git show` and `git diff` as the same user running
Playwright; the A/B provenance assertions remain enabled. CI publishes
these attachments in `playground-browser-evidence-chromium` and
`playground-browser-evidence-webkit` (14-day retention). Use the PR's linked
current-HEAD Actions run to download either artifact; open the HTML report
or the `AB-*.png` files in `test-results/`. Session workspace images alone are
not publicly accessible PR evidence. Local WebKit installation is blocked by
the environment's HTTP 403 domain policy; CI supplies that engine's checks.
Physical iPhone Safari, VoiceOver, thermal performance and PO preference remain
human review steps. Neither passing CI nor merging an experiment selects a
production design.
