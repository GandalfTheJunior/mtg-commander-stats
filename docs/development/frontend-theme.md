# Frontend theme and incremental adoption

The post-MVP Material UI foundation implements [ADR 0003](../architecture/adr/0003-defer-ui-framework-until-after-mvp.md)
and the [shared visual system](../product/frontend-redesign.md#shared-visual-system).
The [visual design guidelines](../product/visual-design-guidelines.md) own the
approved atmosphere and future design-decision process; this document owns the
technical use of the existing theme.
Issue #71 records the PO's 2026-10-16 confirmation that the MVP sequencing gate
is satisfied. Existing product screens continue to use native HTML and legacy CSS.

## Dependencies

`@mui/material` 9.5.0 supports React/React DOM `^19.0.0`, including this project's
19.2.8. The installed package's peer metadata and MUI's official
[installation guide](https://mui.com/material-ui/getting-started/installation/)
confirm compatibility. `@emotion/react` 11.14.0 and `@emotion/styled` 11.14.1 are
the standard styling engine and its required React integration. The lockfile pins
the resolved tree; use Node 24 and `npm ci`. No icons, font packages, alternative
styling engine or CDN fonts are required. Shared Babel utilities now also have
production dependency paths through Emotion; this accounts for removed `dev`
flags in the lockfile, without upgrading the existing locked packages.

## Tokens and use

`frontend/src/theme/theme.ts` owns the typed `appTheme`; `AppThemeProvider.tsx`
provides it at the application root. Use MUI primitives directly, for example:

```tsx
<Card sx={{ p: 2 }}>
  <Typography component="h2" variant="h6">Decks</Typography>
  <Typography sx={{ color: 'text.secondary' }}>Your Commander collection</Typography>
  <Typography variant="numeric">58.33%</Typography>
  <Button variant="contained">Create deck</Button>
</Card>
```

- `background.default`, `background.paper`, `background.raised`: page, card and
  raised surfaces. Set a migrated container's background and `text.primary`
  explicitly; ThemeProvider does not repaint native elements.
- `primary.main`: burgundy **action fill**, with `primary.contrastText`.
  `primary.light` is the readable burgundy text/outline token on dark surfaces;
  do not use the darker fill color for ordinary text there.
- `secondary.main`: muted gold accent. Success, warning, error and info use the
  corresponding semantic palette entries. In `sx`, use paths such as
  `color: 'error.main'`; labels/messages and ARIA state must also convey meaning.
- `interaction.border`, `interaction.focus`, `interaction.hover`,
  `interaction.pressed` and `interaction.primaryHover`: control boundaries and
  interaction surfaces. `divider` is decorative only.
- `text.primary`, `text.secondary`, `text.disabled`, `action.disabledBackground`:
  opaque readable text and unavailable controls. Do not apply extra disabled
  opacity. Disabled native attributes still provide actual disabled behavior.
- `spacing` uses 8px units (`p: 2` = 16px); base corners are 12px, cards 16px.
  Buttons are at least 48px high/wide; outlined inputs are at least 48px high.
- System sans-serif is the app default; `wordmark` alone uses local Georgia/serif.
  `numeric` supplies tabular figures. Custom variants default to `span`; choose
  heading semantics with `component` where appropriate.

Buttons have hover/pressed styling, explicit keyboard outlines and disabled
styling. `Button color="inherit"` retains MUI's inherited foreground and neutral
variant backgrounds, with the same shared size, focus and disabled treatment.
Choose a parent color with sufficient contrast against its surrounding surface
and MUI's neutral contained hover fill. The fixture includes all three variants
inside a pale-blue parent. `AppThemeProvider.test.tsx` checks inherited foreground
color for each variant. Toggle buttons using these primitives must set
`aria-pressed`; a selected button gains an inset stroke and underline.
TextFields need stable IDs, visible
labels, explanatory `helperText`, and `error` for validation (color alone is
insufficient). No product-specific wrappers are needed for this foundation.
An `Alert` with an `action` places the action beside the message while the
message keeps at least 12rem; otherwise the action wraps below the message,
right-aligned, instead of shrinking until its button label breaks between
letters (#353). Alerts without an action keep MUI's single-row layout.

## Parchment surface

`palette.parchment` holds the light parchment sheet approved for the game
editor's player cards (#382), playgroup, game and deck list cards (#415), the
member cards on the members page (#429), flat
date/outcome sheets (#418), the 2026-12-08 extension to the editor header
and hints, and the notice sheet (#441, `frontend/src/shared/ui/ParchmentNotice.tsx`). See the [card rules](../product/visual-design-guidelines.md#approved-parchment-playgroup-game-and-deck-cards)
and [sheet rules](../product/visual-design-guidelines.md#approved-parchment-sheets-in-the-game-editor).
For cards, use the shared `ParchmentCard` (`frontend/src/shared/ui/`) rather
than rebuilding the sheet: it paints grain, torn edge and, with `barrel`, the rolled
edge, and provides `parchmentTheme` to its content. `parchmentSx.ts` holds
`BARREL_INSET`, the left padding that keeps content clear of the roll, and
`parchmentPress`, the hover/press feedback of a clickable area on the sheet.
`wash` and `washPressed` are translucent ink overlays (6% and 10%) for that
feedback, so the grain stays visible; the opaque `hover`/`pressed` tones remain
for small controls such as the grip and the member cards' actions button (#429:
ink 8.79 / 7.46:1 and `interaction.border` 4.34 / 3.68:1 on `hover` / `pressed`). Dialogs and other page-level surfaces
opened from a sheet must render with `appTheme` again (as `FullCardView` does),
because React context reaches portaled content. On the sheet, `interaction.primaryHover` maps to the
darker `burgundyHover`, so a contained primary button visibly reacts to hover.
Artwork slots use `interaction.border` (4.25:1 on the grain) rather than
`divider` (`rim`, 2.40:1), which is too weak for a control boundary.
Its `edge`/`rim` colors paint the torn border, `surface` sits behind the grain
image. Content on the sheet is wrapped in a nested `ThemeProvider` with
`parchmentTheme`, which maps the same semantic paths (`text.*`, `primary`,
`secondary`, `error`, `interaction.*`, `action.*`, `divider`, `background.*`)
to dark ink values. `createTheme(appTheme, …)` merges these values without
recomputing the palette, so every inherited dark-mode value a parchment control
uses must be overridden explicitly; this includes the `action.hover`,
`action.focus` and `action.selected` overlays, which otherwise stay white.
Shared overrides for buttons, inputs and focus therefore
work unchanged; do not hard-code ink colors in components. Because `sx` on an
ancestor resolves against the outer dark theme, a parchment container must
re-assert focus and disabled-select colors with higher specificity, as
`PlayerSeatCard` does.

The following player-card values use the WCAG formula against the darkest grain tone behind text
(`#DEBB79`) and the darkest edge patina (`#CFA964`):

| Token on parchment | Ratio (text area / edge) |
| --- | ---: |
| Ink `text.primary` | 8.62 / 7.14:1 |
| Secondary ink `text.secondary` | 6.01 / 4.97:1 |
| Accent `secondary.main` (outlined buttons, winner badge) | 5.55 / 4.59:1 |
| Burgundy `primary.main` | 5.48 / 4.54:1 |
| Error | 5.59 / 4.63:1 |
| Focus outline | 6.41 / 5.31:1 |
| Focus outline on a focused menu item (`action.focus`, `#D3AD66`) | 5.55:1 |
| Control border `interaction.border` | 4.25 / 3.52:1 |
| Cream on contained accent button | 8.60:1 |
| Cream on hovered contained primary button (`burgundyHover`, #415) | 10.88:1 |

Under the hover and press washes (#415) the darkest grain tone becomes
`#D3B273` and `#CCAC6F`:

| Token on the washed grain | Hover / pressed |
| --- | ---: |
| Ink `text.primary` | 7.79 / 7.28:1 |
| Secondary ink `text.secondary` | 5.43 / 5.07:1 |
| Accent `secondary.main` | 5.02 / 4.68:1 |
| Burgundy `primary.main` | 4.95 / 4.62:1 |
| Focus outline | 5.80 / 5.41:1 |
| Control border `interaction.border` | 3.84 / 3.59:1 |

### Flat date/outcome sheets

`ParchmentSheet` (`frontend/src/shared/ui/`) reuses the grain and nested theme with additional static rim
overlays, creases and a torn silhouette; it has no rolled edge. Besides the game
editor it carries the [page heading sheets](../product/visual-design-guidelines.md#page-heading-sheets)
(#437), measured below. The ink masks
and state styles live in `features/games/parchment/inkControlsSx.ts`.
The masks use semantic ink/error/disabled colors and suppress the native
borders with selectors at the container level. Keep explicit dark keyboard
focus and restore native/system borders and selection colors in forced colors.
Do not infer sheet contrast from the player-card table: the rim overlays
change the rendered background.

**Rendered helper-text verification (2026-12-08, Chromium, DPR 1):** both the
future-date error and empty-date state were rendered at 320, 390 and 1280px
(width × 900px height). The computed foreground color was recorded, then only
the helper text was made transparent without changing layout. Every pixel
within its DOM Range line rectangles was sampled from a screenshot of the
sheet, including the actual grain, rim overlays, creases and shadows. The table
reports the lowest WCAG sRGB contrast in those rectangles, conservatively
including pixels between glyphs; it does not sample anti-aliased text pixels.

| Viewport width | Helper state / foreground | Darkest sampled background | Minimum contrast |
| --- | --- | --- | ---: |
| 320px | Unknown date / `#4E3822` | `#E6C789` | 6.74:1 |
| 390px | Unknown date / `#4E3822` | `#D3B175` | 5.39:1 |
| 1280px | Unknown date / `#4E3822` | `#D3B174` | 5.39:1 |
| 320px | Date error / `#7E1B17` | `#E3C383` | 6.03:1 |
| 390px | Date error / `#7E1B17` | `#E2C382` | 6.01:1 |
| 1280px | Date error / `#7E1B17` | `#D8B77B` | 5.34:1 |

All measured helper states clear 4.5:1; no rim or color change was needed.
These measurements cover the current texture, positions and text, not every
possible future helper or layout. Repeat them when those or the rim change.
`e2e/parchment-controls.pw.ts` guards frame, focus, error, disabled and
forced-colors states in the real browser. It also enforces 4.5:1 for both helper
states with the same rendered-pixel method at all three widths and attaches
the measured ratios to the browser report. No image-decoding dependency is
needed: the screenshot is decoded on an offscreen browser canvas.

**Page heading sheets (#437, 2026-12-09, Chromium, DPR 1):** the five screens
were rendered at 320, 390 and 1280px (× 900px) with synthetic data. Text was
measured in the DOM Range line rectangles of every text node directly on a
sheet, control boundaries in a 2px band just outside each text field, toggle
group and outlined/icon button; the sheet content was then hidden (grain, rim,
creases and shadow kept) and the band or rectangle sampled. Contained buttons
keep their own fill and the measurements above. Results, as the lowest value
over all screens and widths, using the 2nd-percentile background pixel so
single crease strokes do not dominate, with the absolute minimum in brackets:

| Element / foreground | Lowest contrast |
| --- | ---: |
| Body and label text (ink, secondary ink, accent tab label) | 4.89:1 (3.74:1) |
| Back link `text.primary` on the yellowed top-left corner | 5.51:1 (5.35:1) |
| Large headings `text.primary` | 5.23:1 (3.25:1) |
| Text field outline `text.secondary` (`sheetFieldOutline`) | 4.20:1 (3.32:1) |
| Member filter border `text.secondary` | 4.48:1 (2.79:1) |
| **+** icon buttons `interaction.border` | 3.49:1 (2.40:1) |

The bracketed minima are isolated crease strokes and the dark corners of the
rim crossing a rectangle's edge (for text: one pixel beside the statistics
subtitle at 1280px). The accent back link measured 3.45:1 on the yellowed
corner and the default `interaction.border` field outline 2.97:1 on the wide
members search sheet; both were darkened as listed. Wide sheets stretch the
corner gradients, so repeat the measurement when a sheet gains a new
left-aligned element near a corner.

## Wax seal

`palette.wax` holds the burgundy wax colors of `WaxSealButton`
(`frontend/src/shared/ui/`), approved only for the game editor's add-player and
save actions (#388, see the
[visual design guidelines](../product/visual-design-guidelines.md#approved-wax-seal-action-buttons-in-the-game-editor)).
The `rim*` entries are gradient stops of the rim and drips, `core*` shade the
embossed centre and `relief` colors the symbol and the busy arc. These values
paint a decorative graphic only; the seal carries no text. The button's focus
outline uses the shared `interaction.focus` token. Do not reuse `wax` for other
surfaces without a PO decision.

## Wood backdrop

`palette.wood` holds the walnut table behind the game editor page only (#392,
see the
[visual design guidelines](../product/visual-design-guidelines.md#approved-wood-table-backdrop-in-the-game-editor)).
`WoodBackdrop` (`frontend/src/features/games/`) sets the document (`:root`)
background to the texture `wood/walnut-tile.webp` under an even `glaze`, so the
table scrolls with the page, covers its full height and the overscroll areas,
and Safari tints its status bar and toolbar areas with the wood rather than the
legacy light page colour from `index.css`. The tile is the original walnut
texture stacked on its vertically mirrored copy, so it repeats downwards without
a seam; each half is at least one large viewport tall and the tile at least as
wide as the window. `base` shows until the texture has loaded. The styles are
global only while the page is mounted. An empty `data-page-backdrop` marker
(here with `data-wood-backdrop`) lets the app shell's root drop its own
`background.default` through a `:has([data-page-backdrop])` rule; the header and
navigation keep their opaque felt. Do not reuse `wood` on other pages without a
PO decision.

The editor's headings and hints now sit on flat parchment sheets (see
[Parchment surface](#parchment-surface)). Focus outlines that sit
directly on the wood use the regular dark-theme tokens. Measured with the WCAG
formula over every pixel of the decoded texture with the glaze applied
(lightest grain relative luminance 0.0457, darkest 0.0059):

| Token on wood | Ratio (lightest / darkest grain) |
| --- | ---: |
| `text.primary` (status text) | 9.29 / 15.93:1 |
| Focus outline `interaction.focus` | 5.86 / 10.04:1 |

## Stone wall backdrop

`palette.stone` holds the stone wall behind the Playgroups list
and every tab of a playgroup's page only (#421, see the
[visual design guidelines](../product/visual-design-guidelines.md#approved-stone-wall-backdrop-on-the-playgroups-and-group-pages)).
`tones` colour the stone faces in turn; `joint` fills the mortar (and is the
document colour until the wall is painted) and `jointLine` outlines it; `sheen`
and `shade` light each face from the upper left; `facet` and `crack` draw the
chipped planes; `rim` and `edgeLight` give the warm resting light on the edges;
`shadow` and `edgeShadow` the shadows cast to the upper left. `glaze` (70% of the
page colour since the firelight, #451; 44% before) darkens the whole wall evenly and
was chosen together with the firelight for the contrast table below. `fireGlow` and
`emberGlow` colour the two warm glows of the off-screen fireplace.

`stoneWallTile` (`frontend/src/shared/ui/stoneWall.ts`) draws the experiment's
masonry from these tokens as one SVG tile, 1600 × 4780 units: the Lounge's 24
courses, 156 blocks and 16 raised accents, built once with no randomness. The
courses start at the top of the tile and end exactly at its bottom, and the first
and last course are drawn again across the opposite edges so their cast shadows
continue over the seam; the tile therefore repeats downwards without a visible
seam. The edge highlights and cast edge shadows take the experiment's firelight
energy (`--card-fire`², 0.09 at rest) as a parameter. `StoneBackdrop`
(`frontend/src/shared/ui/`) sets the document (`:root`) background to the glaze
over the tile drawn with the dim energy of the quiet firelight (0.16²) as an SVG
data URL (about 140 KB, generated once per theme), `max(100vw, 760px)` wide,
centred and repeated downwards, so the wall scrolls with the page and fills
Safari's bar and overscroll areas like the wood. It marks the page with
`data-page-backdrop` and `data-stone-backdrop`.

### Firelight on the stone wall

`StoneBackdrop` also lights the wall with the Lounge's quiet firelight (#451),
portalled into `<body>` behind all page content (`z-index: -1` in the root
stacking context, `aria-hidden`, no pointer events, hidden in forced colours):

- **Edges:** a second copy of the wall, drawn once with the bright energy (0.44²)
  and the same glaze, lies on the document (`<html>` is `position: relative`, the
  copy `position: absolute; inset: 0`), so it scrolls exactly with the wall. Its
  opacity cross-fades dim into bright edge light; only the edge highlights and cast
  edge shadows differ between the two drawings.
- **Glows:** two radial gradients in `fireGlow` (lower right) and `emberGlow`
  (bottom), `position: fixed`, so the fire stays in the room while the wall scrolls.
- **Signal:** `firelightModel.ts` (moved from the Playground; the approved model of
  #162 / PR #136) at the quiet levels, plus `createShimmer`: two fast channels
  (a new level every 60–180ms, ±0.02 signal units) so the edges and the two glows
  flicker slightly against each other. `stoneWallLight` maps both to the three
  opacities: edges 0–1, glows at most 0.49 and 0.365.
- **Compositor only:** the signal is sampled at 30 frames per second into opacity
  keyframes and played as Web Animations in 20-second segments; each segment
  continues the signal from the last one, so nothing repeats. Browsers run these
  opacity animations on the compositor: no script per frame, no style
  recalculation, layout or repaint while the fire flickers, and scrolling never
  waits for script. A first version that set the opacities from
  `requestAnimationFrame` restyled three elements per frame and kept the main
  thread busy, so it was replaced.
- **Reduced motion:** no animation; the layers rest at the experiment's resting
  light (edges 0.383, glows 0.4 and 0.3), also after a live change of the preference.

Measured in headless Chromium without GPU at 1280 × 900px on the Playgroups list:
while the fire flickers, a four-second trace records no `Paint` and no `Layout`
event. During six seconds of wheel scrolling the frame intervals are the same with
and without the firelight (p50 16.7ms, p95 33.4ms and 22–25% of frames above 20ms
in both; this software-rendered browser drops frames during smooth scrolling even
without it). WebKit could not be measured in the development container; the PO
checks smoothness on a real iPhone.
`GroupManager` and `GroupPage` (all tabs) mount it. Do not reuse `stone` on other pages
without a PO decision.

Content keeps the regular dark-theme tokens. Measured with the WCAG formula over
every pixel of the rendered page background in Chromium with all content hidden,
at 320, 375 and 1280px, each across more than one full tile height, **at the
brightest firelight** (bright edges, glows at their maximum 0.49 and 0.365; lightest
relative luminance 0.0721 on the warm raised edges under the glow, darkest 0.0093
in the deepest cast shadows). At rest the lightest pixel is 0.0589. The glaze and
the glow strengths were tuned together so that the peak stays within these ratios:

| Token on stone | Ratio (lightest / darkest stone) |
| --- | ---: |
| `text.primary` (headings, body and status text) | 7.29 / 15.00:1 |
| `text.secondary` (helper text) | 4.79 / 9.86:1 |
| `secondary` (gold text buttons, tab labels and indicator) and focus outline `interaction.focus` | 4.59 / 9.46:1 |
| `success.main` text | 4.97 / 10.23:1 |
| `error.main` text | 5.06 / 10.43:1 |
| `interaction.border` (icon-button boundary) | 3.11 / 6.40:1 |
| Contained primary button border `primary.light` | 3.17 / 6.52:1 |
| `primary.light` as text (default text buttons) | 3.17 / 6.52:1, below AA |
| `parchment.surface` (card against the wall) | 5.75 / 11.83:1 |
| `background.paper` (dark card against the wall) | 1.77 / 1.16:1 |

The dark `background.paper` cards (on these screens; all statistics cards are
bronze plates since #446, see [Bronze plates](#bronze-plates)) are told apart from the wall by their flat fill
against the textured masonry, as they were from the plain page (1.17:1 before);
their titles and chevrons, not their edges, identify them as controls. A contained primary
button's fill alone does not separate it from the stone (1.20 / 2.48:1, 2.49:1 on
the plain page); its lighter border does. As text, `primary.light` fails AA on the
lit stone, so text buttons directly on the wall use `color="secondary"`: the
retry actions "Playgroups aktualisieren", "Gruppe erneut laden" and "Refresh
games" in the error states. Default primary text buttons stay fine inside
dialogs, alerts and on parchment. On the Members tab, the outline of the
member filter's toggle group uses the decorative `divider` colour (MUI default,
not themed): 2.19:1 on the plain page and 1.05 / 2.13:1 on the stone (measured
with the #421 glaze), so it can
fade over a lit stone edge. The labels and the selected fill identify the
filter; the outline was already below 3:1 before and is unchanged here.

## Maple inlay text

Historical reference: the PO replaced this treatment with parchment sheets for
the remaining editor text on 2026-12-08. These tokens and styles are retained
for reference and are no longer used by the production editor.

`palette.inlay` holds the pale maple of the text inlaid into the game editor's
wood table (#409, see the
[visual design guidelines](../product/visual-design-guidelines.md#superseded-maple-inlay-text-on-the-wood-table)).
`base` is the maple colour and the fallback text colour, `light` its lighter
streaks and the varnish sheen, `grain` the darker late-wood lines drawn with
lengthwise SVG noise, and `joint` (with alpha) the 0.5px joint drawn around the
letters with four unblurred `drop-shadow`s. The styles `inlaid` (bold serif,
for headings and the group name) and `inlaidSmall` (the same in regular weight,
for the overline, count and hints) live in
`frontend/src/features/games/woodInlaySx.ts` and take the theme. The wood is
clipped to the letters with `background-clip: text` inside an `@supports`
block, so browsers without it show plain `base` text; forced-colours mode uses
`CanvasText`. The title keeps the global gold focus outline. Do not reuse
`inlay` on other elements without a PO decision.

Measured per pixel with the WCAG formula against the same table pixel with the
text hidden (Chromium, 3× device scale, joint disabled, interior fill pixels
without anti-aliased edges), the darkest fill pixel of each text reaches:

| Text (size, weight) | 320px | 390px | 1280px |
| --- | ---: | ---: | ---: |
| Title (h5, bold) | 7.05:1 | 6.42:1 | 7.18:1 |
| Group name (h6, bold) | 7.47:1 | 7.41:1 | 7.87:1 |
| "Spieler" (h6, bold) | 6.55:1 | 6.98:1 | 7.29:1 |
| Playgroup overline (regular) | 8.43:1 | 8.06:1 | 9.17:1 |
| Participant count (body2, regular) | 7.40:1 | 7.74:1 | 7.86:1 |
| Reorder hint (body2, regular) | 6.45:1 | 6.60:1 | 7.02:1 |
| Player-limit hint (body2, regular) | 7.85:1 | 7.00:1 | 7.68:1 |

The player-limit hint was measured as a copy of the reorder hint's element
placed above the action bar. The plain `grain` colour alone would reach only
about 2.9:1 on the lightest walnut; the grain is blended into the maple, so no
rendered fill pixel comes close to that.

## Marble plaques

`palette.marble` holds the historical cream-marble reference for `MarblePlaque`
(`frontend/src/shared/ui/`). The game editor's date/outcome adoption (#395) is
superseded by the approved parchment sheets (#418); see the
[visual design guidelines](../product/visual-design-guidelines.md#superseded-marble-plaques-in-the-game-editor).
The component, content styles, Storybook reference and tests are retained for
comparison, without a production consumer. A new production use needs PO approval.
`light`, `base` and `shade` shade the stone from the lit upper left; `vein`,
`fineVein` and `cloud` colour the pattern drawn with SVG noise; `highlight`
and `groove` cut the stepped frame. Content styles live in `marblePlaqueSx.ts`:
`engraved` (serif text in `engraving` with a lit lower edge), controls in dark
`well`s with `wellText`, the raised selected toggle key, the switch, `error`
for validation messages and the dark `focus` outline, which the plaque applies
to everything focused inside it. Disabled controls dim to 60% opacity. Do not
reuse `marble` on other elements without a PO decision.

Historical reference measurements with the WCAG formula over every pixel of the rendered stone inside
both plaques at 320, 375 and 1280px, veins included (relative luminance
0.501 to 0.910):

| Token pair | Ratio (darkest / lightest stone) |
| --- | ---: |
| `engraving` on stone | 7.68 / 13.39:1 |
| `error` on stone | 5.36 / 9.34:1 |
| `focus` outline on stone | 7.78 / 13.56:1 |
| `well` against the stone (control boundary) | 7.78 / 13.56:1 |
| `wellText` on `well` | 12.57:1 |
| Selected key (`light` / `base` / `shade`) against `well` | 13.00 / 10.80 / 7.96:1 |
| `engraving` on the selected key (`shade`, darkest end) | 7.86:1 |

## Felt app header and navigation

`palette.felt` holds the burgundy wool felt of the app header and the main
navigation and the header's embroidered wordmark, approved for both on every
page (see the
[visual design guidelines](../product/visual-design-guidelines.md#approved-felt-app-header-and-navigation)).
`base` is the even cloth colour; `fibre` and `shadow` colour the light and dark
fibre grain drawn with SVG noise (`shadow` also the drop shadows, the pressed
destination's inner shadow and the text shadows). `hover` (white at 4%) lightens
a hovered navigation destination or account button; `pressed` (`shadow` at 40%)
darkens the current page's destination, which is also underlined in
`secondary.main`. `braid`, `braidLight` and `braidShade` colour the 6px woven
gold band that separates header and navigation on wider screens (a decorative
`::before` of the navigation, which gets the same top padding). `threadLight`,
`thread`, `threadShade` and `threadGap` fill
the cream satin-stitch threads that `embroidered` clips to the wordmark;
`threadEdge` is used only for the thin letter outline. The styles
(`feltHeader`, `feltNavigation`, `feltDestination`, `embroidered`) live in
`frontend/src/app/feltSx.ts`; the cloth colour is the last layer of each
`background` shorthand so the breakpoint-specific backgrounds keep it. Header
and navigation keep the global gold focus outline. Do not reuse `felt` on other
elements without a PO decision.

Measured with the WCAG formula over every pixel of the rendered cloth (header
text hidden) at 320, 390 and 1280px, single bright fibre specks included
(relative luminance 0.0165 to 0.1205):

| Token pair | Ratio (lightest / darkest cloth) |
| --- | ---: |
| `thread` (account button, wordmark thread body) on cloth | 5.22 / 13.39:1 |
| `threadShade` (wordmark thread flank) on cloth | 3.76 / 9.65:1 |
| `threadGap` (darkest wordmark fill stripe) on cloth | 3.44 / 8.81:1 |
| `threadEdge` (0.6px letter outline only) on cloth | 2.74 / 7.03:1 |
| Focus outline `interaction.focus` on cloth | 3.29 / 8.44:1 |

Navigation destinations, measured the same way over each destination's own
area (text hidden) at 320, 390 and 1280px:

| State (relative luminance) | `thread` text and icon | Gold underline / focus outline |
| --- | ---: | ---: |
| Resting (0.0175 to 0.1164) | 5.35 / 13.18:1 | 3.37 / 8.31:1 |
| Hovered, `hover` (0.0239 to 0.1302) | 4.94 / 12.04:1 | 3.11 / 7.59:1 |
| Current page, `pressed` (0.0074 to 0.0472) | 9.16 / 15.50:1 | 5.77 / 9.77:1 |

A first `hover` of white at 8% (also MUI's default `action.hover`, which the
account button used) measured 4.50:1 for the text and 2.84:1 for the outline
and was lowered to 4%.

The wordmark is large text (at least 20px, bold), so its fill needs 3:1. Measured
per pixel against the same cloth pixel with the text hidden (Chromium, 3×
device scale, outline and shadows disabled, interior fill pixels without
anti-aliased edges), the darkest fill pixel reaches 3.99:1 at 320px, 3.85:1 at
390px and 3.89:1 at 1280px. Only the thin `threadEdge` outline falls below 3:1,
against the brightest single specks.

Below the `sm` breakpoint the wordmark is 1.25rem with 0.01em letter spacing,
narrower than the regular 1.5rem wordmark before the felt header, so account
names that fit beside it before still fit (#406).

## Mana liquid channels

`palette.statistics` holds the liquid channels and seals of the four statistics
reports (#411, see the
[visual design guidelines](../product/visual-design-guidelines.md#approved-mana-liquid-channels-in-the-statistics-reports)).
`channel`, `channelDeep` and `channelEdge` draw the recessed track,
`liquid`/`liquidDeep` the neutral brass of player and seat rows and
`blackLiquid`/`blackLiquidDeep` the stand-in for Mana black; the other colours
come from `palette.mana`. A multicolour deck's liquid is computed at runtime
from these tokens by `mixColors` in `statisticsColors.ts` (OKLab average,
chroma restored to the inputs' average, at most 2.5×). `gloss`, `shade` and `bubble` are the translucent
highlights, `seal*` the neutral seal and the ink on seals. The components
`RateChannel`, `RateFigure`, `StatisticsSeal` and `DeckSeals` live in
`frontend/src/features/statistics/RateChannel.tsx` (Storybook:
`Patterns/Rate channel`); bubbles are opt-in (`bubbles`, report rows only), so
teaser channels stay static. The motion is `useRateMotion` in
`statisticsMotion.ts`, driven by the shared bounded frame clock in
`frontend/src/shared/motion/boundedFrameClock.ts`. Channels and seals are
`aria-hidden`; the exact rate is a visually hidden text next to the animated
counter. In forced-colours mode the track uses `Canvas`/`CanvasText`, the fill
`Highlight`, and bubbles are removed.

Computed with the WCAG formula on the flat token colours:

| Pair | Contrast ratio |
| --- | ---: |
| Seal ink on W / U / R / G / C seals | 14.10 / 8.47 / 8.25 / 9.62 / 7.36:1 |
| Seal ink on the brass seal | 8.89:1 |
| Light seal ink on the Mana-black seal | 6.38:1 |
| Fill top colour vs. lighter track: W / U / R / G / C | 11.49 / 6.90 / 6.72 / 7.84 / 6.00:1 |
| Fill top colour vs. lighter track: brass / Mana-black stand-in | 8.45 / 4.26:1 |
| Blended deck colours (all 26 multicolour identities) vs. lighter track | 5.36:1 (BR) to 9.55:1 (WG) |

The channel is decorative and always accompanied by the exact rate as text;
the darker lower half of the Mana-black stand-in (`blackLiquidDeep`) is a
shading only and is not relied on for the fill boundary.

## Bronze plates

`palette.bronze` holds the matte bronze plates of the statistics landing teasers,
the "Statistik im Fokus" card, the report chooser categories and the four reports
(cards, seat sections, desktop tables, the Mana list, loading and empty states)
only (#446, see the
[visual design guidelines](../product/visual-design-guidelines.md#approved-bronze-plates-for-the-statistics-cards)).
`surface` is the plate colour; `brush` and `patina` tint the texture; `rimLight`
and `rimShade` light the raised rim (`rimShade` is also the plate border and the
engraved line colour); `recess` shades the field and the sunken press of plate
links; `engraveLight` is the light lower edge of engraved text and lines; `wash`
and `pressed` are the translucent hover and press sheens (`pressed` is the MUI
buttons' press colour inside `bronzeTheme`, under the same sunken `recess` shadow as
plate links; both lighten, so the ink never loses contrast); `ink`, `inkSecondary` and `focus` are the engraved ink
and the focus outline. `bronze.statistics` replaces `palette.statistics` on the
plates: dark grooves (`channel*`), the patina-brown neutral fill (`liquid*`) and a
lighter lower end of the Mana-black fill (`blackFillDeep`; the black seal keeps
`blackLiquidDeep`), a weaker liquid `shade`, so every fill keeps 3:1 against the groove
down to its shaded lower part, the
dark patina neutral seal (`seal`, `sealNeutralInk`), light bronze seal settings
(`sealEdge`), a less glossy enamel (`gloss`) and the light lip below grooves and
seals (`edgeLight`, transparent in `appTheme`, so channels outside plates are unchanged).

`BronzePlate` (`frontend/src/features/statistics/BronzePlate.tsx`, Storybook:
`Patterns/Bronze plate`) renders a `Card` with the rim and a recessed field (with
optional padding `p`; the plate takes the `ref` that the reports' row motion moves) and
provides the nested `bronzeTheme` (dark ink for `text.*` and `secondary`, the
engraved `divider`, the dark focus outline and `bronze.statistics`). The texture
is one 480px SVG tile drawn in code with fixed seeds: stretched fractal noise for
the fine horizontal brushing, a slower one for the patina, `stitchTiles` for a
seamless repeat; each card shifts it by an offset derived from a stable seed. Two
broad, translucent light gradients add the matte sheen. The helpers live in
`bronzeSx.ts` next to the component: `bronzeTexture` and `plateOffset` draw and
shift the tile, `plateBackground` paints the plate (or, placed by offset and plate size,
an exact copy of it on an element inside the plate), `bronzePress` gives links
and buttons the hover sheen and the sunken press; `engraved.rule` and
`engraved.top`/`engraved.bottom` draw engraved dividers and row separators; the
desktop tables add the light edge on top of each body row's cells. Ripples are off.
`bronzeTheme` extends the shared MUI button style with a theme variant: the sort and
"Kennung anzeigen" buttons fade their hover sheen in 150 ms (immediately under reduced
motion) and sink with the `recess` shadow while pressed. The Mana rows share one plate
and are transparent at rest; while the row motion moves one (`data-moving`, with its
offset in the plate and the plate's size as CSS variables), `movingBacking` gives it an
opaque copy of the plate and raises it, so crossing rows never paint their text over
each other. In forced-colours mode the plate shows `Canvas` with a `CanvasText` border.

Measured with the WCAG formula over every pixel of the bare plate field (content
hidden, 6px shadowed edges cropped) in Chromium at 390px: the three landing plates,
the three chooser plates and the expanded group category, every plate of the four
phone reports, the overview spotlight and, at 1280px, the two desktop table plates.
Each plate with a link or button is measured again with it hovered (its content
hidden, its sheen painted). The three `bronze plates hold …` browser tests in
`frontend/e2e/statistics.pw.ts` repeat these checks; `MTG_MEASURE=1` prints the values.
At rest the darkest relative luminance is 0.204–0.239 (patina), the lightest
0.416–0.458 (brushing and sheen). Hovered, the darkest point is 0.227–0.297 and the
lightest 0.447–0.502: the `wash` only lightens, so no hovered point is darker than at rest.

| Token on bronze | At rest (darkest / lightest point) | Hovered (darkest / lightest point) |
| --- | ---: | ---: |
| `ink` (`text.primary`, `secondary`, titles, rates, links) | 4.73 / 9.46:1 | 5.16 / 10.27:1 |
| `inkSecondary` (`text.secondary`, counts, overline, status texts) | 4.63 / 9.25:1 | 5.04 / 10.04:1 |

| Token on bronze | Ratio |
| --- | ---: |
| `focus` outline vs flat `surface` | 6.17:1 |
| `rimShade` (plate border, engraved lines) vs flat `surface` | 3.30:1 |
| `surface` against the stone tones | 2.97–3.58:1 |

Computed on the flat token colours of `bronze.statistics`:

| Pair | Contrast ratio |
| --- | ---: |
| Seal ink on W / U / R / G / C seals (unchanged) | 14.13 / 8.48 / 8.27 / 9.63 / 7.37:1 |
| `sealNeutralInk` on the dark patina seal | 9.10:1 |
| Light seal ink on the Mana-black seal (unchanged) | 6.38:1 |
| Fill vs. groove (`channel`): W / U / R / G / C | 12.90 / 7.74 / 7.55 / 8.80 / 6.72:1 |
| Fill vs. groove: neutral patina (upper / lower end) | 4.47 / 3.82:1 |
| Fill vs. groove: Mana-black stand-in (upper / lower end) | 4.77 / 3.68:1 |
| Blended deck colours (all 26 multicolour identities) vs. groove | 6.01:1 (BR) to 10.72:1 (WG) |

The flat pairs overstate the rendered edge: the liquid's gloss and `shade` overlay and
the groove's gradient and inner shadow meet at the fill's lower part, where the fill is
darkest and the groove lightest. The browser test therefore also compares, on every pixel
row inside the channel border, the middle of each fill with the groove 3px past its end,
for every report fill between 3 % and 90 % at 390px. Lowest rendered ratios: neutral
3.37:1 (player and seat rows), Mana black 3.33:1, the other Mana colours 5.72:1 (C) to
10.63:1 (W), deck blends 6.61:1.

## Coexistence and fixture

There is deliberately **no CssBaseline or global theme reset**. Emotion retains
its default insertion order after `index.css`; do not add `injectFirst` while
legacy type selectors coexist. MUI-specific overrides neutralize the legacy
input focus outline and button disabled opacity only on the corresponding MUI
components. Remaining native legacy panels keep their existing CSS. Authentication and session
recovery use MUI with auth-local `sx`, including a full-viewport dark background,
flowing forms and safe-area padding; they do not reuse `.session`, `.forms`,
`.success` or `.error`, whose legacy specificity can override MUI styles. Migrated
statistics and the Playgroups overview consume the theme directly and no longer
use the light `.legacy-view` wrapper or their legacy selectors. The Playgroups collection uses compact cards with separate Overview and record-game
actions and a top-right create button opening a one-field MUI dialog (#192).
Duplicate names receive distinguishing UUID prefixes; roles and manual join
controls are absent. API and session/request lifetimes are preserved. New global resets require a separate
review of native forms; do not assume ThemeProvider scopes global CSS.

Run `npm run dev` in `frontend/`, then open `/dev/theme.html`. This separate
development HTML entry imports the same legacy CSS and provider as the app and
shows Button, TextField, Card and raised Paper, long text, statuses, disabled
controls, selection and validation. Tab through the controls; submit an empty
name and correct it. The fixture has no API access, is not linked from the app,
is guarded by `import.meta.env.DEV`, and is not a production build entry.
`ThemeFixture.test.tsx` checks observable validation, labelling and selection;
the existing `App.test.tsx` flows also run under the production provider.

The [Storybook component workshop](storybook.md) shows the same fixture as
`Foundations/Themed controls`, next to palette and typography pages generated
from `appTheme` and isolated component stories.

## Rendered contrast verification

Chrome computed styles were sampled with `index.css` loaded, after hover/pressed
transitions, and with actual Tab focus. Relative luminance ratios use the WCAG
sRGB formula and the effective opaque ancestor background (including disabled
input text fill). These are measurements of the representative fixture, not a
claim about every possible future component or background combination.

| Rendered presentation | Contrast ratio |
| --- | ---: |
| Cream wordmark / page | 15.08:1 |
| Cream input/content / paper | 12.89:1 |
| Secondary text / raised surface | 7.69:1 |
| Primary button text, normal / hover / pressed | 6.05 / 4.83 / 7.64:1 |
| Primary button boundary / surrounding paper | 5.61:1 |
| Primary text action, hover / pressed | 5.08 / 4.88:1 |
| Gold selection text/stroke, normal / hover / pressed | 8.13 / 7.37 / 7.07:1 |
| Gold keyboard outline / surrounding paper (including focused error input) | 8.13:1 |
| Input boundary / paper | 5.50:1 |
| Error helper text and input boundary / paper | 8.96:1 |
| Disabled button/input text / raised disabled fill | 4.99:1 |
| Success / warning / error / info text on raised surface | 7.98 / 8.08 / 8.13 / 8.15:1 |
| Inherited pale-blue text/outline, normal / hover / pressed on raised surface | 10.57 / 8.43 / 8.43:1 |
| Inherited pale-blue contained text, normal / hover / pressed | 7.70 / 4.74 / 4.74:1 |

Ordinary text clears AA 4.5:1, applicable boundaries/focus indicators 3:1.
The primary fill alone has insufficient boundary contrast against paper; its
lighter explicit border provides the boundary. Focus outlines are offset onto
the surrounding surface. Disabled controls are exempt from those WCAG contrast
criteria, but these examples still clear 4.5:1. Decorative dividers need not
clear 3:1 and must not carry essential state. Check additional combinations when
migrating screens, especially links, other button colors and other primitives.

Visual inspection at 320px, 390px and 1280px covered the fixture, long text,
keyboard focus and existing native auth/protected forms. Browser smoke checks
use intercepted fixture API responses; they supplement existing frontend tests
and do not establish backend end-to-end acceptance or screen-reader support.
