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
semantically distinguishable states. (Scoped exceptions: engraved serif headings
on the game editor's marble plaques and the embroidered wordmark on the felt app
header, see below.) Use semantic tokens from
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
buttons, the wood backdrop and the marble plaques, each for the game editor only,
parchment playgroup, game and deck list cards, the felt app header and
navigation on every page, and the Mana liquid channels of the statistics
reports, which adopt presentation only and no material.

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
- **Artwork tile (PO decision during #382):** commander artwork sits in one
  fixed 52×64px portrait tile; partners share it in two vertical halves,
  separated by a thin line in the surface colour, each showing the middle of
  its art. A Companion appears as a small round badge on the lower-right corner
  and as an italic name line. The card text shows player and commanders only,
  not the deck name. The deck picker uses the same tile. (A diagonal split was
  tried and rejected.) The tile is the shared `DeckArtwork` component
  (`frontend/src/shared/ui/DeckArtwork.tsx`) so other views can reuse it;
  adopting it in a further view is decided per view.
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
  parchment on any other surface or screen. Each needs its own PO decision.
  (The wood backdrop behind this page and parchment on the list cards were
  approved later, see below.)

Colors come from the `parchment` palette entry and the nested `parchmentTheme`
described in the [theme guidance](../development/frontend-theme.md#parchment-surface).

## Approved: parchment playgroup, game and deck cards

The PO extended the parchment sheet of the player cards to the main list cards
in [issue #415](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/415).
All of them use the shared `ParchmentCard` (`frontend/src/shared/ui/`), which
`PlayerSeatCard` uses as well.

- **Cards:** the playgroup cards on the dashboard and the "Playgroups" page,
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
  alerts and every other card. A card's dialog, such as the full card view
  opened from a deck card, stays dark.
- **Not approved:** drag and drop for these cards, the wood backdrop, wax
  seals, marble or other materials on these pages, and parchment on any other
  surface. Each needs its own PO decision.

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
- **Not approved:** wax seals on any other action, dialog or screen, the
  visible-label variant of the prototype, the mini wax-seal toggle on player
  cards and any other Lounge material. Each needs its own PO decision.

Colors come from the `wax` palette entry described in the
[theme guidance](../development/frontend-theme.md#wax-seal).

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
- **Unchanged:** app header, parchment cards, wax seals, the dark date/outcome
  cards, alerts, pickers and drag and drop. Adapting the form cards to the wood
  is a separate, not yet specified redesign.
- **Material, not illustration:** the PO treats the texture as a surface
  material; it is a deliberate exception to the redesign's exclusion of
  background illustrations, limited to this page.
- **Not approved:** wood on any other page, a wood "table top" panel,
  wood-specific drag shadows, stone, firelight, the window or any other Lounge
  material. Each needs its own PO decision.

Colors come from the `wood` palette entry described in the
[theme guidance](../development/frontend-theme.md#wood-backdrop).

## Approved: marble plaques in the game editor

The PO designed this element from scratch together with the agent and approved
it for **two sections only**: "Spieldatum" and "Spielausgang" in the game editor
("Spiel erfassen" / "Spiel bearbeiten"), implemented in
[#395](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/395).
They replace the dark form cards and lie on the wood table.

- **Adopted:** two separate plaques of polished **cream marble with gold veins**
  (finer taupe veins, soft clouding, sheen from the upper left), with concave
  corners and a stepped double frame cut into the stone, casting a shadow on
  the table. Drawn with CSS and SVG noise; no images.
- **Engraving:** the headings "Spieldatum" and "Spielausgang" and the label
  "Alternative Siegbedingung" are engraved in a serif (Georgia stack): a dark
  recess with a lit lower edge. This is a scoped exception to the system
  sans-serif rule; all controls keep the system sans-serif.
- **Controls:** date field, outcome toggle and switch sit in dark recessed
  wells with cream text. The selected outcome is a raised, polished stone key
  with engraved, underlined text. Focus uses a dark outline on the stone;
  "Spieldatum unbekannt" uses the engraving colour and date errors dark red.
- **Rejected during design:** a riveted straight plate, and gold, brass,
  yellow-gold and bronze (too close to the parchment cards); white and greige
  marble were not chosen.
- **Not approved:** marble, plaques or engraved serif text on any other
  element or screen. Each needs its own PO decision.

Colors come from the `marble` palette entry described in the
[theme guidance](../development/frontend-theme.md#marble-plaques).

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

## Approved: maple inlay text on the wood table

The PO designed this element together with the agent (2026-12-03) and approved
it for the **text lying directly on the game editor's wood table** ("Spiel
erfassen" / "Spiel bearbeiten"), implemented in
[#409](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/409).

- **Adopted:** pale **maple** letters inlaid flush into the walnut
  (marquetry): a fine lengthwise grain, a faint varnish sheen from the upper
  left and a thin dark joint around each letter, without a shadow. Drawn with
  CSS and SVG noise clipped to the letters; no images.
- **Texts:** the title, the playgroup overline and group name, the "Spieler"
  heading with its participant count, the reorder hint and the player-limit
  hint. Headings and the group name are bold; the small texts use the regular
  weight.
- **Serif:** the inlay uses the serif (Georgia stack), a scoped exception to
  the system sans-serif rule. Controls, cards, plaques, alerts and status
  messages keep their own styles.
- **No dividers:** the lines under the title and above the wax-seal action bar
  are removed; the inlay and the table carry the structure.
- **Fallbacks:** without `background-clip: text` the text is plain maple
  coloured; in forced-colours mode it uses the system text colour.
- **Rejected during design:** text burned into the walnut (too little
  contrast on the dark wood), burned text on a light inlay strip, glowing
  ember burn and a decorative inlay line under the title; holly and the
  sans-serif were not chosen.
- **Not approved:** inlay, burned or other wood text on any other element or
  screen. Each needs its own PO decision.

Colors come from the `inlay` palette entry described in the
[theme guidance](../development/frontend-theme.md#maple-inlay-text).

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
  text.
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
- **Layout:** the desktop player and deck tables and their sorting stay; only
  the win-rate cell gets the channel. In the phone cards, the seat rows and the
  Mana rows the channel spans the full row width below the name, counts and
  rate, for one consistent look across the reports; the Mana list uses the
  full content width. Phone deck cards put the identity seals on their own
  line below the Commander name, so five seals and the archived chip never
  squeeze the label at 320px.
- **Teasers (added 2026-12-03):** the three statistics landing teasers and the
  "Statistik im Fokus" card in the playgroup overview use the same seals and
  channels, statically (they have no filter, so no motion and no bubbles).
- **Not approved here:** materials (walnut, parchment) on the statistics pages,
  the report chooser, and the Playground's serif typography for seals. Each
  needs its own PO decision.

Colors come from the `statistics` palette entry described in the
[theme guidance](../development/frontend-theme.md#mana-liquid-channels).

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
