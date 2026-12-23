# Visual design guidelines

**Status:** Living, PO-approved visual direction; initial baseline documented
2026-10-29. Only the **Approved** sections below are binding for production UI.
**Exploration** and future ideas are not feature specifications or implementation
authorization.

**Scope:** Visual identity and interaction character of the production frontend.
The [frontend redesign](frontend-redesign.md) owns feature behavior and navigation;
[frontend-theme.md](../development/frontend-theme.md) documents technical use of
the shared [MUI theme](../../frontend/src/theme/theme.ts); the
[motion playground](../development/motion-playground.md) records experiments.
Do not duplicate token values or API/product rules here.

## Approved: visual north star

The app should feel like a **welcoming, lived-in, quietly magical common room**
where a close-knit group gathers to play: warm, comfortable, personal, and
inviting, without losing the clarity of a modern mobile application.

The Product Owner named the **Gryffindor common room** as a reference for the
*feeling*, **not** as a set, art direction or brand to replicate. The product is
**not** a tavern, pub, inn, bar or medieval drinking-hall aesthetic. In
particular, do not introduce bar or hospitality motifs to express this mood.

### Original work, not franchise imitation

Translate the emotional qualities into an independent visual language.
Do not recreate recognizable layouts, emblems, crests, school branding, props,
artwork, character references or distinctive graphic compositions from the
Harry Potter/Hogwarts world. Do not introduce franchise names or marks into
product UI or assets. Prefer original designs and properly cleared materials;
review any proposed external artwork for rights before adoption.

Ideas such as soft warm light, familiar furnishings, textiles, wood and
subtle magical details may be **explored** in the playground. This sentence
does not approve any particular decoration, illustration, animation, asset,
texture or new component for production.

## Approved: existing UI foundations

Preserve the already agreed and implemented [shared visual system](frontend-redesign.md#shared-visual-system):
the warm dark palette with burgundy and muted gold; readable cream text;
modern system sans-serif for controls with restrained serif wordmark;
8px spacing, modest rounding, touch-friendly controls, visible focus and
semantically distinguishable states. (Scoped exception: the embroidered wordmark
on the felt app header, see below. The former engraved marble headings are
superseded by the parchment sheets' system sans-serif.) Use semantic tokens from
`frontend/src/theme/theme.ts` instead of hard-coded new colors. Follow the
[theme guidance](../development/frontend-theme.md) for component states and
contrast checks.

Keep the UI mobile-first and usable at the table. Motion should communicate
interaction, respect reduced-motion preferences and not compromise readability
or performance. The [current redesign scope](frontend-redesign.md#shared-visual-system)
still excludes decorative animated rain/fire, individualized room themes and
background illustrations. A playground example does not override these limits.

## Approved: high-level surface hierarchy

The PO's direction in [issue #182](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/182)
is **dark in the background, light in the foreground**. Prefer dark, warm
supporting surfaces to create depth and a cozy frame, with lighter, well-defined
content surfaces for primary information and controls when this improves
separation, readability and scanning. Preserve accessible contrast, the existing
burgundy/brass/cream language, shared semantic tokens and recognizable Mana colors.

This is a material-agnostic directional principle, not a requirement to lighten
every component, use wood everywhere or restyle existing production screens.
Exceptions may better serve usability, legibility or the approved visual system.
The existing UI foundations above remain applicable; this direction alone does
not authorize production changes or a palette inversion.

The specific **wood backdrop / parchment foreground** interpretation in the
[Mana material comparison](../development/motion-playground.md#inverse-mana-material-study-182)
is a Playground experiment. This high-level direction approves no material,
texture or component for production by itself. The only approved adoptions so
far are the scoped exceptions below: parchment player cards, wax-seal action
buttons, the wood backdrop and flat parchment sheets for date/outcome, headings and
hints, each for the game editor only, parchment playgroup, game and deck list
cards, the felt app header and navigation on every page, the parchment app
notice, the parchment saved-game confirmation, the parchment invitation dialog
with its share and copy wax seals, the wax seals of the selected create, invite
and game-recording entry actions, the
parchment dialogs of the playgroup and profile-claim areas with their wax-seal
main actions, the personal deck editor’s stone backdrop, parchment surfaces and
wax-seal actions, the stone wall and parchment surfaces of the personal deck collection, the stone wall, parchment surfaces and edit/delete wax seals of the game details page, the stone wall, parchment sheets and wax-seal main actions of the
public sign-in, invitation and claim pages, the parchment full card view, the Mana liquid channels of the statistics reports, which adopt
presentation only and no material, and the bronze plates of the statistics
teasers, the overview spotlight, the report chooser and the five reports.

## Approved: Commander signet

On 2026-12-15 the PO approved the [#524 wireframes](../design/524/) to keep
the full saved landscape artwork visible and give every combination the
same footprint. The shared decorative frame is S (48×35px) on statistics
landing and report rows and M (64×47px) on player seats, deck picker rows
and games history. L (112×82px) is used on deck cards and game details
participant cards ([#525](#deck-cards-and-game-details-525)).

Use a quiet recessed theme surface with no dashed line. Scale unadjusted images
to fit without cropping. For a [custom framing](#artwork-framing-575), fill the
slot around the saved focal point instead. Keep the thin ink border, small radius
and subtle shadow. Keep each slot fixed during loading and on artwork fallback.
Offsets below are measured from the frame's top left as percentages of
its width and height. Scale both dimensions by the same fraction.

| Cards | Commander placement in saved order | Companion placement on top |
| --- | --- | --- |
| Single | Full frame | — |
| Single with Companion | 75% at (12.5%, 0%) | 40% at (30%, 60%) |
| Partners | 48.5% each at x = 0% and 51.5%, vertically centred | — |
| Partners with Companion | Same widths and x positions, y = 12% | 40% at (30%, 55%) |

Each Commander gets its own bold line. Follow with the Companion if present,
in upright secondary ink with a drawn, decorative C ring and a screen-reader
prefix “Companion: ”. Show the quiet deck name only where applicable. Let all
names wrap. Keep the frame hidden from assistive technology. In the M and S
views the existing row or card stays the target; on deck cards and game
details the frame itself becomes one (#525).

- Seats lead with the player and omit the deck name. Picker rows include the
  deck name and any historical assignment note.
- History leads with the winner, uses regular Commander lines, omits the deck
  name and ends with the date. A draw shows a dash in the empty frame.
- Statistics landing and report deck rows show the saved Companion at the
  bottom centre of the S signet and on its own C-ring line below the
  Commanders. Keep the existing deck metadata (#526).

### Deck cards and game details (#525)

The PO approved the [#525](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/525)
part of the [#524 wireframes](../design/524/) on 2026-12-15. It supersedes the
artwork clusters of the deck cards (#199, #431) and the artwork grid of the
game details participant cards.

- **Views:** the personal deck collection (`/decks`), member deck pages and
  game details participant cards show the L signet.
- **One target:** the whole frame (at least 44px) opens the
  [full card view](#approved-parchment-full-card-view) at the first card. Its
  accessible name lists the cards, for example “Karten anzeigen: Tymna the
  Weaver, Kraum, Ludevic's Opus, Companion Lurrus of the Dream-Den” (“Karte
  anzeigen: …” for a single card). There are no per-artwork targets. Hover,
  press and focus follow the parchment artwork-slot styles (#415, #431).
- **Pencil (personal collection only):** a small round pencil icon (≈22px)
  sits half outside the frame's top-right corner with a 44px target and opens
  the artwork gallery. Frame and pencil are sibling targets, never nested,
  with their own focus outlines; the pencil target stays inside the card and
  clear of the text region.
- **Deck card text:** Commander lines, the Companion line, the deck name with
  its ManaBox link and the colour identity; the personal card keeps “Deck
  bearbeiten” and its editor target. The former “Companion: X” line is replaced.
- **Game details text:** player name with the winner icon, Commander lines,
  the Companion line and the deck name with its ManaBox link. The Companion
  line replaces the Companion information popover (`Ⓒ`), and the Companion
  artwork behind the Commanders is gone.

### Artwork framing (#575)

The existing gallery offers **Ausschnitt anpassen** for the current illustration,
including the default. Keep the action disabled until the image is usable.
Use the gallery theme for the nested dialog. Start with a wide draggable image
and support two-finger pinch, arrow keys and individual directional buttons.
Show the zoom percentage beside a 100–300% slider and minus/plus buttons.
Preview wide, square and portrait crops together below the controls. Keep
**Zurücksetzen** separate from the bottom **Abbrechen** and **Übernehmen** actions.

Use the [same point and zoom](decks-api.md#artwork-framing) for all cropped
views of a slot, including read-only views and previous games. Clamp the
display at the edges without changing the saved point. Apply custom framing
to all three signet sizes. Keep the original options and full cards unchanged.

## Approved: parchment player cards in the game editor

The PO approved the parchment surface from the Lounge study (#165) for **one
component only**: the player cards of the game editor ("Spiel erfassen" /
"Spiel bearbeiten"), implemented as `PlayerSeatCard` in
[issue #382](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/382).

- **Adopted:** paper grain, irregular torn edge, the rolled-paper barrel on the
  left edge (three-part, so its caps keep their shape at every card height),
  dark ink text and controls on the light sheet, and a short height animation
  for expanding/collapsing that is immediate under reduced motion. This applies
  to empty, collapsed and expanded cards.
- **Superseded by [#524](#approved-commander-signet):** the #382 portrait
  tile (52×64px), split partner crops, round Companion badge and italic
  Companion line. The decision to omit the deck name on seats still applies.
- **Kept from the existing foundations:** system sans-serif typography,
  the left drag grip, the chevron toggle and the editing
  behavior. Moving up/down moved from card buttons into a menu opened by
  tapping the grip (PO decision during #382).
- **Drag and drop (PO decision, 2026-11-28, #384):** reordering adopts the
  Lounge playground's sortable-table behavior as a whole: a slightly tilted,
  lifted copy of the whole parchment card follows the finger, the held slot
  stays as a dashed placeholder, the other cards preview their places by
  transform, the order commits on drop with a short landing (about 260ms,
  ease-out; skipped under reduced motion), and the page edge-scrolls. Only the
  behavior is adopted; Lounge lighting and materials remain unapproved.
- **Not approved:** the mini wax-seal toggle, playground deck-mark tiles,
  serif player names, stone, firelight or any other Lounge material, and
  parchment on surfaces or screens beyond the player cards and the separately
  approved editor sheets and list cards. Each further use needs its own PO decision.
  (The wood backdrop, editor sheets, list cards and the stone wall on the
  playgroups list and group pages, with its firelight, were approved later, see below.)

Colors come from the `parchment` palette entry and the nested `parchmentTheme`
described in the [theme guidance](../development/frontend-theme.md#parchment-surface).

## Approved: parchment playgroup, game and deck cards

The PO extended the parchment sheet of the player cards to the main list cards
in [issue #415](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/415).
All of them use the shared `ParchmentCard` (`frontend/src/shared/ui/`), which
`PlayerSeatCard` uses as well.

- **Cards:** the playgroup cards on the "Playgroups" page (and formerly the
  Dashboard, removed in [#433](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/433)),
  the game cards (`CompactGameCard`) in the playgroup overview and the
  playgroup's game list, and the deck cards (`SavedDeckCard`) on "Decks" and,
  read-only, on a member's deck page.
- **Adopted:** paper grain, irregular torn edge and dark ink text and controls,
  as on the player cards, with the existing sans-serif typography, layout and
  content.
- **Rolled edge:** only the larger playgroup cards carry the barrel; the
  compact game and deck cards do not.
- **Feedback:** hover and press darken the paper with a translucent ink wash
  that keeps the grain visible, instead of the dark theme's overlays; focus
  outlines use the dark ink focus color. Hover fades in briefly (immediate
  under reduced motion); press responds immediately.
- **Unchanged:** the page background (no wood on these pages), loading
  placeholders, empty-state cards, the "Statistik im Fokus" card, dialogs,
  alerts and every other card. A card's dialog keeps its own style; the full
  card view opened from a deck or game card was later moved to parchment by
  [#501](#approved-parchment-full-card-view).
- **Not approved:** drag and drop for these cards, the wood backdrop, wax
  seals (except the playgroup cards' record seal, later approved in
  [#471](#approved-wax-seals-for-selected-entry-actions)), marble or other
  materials on these pages, and parchment on any other surface. Each needs its
  own PO decision.

### Member cards on the members page

The PO extended the same sheet to the member rows of a playgroup's members page
in [issue #429](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/429).

- **Cards:** every member in the members list is a compact `ParchmentCard`
  **without** the rolled edge; the cards are separated by a gap instead of
  dividers. Content, layout and behavior of a row stay the same.
- **Feedback:** the whole card carries the ink wash on hover and press. The
  actions button is an ink-outlined control with the parchment hover and
  pressed tones; pressing it does not press the card. Focus outlines use the
  dark ink focus color and stay inside the list's scroll area.
- **Unchanged:** the ownership transfer box, alerts, the empty state and all
  dialogs keep the dark style, except the invitation dialog, which became the
  [parchment dialog pilot](#approved-parchment-dialog-with-unroll-animation-pilot)
  (#456), and the members page's other dialogs, which followed in the
  [playgroup and profile-claim rollout](#approved-parchment-dialogs-in-the-playgroup-and-profile-claim-areas) (#457).
  The actions menu kept the dark style until the PO moved it onto a
  [parchment scroll](#approved-parchment-scroll-for-the-member-actions-menu) (#468). The heading, the invite and
  quick-profile buttons, the filters and the search later moved onto
  [page heading sheets](#page-heading-sheets) (#437).
- **Not approved:** drag and drop for member cards and any other material on
  the member cards.

## Approved: wax-seal action buttons in the game editor

The PO approved an icon-only wax seal for **two actions only**: "Spieler
hinzufügen" and "Spiel speichern" in the game editor ("Spiel erfassen" /
"Spiel bearbeiten"). The component `WaxSealButton` was built as a candidate in
[#387](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/387) and
adopted in [#388](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/388).

- **Adopted:** the burgundy seal of the Lounge prototype (#160): irregular rim,
  small drips, embossed core and a cream/gold relief symbol; hover/focus
  brightening, a short press compression, a desaturated disabled state and a
  rotating arc while saving (a static dotted ring under reduced motion).
- **Icon-only:** no visible label. The symbols are a person with an offset "+"
  (add player) and a floppy disk (save). The accessible names stay "Spieler
  hinzufügen", "Spiel speichern" and, while saving, "Spiel wird gespeichert…".
- **Size and layout:** 88px seals in one action bar at the end of the form,
  add player on the left, save on the right, error alerts directly above the
  bar ([approved wireframe](../design/388/README.md)). The bar scrolls with the
  form and is not fixed to the viewport. At six players a short line
  "Maximal 6 Spieler" above the bar explains the disabled add-player seal.
- **Not approved:** wax seals on any other action, dialog or screen (except the
  share and copy seals of the [parchment dialog pilot](#approved-parchment-dialog-with-unroll-animation-pilot), #456,
  the main actions of the [playgroup and profile-claim dialogs](#approved-parchment-dialogs-in-the-playgroup-and-profile-claim-areas), #457,
  the main actions of the [game, deck and editor-leave dialogs](#approved-parchment-dialogs-with-wax-seal-main-actions-in-the-game-deck-and-editor-leave-areas), #462,
  the [selected entry actions](#approved-wax-seals-for-selected-entry-actions), #471,
  the main actions of the [public pages](#approved-stone-parchment-and-wax-on-the-public-pages), #490,
  and the edit and delete actions of the [game details page](#approved-stone-wall-parchment-and-wax-on-game-details), #522), the
  visible-label variant of the prototype in the game editor, the mini wax-seal toggle on player
  cards and any other Lounge material. Each needs its own PO decision.

Colors come from the `wax` palette entry described in the
[theme guidance](../development/frontend-theme.md#wax-seal).

## Approved: wax seals for selected entry actions

The PO extended the burgundy seal to **create, invite and game-recording
entry actions** in [issue #471](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/471).
Routes, permissions, wording and accessible names are unchanged.

| Route / state | Action | Relief | Size | Caption |
| --- | --- | --- | --- | --- |
| `/playgroups` heading | Playgroup erstellen | "+" | compact | none (icon-only) |
| `/decks` heading | Deck erstellen | "+" | compact | none (icon-only) |
| `/decks` empty collection | Erstes Deck erstellen | "+" | prominent | yes |
| `/playgroups` list cards | Spiel erfassen (per playgroup) | quill | compact | none since [#538](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/538) |
| Shared playgroup header (#482), including statistics reports | Spiel erfassen | quill | 40px inline (#534) | yes |
| Members tab | Spieler einladen | person with "+" (as #388) | prominent | yes |
| Members tab | Schnellprofil erstellen | person with a lightning bolt | prominent | yes |
| Saved-game confirmation | Noch ein Spiel – gleiche Spieler | two circling arrows | prominent | yes |

- **Material:** the existing `WaxSealButton` seal of #388/#456 with its hover
  and focus brightening, press compression, disabled appearance and busy arc.
  The same action uses the same relief on every route.
- **Captions:** the two former icon-only "+" actions stay icon-only, and the
  playgroup cards' record seal has been icon-only since #538. Every other
  action keeps its caption below the seal except the shared playgroup header,
  which places it alongside. Captions wrap between words only.
- **Sizes:** compact seals (52px) in page headings and on playgroup cards,
  prominent seals (80px) for page actions. The shared playgroup record link
  uses a 40px seal with a combined target of at least 44px per side. The saved-game seal is centered and the two member seals share one row.
- **Links stay links:** the record actions remain real links (`WaxSealLink`),
  so modifier-click, new tabs and the editor's navigation guard keep working.
  The playgroup card's seal sits beside the card's own action, on its right
  and vertically centred, never inside it (#538; previously below it).
- **Busy states:** the invitation seal shows the busy arc while its invitation
  is created and stays focusable, so focus can return to it after the dialog;
  the quick-profile seal shows it while its profile is created. Neither starts
  a second request.
- **Reduced motion and forced colours:** no seal transitions or animation, and
  the static dotted busy ring. Under forced colours the seal keeps its own
  colours, while captions and the focus outline use system colours.
- **Outside this entry-action approval:** dialog main actions are covered separately
  by [#457](#approved-parchment-dialogs-in-the-playgroup-and-profile-claim-areas).
  The invitation dialog's stamp choreography on pages, other dialog main actions
  (#462), the game pickers' create actions (#462
  keeps them as ink buttons), the personal deck editor's actions and add-actions
  (#473), game-detail edit/delete (later approved in
  [#522](#approved-stone-wall-parchment-and-wax-on-game-details)), other destructive, navigation, back, cancel and
  close controls, filters, toggles, search and retry controls, and a global
  button override. Each needs its own PO decision.

## Approved: wood table backdrop in the game editor

The PO approved the walnut wood backdrop from the inverse Mana material study
(#182) as a **page backdrop for the game editor only** ("Spiel erfassen" /
"Spiel bearbeiten"), implemented in
[#392](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/392), so
the parchment player cards visibly lie and move on a table.

- **Adopted:** the original local walnut texture with its even 8% dark glaze
  as the page background behind the whole page below the app header and across
  the full window width; the content column stays centered on it.
- **Scrolls with the page (PO decision, 2026-12-01):** the table moves with
  the content, so the page reads as looking down at items on a table. It
  replaces the still table first specified in #392. The texture repeats
  downwards as a tile of itself and its vertically mirrored copy, without a
  visible seam.
- **Scope of the backdrop change:** app header, player cards, wax seals,
  alerts, pickers and drag and drop keep their own rules. The date/outcome
  surfaces were subsequently redesigned as the parchment sheets below.
- **Material, not illustration:** the PO treats the texture as a surface
  material; it is a deliberate exception to the redesign's exclusion of
  background illustrations, limited to this page.
- **Not approved:** wood on any other page, a wood "table top" panel,
  wood-specific drag shadows, stone (later approved for other screens,
  see [the stone wall](#approved-stone-wall-backdrop-on-the-playgroups-and-group-pages)),
  firelight (later approved on the stone wall only), the window or any other Lounge material. Each needs its own PO
  decision.

Colors come from the `wood` palette entry described in the
[theme guidance](../development/frontend-theme.md#wood-backdrop).

## Approved: parchment sheets in the game editor

The PO gave final visual approval on **2026-12-08** for **Spieldatum** and
**Spielausgang** in the game editor ("Spiel erfassen" / "Spiel bearbeiten"),
implemented in [PR #418](https://github.com/GandalfTheJunior/mtg-commander-stats/pull/418).
The flat sheets replace the marble plaques for these two sections. The later
2026-12-08 extension to the remaining editor text is recorded below.

- **Material:** the player cards' paper grain and light parchment palette,
  with uneven torn edges, small creases, stronger yellowing around the rim,
  and a shallow shadow following the sheet silhouette on the wood table.
  The sheets have **no rolled left edge**. The reading area stays clear.
- **Ink:** one dark, rough contour around the date field and the win/draw
  control, with uneven pressure, tiny dry-fibre gaps and subtle bleed.
  The divider between win and draw uses the same ink treatment. Original
  static SVG geometry interprets the PO's references; no stock images are used.
- **Text and controls:** system sans-serif headings and labels in dark ink;
  the stone engraving and dark recessed wells are superseded. The selected
  outcome remains underlined, touch targets remain at least 48px, and native
  date validation, accessible labels and error descriptions remain intact.
- **States:** date errors use the parchment error color; disabled controls
  remain legible. Keyboard focus is a separate dark outline. Forced colors
  replace decorative frames with system borders and system selection colors.
- **Scope:** the PO subsequently extended the flat sheets to the editor
  header and hints (see the superseded inlay section below) and to the page
  headings listed in the next section. Ink frames remain limited to
  date/outcome controls. Player cards retain their rolled edges.

The [theme guidance](../development/frontend-theme.md#parchment-surface)
owns palette use and rendered text-contrast measurements for both helper states.

### Page heading sheets

The PO extended the same flat sheet (`ParchmentSheet`, shared in
`frontend/src/shared/ui/`) to page headings and their page-level controls in
[issue #437](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/437).
One continuous sheet holds each group of elements:

- **Playgroups (`/playgroups`):** **Meine Playgroups** with its **+** seal.
  The former visible **Playgroups** title is removed; **Meine Playgroups** is
  the page's h2 and labels the section. The explicit list's loading and empty
  messages join this sheet. Default-entry loading has a short status sheet,
  and the list failure uses a recovery sheet for the guidance, alert and retry.
- **Decks (`/decks`):** **Meine Decks** with its **+** seal and the search
  field when it is shown. Since [#503](#approved-stone-wall-and-parchment-on-the-personal-deck-collection)
  the sheet also holds the empty collection and the no-match status.
- **Playgroup page (every tab), layout C (#534):** The top row places
  **Zurück zu Playgroups** on the left and **Spiel erfassen** on the right
  as one link with a small seal and adjacent caption. Center the full name
  below both actions in bold dark burgundy and let it wrap. Place a gold
  diamond, mirrored burgundy leaves and a tapered line on either side of
  the name, sharing its row. As space narrows, shorten the lines first,
  then shrink the leaves until only the diamonds remain. The four tabs
  below use two rows up to 360px and one row on wider screens. The sheet
  retains 12px vertical padding and stays in place on tab changes, without
  a reload state, height change or scroll reset. The owner-transfer banner,
  alerts and join notice stay below. Access failures keep their recovery sheet.
- **Section headings (#534):** Center the dark burgundy title, the fine ornament
  beneath it and any dark ink subtitle on the sheet. Apply this to Overview, Games, the Statistics
  landing and Members only. On Overview and the Statistics landing,
  place the single section action below the copy at full width on phones
  and center it underneath on tablets. From the medium breakpoint,
  align the action to the right while keeping the title centered. Keep both
  member seals side by side above the filters. Leave standalone feedback sheets undecorated.
- **Overview:** **Statistik im Fokus** heads the spotlight plate. **Letzte
  Spiele** shares a sheet with **Alle Spiele anzeigen** and the recent-games
  loading status. The retry for both reads sits below both sections.
- **Games:** **Spielehistorie** and its initial loading, empty or recovery
  content share a sheet. The Games panel's keyboard focus is visible inside
  this sheet. The saved-game card, when present, precedes it. Pagination status
  appears below the cards, and group recheck feedback uses its own sheet.
- **Statistics landing:** **Statistiken**, its subtitle and **Alle Statistiken
  anzeigen**.
- **Statistics chooser and reports:** The chooser's back link and title share
  a sheet. Each report's back link, title, subtitle, **Spielerzahl** filter and
  any chart explanation share a sheet. Since
  [#496](#approved-compact-statistics-report-rows) the phone sort controls head
  the report's bronze plate and appear with its result, after the feedback slot,
  so an error retry always precedes them in keyboard order. The desktop sort
  actions are on the bronze tables.
- **Members tab:** **Mitglieder**, **Spieler einladen**, **Schnellprofil
  erstellen** and the three filters. The member search keeps its sticky
  positioning on its own small sheet directly below; the pending
  owner-transfer box follows it. A single empty-state sheet groups the message
  and action for either an empty search or an empty quick-profile filter.
  **Playgroup verlassen** has a footer sheet when the viewer can leave.

Text and controls use `parchmentTheme` in dark ink; no hand-drawn ink frames,
except the playgroup tab indicator below, which the member filters share. The
back link uses the primary ink, because the accent color falls below 4.5:1 on
the sheet's yellowed top-left corner. Text fields on these sheets have a
secondary-ink outline. The stone-backed routes use their
own surfaces for every text, control, icon and focus indicator
([#453](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/453)).
See the [new sheets' contrast measurements](../design/453/wcag-aa.md).
Parchment on any other page element still needs its own PO decision.

#### Playgroup tab indicator

Scoped exception to "no hand-drawn ink frames", approved by the PO on
2026-12-10 in [issue #461](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/461)
for the four playgroup tabs (Overview, Games, Statistics, Members), and
extended in [issue #466](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/466)
to the three Members filters (**Alle**, **Nur registrierte Nutzer**, **Nur
Schnellprofile**). Both use the same indicator (`InkTabIndicator`):

- **Shadow:** a soft, edgeless ink halo around the selected tab's word, never
  beyond its own tab cell. It slides to a newly selected tab in the same time
  as the former MUI indicator (300ms).
- **Underline:** an original quill stroke (`frontend/src/features/groups/ink-underline.svg`,
  used as a mask in the parchment ink) under the word only: firm on the left,
  thinner and slightly frayed to the right, with a barely visible wave and no
  flourishes. After the shadow has arrived, it draws from left to right in
  400ms. On a page open it shows complete, without animation; a repeated
  selection of the active tab does not redraw it.
- **Label:** the selected label uses the primary ink (PO decision,
  2026-12-10). The accent color fell
  below 4.5:1 on the sheet's yellowed right edge
  ([measurement](../development/frontend-theme.md#parchment-surface)).
- **Motion and modes:** under reduced motion the shadow jumps and the underline
  appears complete. Under forced colors there is no shadow and the underline is
  a plain 2px `CanvasText` line. The decoration is `aria-hidden`; tab
  semantics and the separate focus outline are unchanged.

**Member filters:** the filters read as a row of labels on the parchment like
the tabs: no segment borders, no selected or hover fill and no ripple, with the
tabs' typography and ink colors. They stay an exclusive filter group (toggle
semantics, the group's own keyboard behavior, no routing); a repeated selection
of the active filter does not redraw. When **Nur registrierte Nutzer** or **Nur
Schnellprofile** wraps on a narrow screen, it breaks only before its last word,
so it takes at most two lines (both take two at 320px). The shadow covers all
its lines and, like
the underline under the last line (as wide as the widest line), stays inside
the filter's own cell on every side. A filter restored on returning from a member's decks
shows its indicator complete, without animation.

Other underlined or segmented controls keep their own styling; aligning them
needs a separate decision.

## Superseded: marble plaques in the game editor

The cream-marble plaques with gold veins, concave corners, a stepped double
frame, engraved serif labels and controls in dark wells were approved in
[#395](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/395).
They are replaced by the approved parchment sheets in #418 and are no longer
the game editor's production design.

`MarblePlaque`, `marblePlaqueSx`, their Storybook reference and their tests are
retained for comparison. They are not used by the production game editor.
Their palette and historical contrast results remain documented under
[Marble plaques](../development/frontend-theme.md#marble-plaques).
Re-adoption on a production surface requires a new PO decision.

## Approved: felt app header and navigation

The PO designed this element together with the agent (2026-12-03) and approved
it for the **app header and the main navigation on every page**: the bar with
the wordmark "MTG Commander Stats" and the account button, and the navigation
(bottom bar on phones, bar below the header on wider screens), implemented in
`AppShell` ([#406](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/406)).
The navigation was first excluded and added by the PO during review of #407.

- **Adopted:** evenly coloured **burgundy wool felt**: one cloth colour with a
  fine light and dark fibre grain and a slightly coarser matted grain, so the
  surface reads as fabric without visible colour patches. Drawn with CSS and
  SVG noise; no images.
- **Layout of the cloth:** on wider screens header and navigation read as one
  piece of felt, separated by a **narrow, muted woven gold band** (6px: fine
  threads, faint glitter, a sheen that comes and goes along its length, darker
  selvedges), with a soft shadow onto the page below the navigation. The band
  is decorative only. On phones the header casts a soft shadow downwards and
  the bottom navigation bar casts one upwards; each fades faintly towards its
  outer edge.
- **Embroidered wordmark:** the wordmark keeps its serif and is shown as cream
  satin-stitch embroidery: fine diagonal threads, bold, slightly raised by a
  shadow. Without `background-clip: text` it falls back to plain cream text;
  in forced-colours mode it uses the system text colour. Only the wordmark is
  embroidered; account button and navigation keep the system sans-serif.
  This is a scoped exception to the restrained serif wordmark; it does not
  change the sign-in page's wordmark.
- **Navigation on felt:** destinations use cream text and icons. The current
  page is pressed into the cloth (darker felt with a soft inner shadow) and
  underlined in gold; hovering lightens the cloth slightly. Focus keeps the
  global gold outline. This replaces the gold text on a raised dark surface
  for the current page.
- **Rejected during design:** crushed and smooth velvet (too much colour
  variation), a stitched running-stitch hem along the lower edge, twill and
  plain-weave textures.
- **Phones:** the navigation sits at the bottom, away from the header, so there
  is no gold band between them.
- **Unchanged:** menus, dialogs and all page content.
- **Not approved:** felt, fabric or embroidery on any other element or screen,
  including the sign-in page. Each needs its own PO decision.

Colors come from the `felt` palette entry described in the
[theme guidance](../development/frontend-theme.md#felt-app-header-and-navigation).

## Superseded: maple inlay text on the wood table

The maple inlay treatment from #409 is superseded in the game editor by the
PO's 2026-12-08 request to extend the existing parchment sheets to the remaining
text on the table. The playgroup header, player heading, participant count,
reorder hint and six-player limit hint now use flat parchment sheets with
system sans-serif and dark ink, matching Spieldatum and Spielausgang.

The PO then requested one continuous large parchment sheet for the playgroup
header, Spieldatum and Spielausgang. The player heading/hints retain a separate
sheet. The new-game header shows only the centered playgroup name, with the
back control on the left and matching space on the right so the name is centered
on the sheet. The “Playgroup –” prefix and visible “Spiel erfassen” title are
removed from view. The heading keeps the page purpose for assistive
technology through a visually hidden “Spiel erfassen:” prefix, so its accessible
name (and the page section's) is “Spiel erfassen: <group name>”. Before the
group has loaded, and when loading fails, the visible heading falls back to
“Spiel erfassen”. Edit mode uses the same header layout: “Spiel bearbeiten” is
centered between the back control and the matching empty track, with the
playgroup name centered below it on the same sheet. Back destinations, draft
protection and editor behavior are unchanged.
This approval is limited to the game editor.

## Approved: Mana liquid channels in the statistics reports

The PO approved the presentation of the Playground's "Die Farben des Manas"
([#138](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/138),
[#173](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/173))
for the **four statistics reports** (Spieler, Decks, Startplätze, Manafarben)
and their teasers,
implemented in [#411](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/411).

- **Adopted:** a recessed liquid fill channel replaces the plain win-rate bar,
  with three small rising bubbles inside the fill (report rows only); round
  seals beside each row;
  and the animated player-count change from the Playground.
- **Channel colour:** the Mana report uses the row's Mana colour; deck rows use
  one colour blended from the deck's colour identity (the union of its
  commanders' effective identities): the OKLab average of the Mana colours
  with its saturation kept at the colours' average, so mixes stay vivid (for
  example red/green orange, blue/red violet). Colourless decks use the
  colourless swatch; player and seat rows use one neutral brass liquid. Mana
  black uses a lighter violet stand-in, as its swatch equals the page. The PO
  rejected separate colour bands per identity colour after reviewing them.
- **Seals:** the colour letter (Mana), one small seal per identity colour
  (decks), the seat number (seats) and the initial of the display name
  (players). Seals and counters are decorative; names and exact values remain
  text. Since [#496](#approved-compact-statistics-report-rows) the player
  seals show the rank and the seat reports show no seals (the teasers keep
  theirs).
- **Motion:** only a change of the Spielerzahl filter animates: counters and
  fills interpolate from the values on screen with a cubic ease-out over
  605ms and rows move to their new rank; interim counters keep the endpoints'
  precision (58,33 % → 90 % counts in hundredths); an interrupted change continues the
  counter and the fill each from what is displayed. Only rows visible in the
  previous result animate from it; a row that enters fills from empty and
  shows its exact rate at once. There is no loading state between the two results:
  each report reads all six filters when it opens (the selected one first).
  Starting seats keep their fixed order; when another table size takes a
  section's place, its seats animate from the values shown there. Sorting reorders
  immediately and settles a running transition on the exact values. Initial
  loads and retries paint the final state. Reduced motion, hidden tabs and forced colours show
  the final state without bubbles.
- **Layout:** superseded for the reports by the
  [compact report rows](#approved-compact-statistics-report-rows) of #496; the
  teasers keep a full-width channel below name, counts and rate.
- **Teasers (added 2026-12-03):** the three statistics landing teasers and the
  "Statistik im Fokus" card in the playgroup overview use the same seals and
  channels, statically (they have no filter, so no motion and no bubbles).
- **Not approved here:** materials (walnut, parchment) on the statistics pages,
  the report chooser, and the Playground's serif typography for seals. Each
  needs its own PO decision. (The stone wall behind the statistics pages was
  approved separately, see below; it does not restyle the channels or cards.
  Since #446 the [bronze plates](#approved-bronze-plates-for-the-statistics-cards)
  give all statistics cards, including the reports, a bronze material; the
  channels keep their presentation and motion described here, as enamel in
  bronze grooves.)

Colors come from the `statistics` palette entry described in the
[theme guidance](../development/frontend-theme.md#mana-liquid-channels).

## Approved: bronze plates for the statistics cards

On 2026-12-09 the PO requested a matte bronze plate as the surface of the
statistics cards, with the statistics elements set into it, specified in
[#446](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/446). The
PO's photos of brushed and machined bronze, a patinated surface and a cast relief
plaque are mood references only; the material is drawn in code.

- **Scope:** the three teasers of the statistics landing, the "Statistik im
  Fokus" card on the playgroup overview and the three category cards of the
  report chooser (`BronzePlate` in `frontend/src/features/statistics/`), one
  plate per card. After reviewing the first implementation the PO extended the
  scope (same day) to the **four reports**. Since
  [#495](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/495)
  (PO decisions 2026-12-13/14, wireframe in [`docs/design/495/`](../design/495/))
  **each report is one plate**: the phone player and deck lists and the Mana
  colour list are one plate each, their entries separated by single engraved
  lines (while entries change places, each moving entry carries the bronze
  opaquely, so crossing entries never show their text over each other); the
  starting-seat report is one plate in which each table size is a section with
  an engraved heading, sections are separated by a deeper **double engraving**
  (vertical between the two side-by-side desktop columns, horizontal between
  stacked sections) and the seats stand side by side as upright channels
  ([#496](#approved-compact-statistics-report-rows)); each desktop player and
  deck table, including its sortable header row, sits on one plate; each
  report's loading skeleton and empty state is one plate. The teaser, spotlight
  and chooser cards keep one plate per card.
- **Material:** matte, finely brushed bronze with subtle cloudy patina, close to
  machined bronze; only a soft broad highlight and a matte horizontal sheen, no
  specular gloss and no animated light. The texture phase varies per card.
- **Plate:** a slightly raised rim (worn light upper left, shaded lower right)
  frames a shallow recessed field; slightly rounded corners and a short flat
  shadow onto the stone wall. No rivets, ornaments, emblems or figurative relief.
- **Engraved text:** all text in the system sans-serif in dark patina ink with a
  fine light lower edge; dividers and row separators are engraved lines. The
  overview's "Alle Spielerstatistiken ansehen" uses the same ink.
- **Inlays:** seals are round bronze settings holding their colour as enamel;
  channels are dark milled grooves holding the enamel fill. Mana colours, deck
  identity blends and the Mana-black stand-in keep their colours. Neutral seals
  (players, seats) are dark patina enamel with light ink; neutral fills are a
  patina-brown enamel, darker than the plate and lighter than the groove (a fill
  as dark as the seal would vanish in the groove); the PO saw this in the review
  screenshots without objection. Every fill, including its shaded lower part,
  stands off the groove at 3:1 or more. Teaser, spotlight and chooser channels stay
  static; report channels keep their bubbles and their animated fills, counters
  and row moves unchanged.
- **Interaction:** hover brightens the bronze of the hovered link or button with
  a matte sheen; press sinks the field with a deeper inner shadow; keyboard focus
  is a dark 3px outline inside the plate. Report plates are not links: only their
  buttons (sortable table headers, "Kennung anzeigen") react, in dark ink with a
  light sheen on hover and press. No ripple; no transition under reduced
  motion. Forced colours show `Canvas` with a `CanvasText` border.
- **Unchanged:** headings, back links, notes, the player-count filter and alerts
  outside the plates, the parchment heading sheets, the stone wall, all behavior,
  motion and wording. (The phone sort controls moved into the plate head with
  [#496](#approved-compact-statistics-report-rows).)
- **Not approved:** bronze on any other page or element (headings, report
  controls outside the plates, buttons, app shell, dialogs), raised cast lettering, figurative relief,
  ornaments, animated light or photo textures. Each needs its own PO decision.

Colors come from the `bronze` palette entry and the nested `bronzeTheme`
described in the [theme guidance](../development/frontend-theme.md#bronze-plates).

## Approved: compact statistics report rows

On 2026-12-14 the PO approved compact rows for the four statistics reports,
without losing information, specified in
[#496](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/496) and
the wireframes W2–W6 in [`docs/design/496/`](../design/496/). It builds on the
[one plate per report](#approved-bronze-plates-for-the-statistics-cards) of #495;
material, ink, inlays, colours and interaction of the plates are unchanged.

- **Counts:** shown as "wins/games" (for example "7/12"); assistive technology
  hears the full wording ("7 Siege aus 12 Spielen").
- **Players (phone):** two lines: rank seal, name and rate; then the channel
  with "wins/games" to its right. The seal shows the position in the displayed
  order (1…n) and follows every sort and filter change; the list position
  carries the rank for assistive technology.
- **Decks:** the [S Commander signet](#approved-commander-signet) replaces the
  #496 portrait tile on phones and desktop. On phones the first line shows
  the Commander title and rate, followed by the optional Companion line;
  then deck name · owner, the identity as small seals and "Archiviert" as a
  small engraved text mark instead of the outlined chip; finally the channel and
  "wins/games". Decks have no rank seal. Long titles and names wrap.
- **Mana colours:** the players' two-line row with the colour seal (no rank);
  the vertical rank motion is unchanged.
- **Starting seats:** within each table-size section the seats stand side by side
  as upright channels with "Platz n", rate and "wins/games" below; fill, bubbles
  and counters rise and fall with the same timing as before. A seat without
  observations shows a dashed, hatched empty channel and "–" (announced as
  "Keine Beobachtung"), distinct from the empty groove of a measured 0 %. Six
  seats fit at 320px: where the columns are too narrow, the seat texts shrink
  with the column width (13px at most). Desktop keeps the two section columns.
- **Sorting:** on phones a sort row heads the report plate: "Sortieren nach",
  a column picker and a direction button (its name states the current
  direction), at least 44px tall, with the plate buttons' bronze feedback;
  the separate parchment sheet is gone. All sort columns remain.
- **Desktop tables:** players: rank seal and name | "Siege / Spiele" | channel
  and rate on one line. Decks: "Deckname" (artwork, Commander title, deck name,
  identity seals, archived mark; sorts by deck name) | "Besitzer" | "Siege /
  Spiele" | channel and rate. The "Siege / Spiele" header holds two sort
  buttons; `aria-sort` and the active button's name ("…, absteigend sortiert")
  expose the active key and direction.
- **Loading:** the skeletons follow the compact shapes (seal or artwork rows,
  upright channels).
- **Unchanged:** data, filter, sort options and memory, the identity disclosure,
  motion, reduced motion, forced colours, loading/error/retry and empty texts,
  the landing teasers, "Statistik im Fokus" and the chooser.

Contrast of the new elements is recorded in the
[theme guidance](../development/frontend-theme.md#bronze-plates).

## Approved: game duration report

On 2026-12-23 the PO approved the look of the duration report from screenshots,
specified in [#582](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/582)
and its [wireframes](../design/582/README.md). It is one more
[bronze plate](#approved-bronze-plates-for-the-statistics-cards) with unchanged
material and ink, and without seals, channels or motion.

- **Main figure:** "Median" stands centred above its value, which is large
  (2rem) and bold. The explaining sentence follows centred in smaller text.
- **Further figures:** "Durchschnitt" and "Gemessen" are one line each, separated
  by engraved lines, with the label on the left and the bold value on the right.
- **Width:** the figures form a centred column of at most 480px, so labels and
  values stay close together on desktop.
- **Without a measurement:** a short heading and a sentence on the plate, aligned
  left, replace the figures.

This approves a centred main figure for this report only.

## Approved: stone wall backdrop on the playgroups and group pages

The PO approved the stone wall of the Lounge experiment
([#158](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/158))
as the page backdrop of these screens only (decisions of 2026-12-08),
implemented in [#421](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/421):
the **Playgroups list** and **every tab of a playgroup's page** (the
approval also covered the Dashboard, which
[#433](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/433)
removed): Overview, Games, Statistics with all its routes (landing, chooser and
the four reports) and Members. The PO first limited the wall to Overview and
Statistics and then extended it to Games and Members for now, during review of
the implementation; those two tabs may get other backdrops later.

- **Adopted:** the experiment's masonry (block sizes, split blocks, chipped
  contours, raised accents, joints and face shading) as the background behind
  the whole page below the app header and across the full window width; the
  content column stays centered. The stones keep their large scale on phones
  (drawn at least 760px wide, centred).
- **Scrolls with the page:** like the wood table, the wall moves with the
  content and covers any page height, including Safari's bar and overscroll
  areas, without a visible seam or end.
- **Even glaze:** one even darkening over the whole wall. The Lounge's scene
  gradient (darker left and top, fading to a floor colour) is **not** adopted.
  All text, controls, icons and focus indicators sit on their own surfaces
  ([#453](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/453)),
  so text contrast on the stone no longer constrains the wall or its firelight.
- **Firelight (#451, PO decisions of 2026-12-09 and 2026-12-10):** an
  off-screen fireplace lights the wall, as authentically as performance allows.
  Its flicker follows the PO's reference recordings: the room light varies
  strongly with irregular swells, flicker and short flares, and the stone edges
  flicker faster. The charm is the edge relief: fire-side (right and bottom) edges
  light up and the opposite side falls into shadow, clearly and strongly, out of
  step across the wall's width. The edges scroll with the wall. Two warm glows
  (lower right and bottom) stay fixed to the window, because the fire is in the
  room. They light the stone faces while the joints stay dark. There is no
  in-app toggle. Only the wall is lit: cards, parchment sheets, bronze plates,
  the tab bar and the app header receive no firelight. The fire flickers only on
  touch screens without a mouse, such as phones and tablets (PO decision of
  2026-12-10, mobile first). On devices with a mouse or trackpad, such as desktop
  computers, and under reduced motion the light rests at a steady fire, with the
  same edge relief and glows. In forced colours it is hidden.
- **Material, not illustration:** as with the wood, the PO treats the stone as
  a surface material; it is a deliberate exception to the redesign's exclusion
  of background illustrations, limited to these screens.
- **Unchanged:** app header and navigation, cards (parchment and dark),
  statistics channels and seals, alerts, dialogs, the tab bar and all
  behavior.
- **Not approved:** stone or firelight beyond these pages, the personal deck editor, the
  [personal deck collection](#approved-stone-wall-and-parchment-on-the-personal-deck-collection), the
  [member deck pages](#approved-stone-wall-and-parchment-on-member-deck-pages) and the
  [public pages](#approved-stone-parchment-and-wax-on-the-public-pages) and
  [game details](#approved-stone-wall-parchment-and-wax-on-game-details) (for example
  the game editor and the standalone quick-profile editor), firelight on cards or other surfaces, fireflies, the window or any other Lounge element. Each needs its
  own PO decision.

Colors come from the `stone` palette entry described in the
[theme guidance](../development/frontend-theme.md#stone-wall-backdrop).

## Approved: stone, parchment and wax in the personal deck editor

[#473](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/473)
applies to `/decks/new` and `/decks/:deckId/edit`.

- The shared stone wall covers the document through loading, recovery and editing.
  Its scrolling, Safari overscroll, firelight and accessibility settings match
  the playgroup wall.
- Parchment sheets hold the heading, form and recovery states. Selected
  Commanders and Companion use parchment cards. Fields and secondary actions
  use the parchment ink theme. The artwork preview keeps its reserved space,
  side-by-side pairing and smaller Companion.
- The submit and in-page cancel seals use save and cross reliefs. The
  second-Commander, Doctor's companion and Companion add seals use the plus
  relief. All carry captions. Submit and cancel scroll at the end of the form.
- [#485](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/485)
  extends the same form presentation to deck creation inside game recording and
  editing, for both the signed-in player and quick profiles. The game editor
  keeps its wood backdrop, playgroup heading and explanatory text. The form
  uses the owner-specific title and the existing save and cancel flow.
- The standalone quick-profile editor keeps its page design. The personal deck
  collection and member deck pages have their own approvals
  ([collection](#approved-stone-wall-and-parchment-on-the-personal-deck-collection),
  [member deck pages](#approved-stone-wall-and-parchment-on-member-deck-pages)). Existing dialog decisions apply separately.

## Approved: stone, parchment and wax on the public pages

[#490](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/490)
(PO decisions of 2026-12-13) applies to the signed-out sign-in and registration
entry (`AuthEntry`), the playgroup invitation page (`/invite/:code`) and the
quick-profile claim page (`/claim/:code`), in all their states. Behavior, copy,
flows and focus handling are unchanged.

- **Wall and firelight:** the shared `StoneBackdrop`, unchanged. Its scrolling,
  Safari overscroll, firelight and accessibility settings match the playgroup
  wall: the fire flickers only on touch screens without a mouse, rests at a
  steady fire on mouse/trackpad devices and under reduced motion, and is hidden
  in forced colours. Only the wall is lit. The wall leaves with these pages, so
  it never carries over into the signed-in app.
- **Surfaces:** nothing sits directly on the stone. A heading sheet carries the
  page heading: the serif wordmark "MTG Commander Stats" in dark ink with the
  intro sentence; the back control with "Playgroup-Einladung"; "Profilübernahme"
  with "Einladung zu einer Playgroup". One content sheet below holds the page
  content. On the sign-in page the session check progress, the session retry
  card and the form are separate content sheets. The invitation footer and the
  claim page's "Hinweis", "Anderes Konto verwenden" and "Öffentliche
  Einladungsansicht" close the content sheet. Inner notes and the invited-group
  card are parchment-ink boxes; alerts on the sign-in sheet are ink-framed and
  keep their per-kind icon, so error, success and information do not depend on
  colour alone. Development-only links sit on a small plain sheet below.
- **Seals:** only the one main action per view is a captioned prominent seal.

  | View | Action | Relief |
  | --- | --- | --- |
  | Sign-in form | Anmelden | key |
  | Registration form | Konto erstellen | person with "+" |
  | Invitation, signed in | Playgroup beitreten | person with "+" |
  | Claim, signed in | Profil übernehmen | check |

  The form seals submit their form and, while busy, show the pending wording
  ("Anmeldung läuft …", "Konto wird erstellt …") as caption and name and cannot
  be activated again. The join seal shows the busy arc while joining. The claim
  seal still only opens the unchanged confirmation dialog (#457).
- **Ink controls:** the invitation and claim pages' "Anmelden" / "Registrieren"
  pair, all retry actions, back and exit links, "Nicht übernehmen", "Anderes
  Konto verwenden", "Zurück zur Einladung", the sign-in/registration switch and
  the password visibility toggle stay parchment ink buttons or links.
- **Not approved:** felt, embroidery, wood, the window or other Lounge elements
  on these pages, entry or unroll animations for their sheets, and a global
  button theme.

## Approved: stone wall and parchment on the personal deck collection

[#503](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/503)
(PO decisions of 2026-12-14) applies to the personal deck collection
(`/decks`, **Meine Decks**) in all its states. Behavior, copy, search, the
archive and the collection memory are unchanged.

- **Wall and firelight:** the shared `StoneBackdrop`, unchanged, with the
  playgroup wall's scrolling, Safari overscroll, firelight and accessibility
  settings. Only the wall is lit.
- **Surfaces:** every text that sat directly on the page has a parchment
  surface; related messages are grouped:
  - the heading sheet (#437) also holds the loading announcement, the empty
    collection with its **Erstes Deck erstellen** seal and the no-match status
    below the search field;
  - the load error with **Erneut versuchen** is an ink-framed alert on its own
    sheet, as on the public pages;
  - loading placeholders and the **Archivierte Decks** toggle are parchment
    cards;
  - **Aktive Decks** and its inline status share one compact label sheet;
  - the artwork attribution sits on a small plain sheet below the list.
- **Not approved:** stone or firelight on the standalone quick-profile editor,
  firelight on surfaces, and any other Lounge element. Member deck pages have
  their [own approval](#approved-stone-wall-and-parchment-on-member-deck-pages).

## Approved: stone wall and parchment on member deck pages

[#505](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/505)
(PO decisions of 2026-12-14) applies to a member's read-only deck page
(`/playgroups/:groupId/members/:memberId/decks`) in all its states. Data
loading, access handling, search matching and the back navigation are
unchanged.

- **Wall and firelight:** the shared `StoneBackdrop`, unchanged, with the
  playgroup wall's scrolling, Safari overscroll, firelight and accessibility
  settings. Only the wall is lit.
- **Surfaces:** nothing sits directly on the stone; related elements are grouped:
  - one heading sheet holds **Zurück zu Mitglieder**, the possessive heading
    with its ID suffix, **Playgroup: …**, the search field when it is shown,
    the loading announcement, and the **Mitglied nicht mehr verfügbar**,
    **Keine verfügbaren Decks** and **Keine Decks gefunden** states;
  - the load error with **Erneut versuchen** is an ink-framed alert on its own
    sheet;
  - loading placeholders are parchment cards;
  - the artwork attribution sits on a small plain sheet below the list.
- **Simplified:** the search scrolls with the heading sheet instead of sticking
  to the top; the subtitle "Decks dieses Playgroup-Mitglieds" and the divider
  are gone; the empty and unavailable states no longer repeat the back action.
- **Not approved:** a shared playgroup header or tab bar on this page, wax
  seals, firelight on surfaces, and any other Lounge element.

## Approved: stone wall, parchment and wax on game details

[#522](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/522)
(PO decisions of 2026-12-15) applies to the game details page
(`/playgroups/:groupId/games/:gameId`) in all its states. Data loading, access
handling, deletion, editing, copy and navigation are unchanged.

- **Wall and firelight:** the shared `StoneBackdrop`, unchanged, with the
  playgroup wall's scrolling, Safari overscroll, firelight and accessibility
  settings. Only the wall is lit.
- **Surfaces:** nothing sits directly on the stone:
  - one heading sheet holds **Zur Spielehistorie**, **Spieldetails**, the
    playgroup name, the play date, **Unentschieden** and the checking and
    **Spiel nicht mehr verfügbar** states;
  - the load error with **Spieldetails erneut prüfen** and the uncertain-deletion
    warning are ink-framed alerts on their own sheets;
  - every participant is a compact `ParchmentCard` without rolled edge;
  - **Erfasst am**, **Ersteller**, **Spielkennung** and the management seals
    share one sheet below the list.
- **Winner:** a 2px ink frame inside the winner's sheet (the paper covers the
  card's own border), brown (`secondary`) for a normal win and burgundy
  (`primary`) for an alternate win condition, beside the existing trophy or ✦
  icon. A draw highlights no card.
- **Seals:** **Spiel bearbeiten** (pencil relief) and **Spiel löschen** (trash
  relief) are prominent (80px) captioned `WaxSealButton`s side by side in one
  centered row, shown only when permitted and disabled while busy. The delete
  seal only opens the existing confirmation and receives the focus back when
  it is cancelled.
- **Unchanged:** the winner-kind information popover keeps the dark style;
  only its icon is drawn in ink. The delete confirmation (#462), the full card
  view (#501) and the ManaBox link. The Companion popover and the artwork
  triggers were later replaced by the
  [#525 signet](#deck-cards-and-game-details-525).
- **Not approved:** stone or firelight on the game editor, firelight on
  surfaces, parchment popovers, and any other Lounge element.

## Approved: parchment app notice

On 2026-12-09 the PO requested that the signed-in app's central notice (for
example "<Deck> wurde archiviert.") appears on a small parchment sheet and that
success notices leave on their own, specified in
[#441](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/441).
During review the PO extended the sheet and the uniform 5-second lifetime to
the page-level snackbars: the playgroup page's action feedback and ownership
notices, and the deck editor's locked-field hint.

- **Material:** a compact sheet from the shared `ParchmentCard` (grain, torn
  edge, shallow shadow) **without** a rolled edge, with dark ink text in system
  sans-serif. No wax seal or other material.
- **Placement:** centered at the top of the content area, directly below the felt
  header and navigation, at most 480px wide. It overlays the page instead of
  pushing it down and stays at the top of the viewport while the page scrolls.
- **Shared sheet and place:** `ParchmentNotice` (`frontend/src/shared/ui/`)
  renders every notice. Page notices (`PageNotice`) appear in the same notice
  area below the header as the app notice, below it when both are shown.
- **Kinds:** a check icon marks success, an "i" icon marks information (ownership
  notices, locked fields), an exclamation icon and the parchment error color mark
  errors, so the kind does not depend on color alone. Success and information
  are announced politely (`status`), errors as `alert`.
- **Lifetime:** success and information notices disappear after **5 seconds**
  (snackbars pause while hovered or focused). An app error notice stays until it
  is closed or the route changes again after the navigation that raised it. A
  newer notice replaces the current one and gets its own time. The close button
  (×, "Meldung schließen", 48px) dismisses either kind at once.
- **Motion:** a short fade in and out; immediate under reduced motion. Forced
  colors replace the paper with a system border.
- **Scope:** the notice of the signed-in app shell and the snackbars above. The
  sign-in, invitation and claim pages and inline form/editor status texts are
  unchanged. No other surface gains parchment through this approval.

## Approved: parchment saved-game confirmation

The confirmation after a successful save on the playgroup's Games tab uses the
shared `ParchmentCard` with its grain, torn edge and shallow shadow (#479).
The heading and explanatory text use the system sans-serif and dark ink from
`parchmentTheme`, and the check icon uses its success ink.

The confirmation stays above the game history until dismissed or left through
navigation. Closing clears the confirmation and its history state and returns
focus to the playgroup heading. The repeat-game wax seal from #471 lets players
start another game with the same members. The regular Overview tab provides
access to the playgroup overview.

## Approved: parchment dialog with unroll animation (pilot)

On 2026-12-10 the PO decided that pop-up dialogs adopt the parchment sheet with
the rolled edge and a new opening animation, piloted on **"Spieler einladen"**
only, specified in
[#456](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/456).
On 2026-12-11 the PO chose a vertical roll for **every** parchment dialog
([#480](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/480)).
This supersedes the pilot's right-to-left motion.

- **Material:** the shared parchment paint of `ParchmentCard` (grain, torn edge,
  rim, shadow) with a horizontal barrel overhanging the top edge. Keep the roll
  and shadow in view even on narrow and landscape phones. Content uses `parchmentTheme`: dark ink in
  system sans-serif and the existing parchment ink controls. No other
  materials besides the wax seals below. The dark backdrop behind the dialog stays.
- **Shared motion (#507):** the members menu and the initial player cards
  start gently, gather speed, then slow to a single 2 px overshoot at 360 ms
  and settle by 450 ms, revealing their content behind the roll. The roll
  stays attached to the reveal edge. Keep text and artwork stationary.
  Preserve the menu fade, entry-only player cards and immediate
  reduced-motion behavior. Dialogs no longer reveal content behind the roll;
  they follow their own sequence below (#509).
- **Roll and reveal edge as one unit (#543):** in every unroll and roll-up the
  roll and the edge up to which the sheet is visible move as one unit, driven
  by transforms only: the sheet carries the roll and a fixed visible window,
  while its paper and visible content move against it and so stay where they
  rest. No clip-path, background, layout or custom-property animation drives
  the travel. Only the part of the sheet beneath the roll is visible, and the
  two cannot separate, also while the page is busy. The look at rest, timings,
  easing, overshoot and directions are unchanged.
- **Opening sequence (#509, approved option B):** every opening of a
  parchment dialog, including repeated openings and cached content, runs
  through four phases:
  1. **Closed roll (~100 ms):** the backdrop dims and a closed roll waits at
     the bottom of the sheet's final position. Travel starts only after the
     browser has displayed this state.
  2. **Blank travel and settling (550 ms + 100 ms):** the blank sheet unrolls
     upwards with gentle acceleration and weight, passes its resting edge by
     2 px once and settles. The roll and the paper edge move as one unit
     (#543). No
     text, artwork, controls, loading indicators or seals show through.
  3. **Content (120 ms):** once the sheet has settled, its content softly
     fades in.
  4. **Seals:** wax seals are stamped after the content has appeared, once per
     opening.
  A dialog whose content is still being prepared (the deck picker while a
  newly chosen member's decks load) first waits invisibly behind the dimming
  backdrop for at most **500 ms**, so its closed roll appears with the bounds
  of the prepared content and the sheet unrolls straight to its final size
  instead of changing size once settled. Content that is ready earlier ends the
  wait at once; cached content does not wait.
  The phases follow the sheet's actual animation, so a slow first frame cannot
  consume the opening. The sheet keeps the bounds it had when its closed roll
  appeared until it has settled: content that arrives meanwhile (a response, search field,
  image or list) is laid out inside them and cannot resize, restart, skip or
  interrupt the unroll. A slow request does not hold a blank sheet: once
  settled, the sheet shows its current loading, ready, empty or error state and
  takes its content's size; later changes update the content without replaying
  the opening. The dialog is focused and named from the start, but nothing in
  it can be activated before it is visible: not during the opening or the
  content fade, and a seal not before its stamp has brought it onto the paper.
  This holds for pointer input, Enter and Space and for clicks that bypass hit
  testing (for example from assistive technology). Escape and the backdrop
  still close it.
- **Closing:** the seals lift off and the content fades out (120 ms), then the
  blank sheet rolls back down in **450 ms**
  ([#548](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/548)),
  its edge hidden by the roll as one unit with it (#543), then the dialog
  disappears while the backdrop fades out alongside. The roll-up starts
  briskly, keeps its pace for about two thirds of the way and decelerates over
  roughly its last third until the roll reaches the bottom edge; it never ends
  at full speed, so its last frames move only a few pixels. A sheet still blank
  rolls down at once (450 ms in total). Every close path (×, "Schließen",
  Escape, backdrop) does this; the owner keeps the dialog mounted until it has
  left and the focus returns at once. Closing during the content fade or the
  seal stamp fades content and seals out from their current opacity; a seal
  that was not yet stamped never appears. Closing during the opening rolls the
  blank sheet down from its visible position at once, without showing its
  content; reopening a sheet that is still rolling down reverses it from its
  visible position (#507).
- **Quiet page while a sheet rolls up (#548):** while a parchment sheet rolls
  up, nothing the close triggers moves or re-lays out the page beneath it: no
  main-thread-driven animation or transition (such as a collapsing card or a
  button's colour change) and no layout-changing update. Such updates wait
  until the sheet has left. The close itself does only what starting the
  roll-up needs.
- **Wax seals:** "Link kopieren" and, where the browser offers native sharing,
  "Link teilen" are 72px `WaxSealButton`s side by side with a copy / share relief
  symbol and a short visible caption below ("Link kopieren", "Link teilen").
  Once the content has appeared on the settled sheet (#509), each seal is
  **stamped** on: it comes down larger
  with a raised shadow, squashes briefly and rests flat (260 ms; the copy seal
  follows the share seal by half of that). This happens once per opening, not
  when the QR code is toggled; seals that appear after the content are stamped
  at once.
- **Reduced motion:** the dialog appears at rest with its content, skipping
  every delay; the seals are not stamped and the dialog leaves at once. Forced
  colours replace the paper and roll with a system border.
- **Shared component:** `ParchmentDialog` (`frontend/src/shared/ui/`) wraps the
  MUI dialog; the global dialog theme is unchanged.
- **Scope:** the "Spieler einladen" dialog only. All other dialogs, menus,
  popovers and the artwork gallery keep their current style until their own PO
  decision. The [playgroup and profile-claim dialogs](#approved-parchment-dialogs-in-the-playgroup-and-profile-claim-areas)
  followed in #457 and the [game, deck and editor-leave dialogs](#approved-parchment-dialogs-with-wax-seal-main-actions-in-the-game-deck-and-editor-leave-areas)
  in #462; the member actions menu has since received its
  [own approval](#approved-parchment-scroll-for-the-member-actions-menu) (#468).

## Approved: parchment dialogs in the playgroup and profile-claim areas

On 2026-12-10 the PO extended the [pilot](#approved-parchment-dialog-with-unroll-animation-pilot)
to the dialogs of the playgroup and profile-claim areas, specified in
[#457](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/457).
Every rule of the pilot (material, the [opening sequence and closing](#approved-parchment-dialog-with-unroll-animation-pilot)
of #509 through every close path, reduced motion, forced colours,
`ParchmentDialog`) applies.

- **Dialogs and seals** (caption = accessible name, symbol):
  "Playgroup erstellen" (Erstellen, plus); "Was bedeutet das?" (Verstanden,
  check); "Playgroup verlassen?" (Gruppe verlassen, door with arrow);
  "Eigentümerschaft übernehmen?" (Übernahme bestätigen, check);
  "Zum Admin ernennen?" / "Zum Mitglied zurückstufen?" (Ernennung bestätigen /
  Zurückstufung bestätigen, check); "Mitglied entfernen?" / "Schnellprofil
  löschen?" (Mitglied entfernen / Schnellprofil löschen, trash can);
  "Eigentümerschaft anbieten?" (Angebot senden, check); "Schnellprofil
  erstellt" (Übernehmen, check); "Schnellprofil umbenennen" (Speichern, save;
  "Stand erneut prüfen", circular arrow, in the unverified state);
  "Einladung ersetzen?" / "Einladung widerrufen?" (Neuen Link erstellen, plus /
  Einladung widerrufen, trash can); "Schnellprofil übernehmen?" (Jetzt
  übernehmen, check).
- **Profilübernahme einladen:** only "Teilen" and "Link kopieren" in the
  active-invitation state are seals, with the share and copy symbols, as in the
  pilot. Every other control in every state keeps its form on parchment.
- **Stamp:** each seal is stamped on once per opening after the content has
  appeared on the settled sheet (#509); a seal that appears later is stamped
  at once.
- **Layout:** the seal is centred; secondary actions follow below it as ink
  buttons, so the seal now precedes them in the focus order.
- **Destructive dialogs:** the seal is the action the dialog is about. The
  initial focus stays where it was (the dialog itself), never on the seal, so
  Enter cannot confirm by accident.
- **One wax colour:** every seal uses the burgundy wax; a destructive action is
  recognizable by its symbol and caption only.
- **Busy:** a running seal shows the rotating arc (a dotted ring under reduced
  motion) and cannot be activated; where the action had busy wording (for
  example "Übernahme läuft…"), caption and accessible name show it.
- **Unchanged:** wording, behaviour, focus handling, validation and error
  handling of every dialog.
- **Not approved:** game, deck and editor dialogs (a separate issue), the
  artwork gallery, the full card view (later approved by
  [#501](#approved-parchment-full-card-view)), menus, popovers and notices; seals for
  any other action and other wax colours.

## Approved: parchment scroll for the member actions menu

On 2026-12-10 the PO decided that the three-dot actions menu of the member
cards on a playgroup's members page opens as a parchment scroll, specified in
[#468](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/468). This
supersedes the #429 rule that kept this menu dark.

- **Material:** the shared parchment paint of the dialog pilot (grain, torn
  edge, rim, shadow) with the same rolled-paper barrel, laid **horizontally**
  along the top edge and overhanging it as in the dialogs (#480).
  Content uses `parchmentTheme`: the existing heading (name · role) and
  options in dark ink and system sans-serif. Options use the parchment ink
  control tones (hover wash, darker pressed wash) and the dark ink focus
  outline inside the sheet. No other material or typography.
- **Opening:** the roll starts at the bottom edge and travels to its resting
  place along the top in **450 ms** with the shared motion of #507; the sheet
  and options become visible behind it, the roll and reveal edge moving as one
  unit (#543). The dialogs' blank-sheet sequence of
  #509 does not apply to the menu. Nothing scales or stretches, and the
  menu is focused, named and operable from the start. Every opening unrolls
  afresh, also when reopened quickly on another member.
- **Closing:** unchanged quiet exit, a short fade (150 ms) without a roll-up.
- **Placement:** the menu stays anchored to its button with the existing
  viewport collision handling. The sheet does not scroll; when the space is
  short only its options scroll, so the roll and edge stay in place.
- **Reduced motion:** the menu appears at rest and leaves at once. Forced
  colours replace the paper and roll with a system border.
- **Shared component:** `ParchmentMenu` (`frontend/src/shared/ui/`) wraps the
  MUI menu; the global menu theme is unchanged.
- **Scope:** the member actions menu only. Other menus and popovers keep their
  current style until their own PO decision.

## Approved: parchment dialogs with wax-seal main actions in the game, deck and editor-leave areas

On 2026-12-10 the PO decided to roll the
[parchment dialog pilot](#approved-parchment-dialog-with-unroll-animation-pilot)
out to the dialogs of the game and deck areas and the editor-leave guard,
specified in
[#462](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/462).
The pilot's material, opening sequence and closing (#509), stamp,
reduced-motion and forced-colours rules apply unchanged.

- **Dialogs and seals:** each main action is a 72px `WaxSealButton` with a
  relief symbol and a short visible caption that equals its accessible name:
  | Dialog | Seal | Symbol |
  | --- | --- | --- |
  | "Änderungen verwerfen?" when leaving an editor | the discard action with its current label ("Verwerfen und verlassen", "Änderungen verwerfen" in the deck editor) | trash can |
  | "Änderungen verwerfen?" of the nested deck creation | "Verwerfen und zurück" | trash can |
  | "Fehlende Platzierungen" | "Anpassen" | pencil |
  | "Spiel endgültig löschen?" | "Endgültig löschen" | trash can |
  | "Deck löschen?" / "Deck archivieren?" | "Deck löschen" / "Deck archivieren" | trash can / archive box |
- **Pickers without a seal:** "Gruppenmitglied auswählen" and "Deck
  auswählen" use the parchment dialog without any seal; choosing a list entry
  stays their main action and their other actions stay ink buttons.
- **Layout:** the seal is centred; secondary actions follow below it as
  full-width ink buttons (outlined, parchment ink).
- **Destructive dialogs:** the seal is the action the dialog is about; the safe
  action ("Abbrechen", "Im Editor bleiben", "Weiter bearbeiten") keeps the
  initial focus, so Enter never confirms by accident.
- **One wax colour:** every seal uses the burgundy wax; a destructive action is
  recognisable by its symbol and caption only.
- **Busy state:** a running seal shows the rotating arc (dotted ring under
  reduced motion), cannot be activated and shows the busy wording as its
  caption and accessible name ("Bitte warten…" in the deck dialog). Its caption
  stays fully legible.
- **Closing:** every close path rolls the sheet up. While it rolls up the sheet
  is no longer modal: the page is exposed to assistive technology again and the
  focus returns at once, while the closing sheet is hidden and inert, so a stale
  or repeated activation can never repeat its action. The non-modal roll-up is
  part of the shared parchment dialog, so it also applies to the invitation
  dialog (#456) and the playgroup and profile-claim dialogs (#457).
- **Consecutive pickers ([#550](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/550),
  superseding the switch in #548, [motion study](../design/550/)):** in both game editors, keep the same open
  parchment, roll and dimmed backdrop while choosing a member and their deck.
  Start loading decks on selection. Let the other ink soften and soak away
  unevenly over 145 ms. The chosen medallion and name glide from the actual
  row to the centred burgundy heading in 310 ms, trailing fine gold flecks.
  From about 95 ms draw the divider outwards with a glint and reveal “Deck
  auswählen” and the deck rows like spreading ink. Stagger rows by about
  12 ms with a cap so ready decks are usable within about 350 ms.
  Keep scrolling inside the sheet. The sheet keeps one size through both steps
  and is at least 440px high where the viewport allows it, so that two full
  deck rows and the return action are visible even when only one member is
  left (#554). Show loading, retry and empty states below the name. Always
  offer “Anderes Mitglied auswählen” on this step. Reverse the transition to
  the filtered member list at the same scroll position and focus the selected
  row. Under reduced motion switch immediately.
  Dismissal and final selection use the shared roll-up. Creating a quick
  profile or choosing a former member with a recorded deck still closes the
  member sheet directly. Direct deck changes and returns from cancelled deck
  creation still open a standalone deck picker. Its return action rolls up
  before opening a fresh member list with continuous dimming.
- **Seat update after choosing a deck (#548):** choosing a deck in either
  flow changes only the dialog at first. While
  the deck sheet rolls up, the seat card and the rest of the editor stay as
  they were. Once the sheet has left, the seat shows the chosen deck and
  collapses as before, starting in the frame after the sheet's last frame so
  that this update cannot hold up the end of the roll-up. The focus still returns at once: to the seat's toggle,
  or, when a member was chosen just now and the seat has no toggle yet, to the
  seat's unchanged "Deck auswählen" button without scrolling the page, and on
  to the toggle once the seat shows the deck (PO decision, 2026-12-17). A save,
  validation or any other change to the seats while the sheet rolls up uses
  the chosen deck, which is applied exactly once and to its own seat; leaving
  the editor discards it with the rest of the draft. Under reduced motion the
  pickers leave and the seat updates at once.
- **Scope:** the dialogs listed above; the playgroup and profile-claim dialogs
  follow [their own rules](#approved-parchment-dialogs-in-the-playgroup-and-profile-claim-areas)
  (#457). The full card view follows [its own rules](#approved-parchment-full-card-view)
  (#501). The artwork gallery, menus, popovers and notices keep their current
  style until their own PO decision.

## Approved: parchment full card view

On 2026-12-14 the PO decided that the full card view (the dialog showing a
saved Commander or Companion with image, name, type line, rules text and
related tokens, opened from deck cards and the game details page) becomes a
parchment dialog, specified in
[#501](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/501).
This replaces the #415 rule that the card dialog stays dark.

- **Material and motion:** the shared parchment dialog: paper, dark ink, the
  roll resting on the top edge; the blank sheet unrolls from bottom to top and
  the card appears once it has settled, and every close path (X, Escape,
  backdrop) fades the content and rolls the sheet down before it leaves, with
  the [dialog sequence](#approved-parchment-dialog-with-unroll-animation-pilot)
  of #509 and the non-modal, inert roll-up of #462.
- **Content:** title, divider, face name, type line, rules text, the
  "Vorderseite/Rückseite" flip control, face selection and the token
  accordion use the parchment ink controls. Notices for a missing or failed
  card or token image are written in ink with an `interaction.border` frame
  instead of MUI's light-blue info tint.
- **No seal:** the dialog has no main action; the top-right X stays.
- **Unchanged:** the #239 layout and image sizing, the ~350 ms card turn,
  face selection, the #235 token accordion (collapsed, lazy images),
  preloading, the live region and the trigger styles. Each opening starts
  afresh at the preferred face with collapsed tokens. Unfinished token
  downloads are released once the sheet has rolled up and left.
- **Reduced motion and forced colours:** as for every parchment dialog; the
  card turn also stays instant under reduced motion.
- **Not approved:** parchment or seals for the artwork gallery, the deck and
  game cards that open the view, or other dialogs.

### Card switcher (#525)

When the view is opened from a deck with more than one card (the
[#525 signet](#deck-cards-and-game-details-525)), it switches between them.

- **Order:** Commander 1 → Commander 2 → Companion; every opening starts at the
  first card.
- **Tabs:** a row of equal-width tabs below the title, spanning both columns on
  wide screens; the #239 layout is otherwise unchanged. Each tab shows the
  mini artwork and the name in at most two lines, ellipsised; the Companion tab
  carries the C ring. The active tab has a 2px ink frame, a tinted ground, bold
  text and an underline, never colour alone (system colours in forced colours).
- **Selected card:** title, card image, type line, rules text, face turn or
  selection and the token accordion belong to the selected card. A switch
  resets face and tokens as a fresh opening does and switches them at once,
  without replaying the unroll.
- **Slide (#533, PO decision of 2026-12-16):** only the card image moves, as a
  carousel clipped to its column. Every switch (swipe, tab, key) slides the new
  image in from the side of the card order (from the right towards later
  cards) in about 250 ms ease-out, while title, tabs and text have already
  switched; a jump across a card slides directly, without the card in between.
- **Phone:** once a touch gesture on the card image is clearly horizontal, the
  image follows the finger with the neighbouring card attached. Released past
  the threshold (at least 48px, at least twice as horizontal as vertical), it
  slides on to the previous or next card; otherwise, or when the browser takes
  the gesture, it springs back. There is no wrapping: towards a missing card it
  only gives way damped. Vertical scrolling is untouched. The tabs stay the
  primary way.
- **Reduced motion:** no tracking and no slide; every switch is instant.
- **Accessibility:** ARIA tabs (tablist “Karten des Decks”, arrow keys,
  Home/End, automatic activation) with names such as “Tymna the Weaver,
  Commander 1 von 2” and “Lurrus of the Dream-Den, Companion”; the face text
  live region announces the new card.
- **One card:** no tabs; the view is unchanged.

## Approved: player cards unroll on entry to the new-game editor

On 2026-12-10 the PO approved, in
[#469](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/469),
that "Spiel erfassen" opens the new-game editor at the player section and that
the initial [parchment player cards](#approved-parchment-player-cards-in-the-game-editor)
keep the original horizontal motion of the
[dialog pilot](#approved-parchment-dialog-with-unroll-animation-pilot). No new layout or material.

- **Entry position:** once the editor and its initial cards are rendered, the
  page jumps (no long smooth scroll) so the "Spieler" sheet and **all initial
  cards** (the four default seats; PO review decision on
  [#476](https://github.com/GandalfTheJunior/mtg-commander-stats/pull/476)) are
  in the usable viewport; nothing moves when they are already visible. When
  they do not all fit, the cards take priority over the sheet's heading, and
  the first card stays in view.
  The "Spieler" heading receives focus without opening a picker. Positioning
  happens once per entry; loading and error screens are not positioned, and
  the ready editor after a successful retry is positioned once. Editing an
  existing game keeps its current entry and heading focus.
- **Opening motion:** each initial card's roll starts at the right edge and
  travels to its resting place on the left in **450 ms** with the shared
  weighted motion (#507), revealing the sheet behind it; the roll and reveal
  edge move as one unit (#543). The dialogs'
  blank-sheet sequence of #509 does not apply to the cards. Only the
  visible area is clipped: nothing scales or stretches and the cards keep
  their final layout space. It plays once per entry; selections, expanding
  details, reordering, picker return and added cards do not replay it.
- **Reduced motion and forced colours:** the cards appear fully opened at
  once and the page jumps without animation.
- **Shared code:** `frontend/src/shared/ui/parchmentUnroll.ts` defines separate
  horizontal and vertical keyframes, all of them transforms (#543). `ParchmentCard` plays the horizontal ones
  only when asked (`unroll`). Other parchment cards and sheets are unchanged.
- **Scope:** the initial player cards of the new-game editor only. No closing
  or removal choreography and no rollout to other cards or screens.

## Exploration: not yet binding

The playground can compare styles, materials, frames, motion, lighting and
other ideas without changing the approved product direction. Neither merging
an experiment nor passing its automated tests constitutes visual approval.
Only explicit PO decisions promote a particular result into a production
design rule. Do not import playground modules into production merely because
they offer a working prototype.

The same applies to the [Storybook component workshop](../development/storybook.md):
an `Experiments` story, or any story showing a candidate design, has the same
non-binding status as a playground experiment.

A separate [long-term idea](frontend-redesign.md#future-exploration-playgroup-identity-and-personalization)
is to let each playgroup develop its own identity by customizing its playgroup
area. **This is not approved for implementation.** The type and extent of
customization and all product, security and persistence decisions are open.
It must not be treated as an exception to the current redesign scope.

## Promoting an experiment to an approved rule

1. **Experiment:** Iterate in the playground; record references and observable
   behavior in its own development documentation.
2. **PO decision:** Capture exactly what the PO accepts, and **where** it
   applies (global principle, specific screen, or individual component).
   Distinguish approved details from ideas still being tested.
3. **Document:** Update this guide via a reviewable documentation change with
   its status, rationale, scope and links to the accepted example. If an
   existing product rule conflicts, surface the conflict for an explicit PO
   decision rather than silently replacing it.
4. **Adopt:** Implement the accepted behavior in the owning production feature
   through a separate authorized issue/PR. Update the theme only if a genuinely
   shared token or pattern is approved; test accessibility, motion and relevant
   viewports. Do not move demo data or one-off CSS into shared production code.
5. **Maintain:** Review future UI PRs against approved rules and update the
   authoritative guideline when the PO changes a design decision.

**Agent rule:** For production UI work, read this guide and the relevant
product and technical docs before proposing or implementing visuals. Respect
only explicitly approved decisions as constraints; identify unapproved
playground ideas, conflicting specifications and material design exceptions
for the PO. Documentation does not grant permission to implement deferred
features.
