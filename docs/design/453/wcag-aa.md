# Contrast on the new stone-page sheets

Measured for [#453](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/453)
in Chromium 154 at 320, 375 and 1280 CSS pixels, DPR 1, with synthetic fixtures
and the production build. The measurement covered 63 combinations of screen
state and width, including loading, empty, retry and access recovery sheets and
the report headings and mobile sort fields.

## Text and controls beside the paper

The measurement follows the [page heading sheet method from #437](../../development/frontend-theme.md#parchment-surface).
Each text node was measured over its DOM Range line rectangles. Control
boundaries were measured in a 2px band outside the control. Focus bands used
the actual outline offsets, including the inset Games panel outline. The
content was hidden while capturing the same paper geometry, leaving the grain,
yellowed corners and crease rendering intact. The table gives the lowest
ratio across the tested screens and widths at the second-percentile background
pixel. The absolute pixel minima include isolated crease strokes at the edges
of some sampled bands and rectangles.

| Element | Lowest contrast | Absolute pixel minimum | AA threshold |
| --- | ---: | ---: | ---: |
| Body text and labels | 5.10:1 | 3.42:1 | 4.5:1 |
| Back links near the yellowed top-left corner | 5.27:1 | 4.35:1 | 4.5:1 |
| Large headings | 6.71:1 | 5.10:1 | 3:1 |
| Selects, segmented control and outlined button boundaries | 4.31:1 | 2.70:1 | 3:1 |
| Contained record button boundary | 3.33:1 | 2.85:1 | 3:1 |
| Keyboard focus outlines | 3.38:1 | 2.38:1 | 3:1 |

The record action is inset from the upper-left rim. The Games panel outline
uses primary ink and stays inside its sheet. The mobile sort labels also use
primary ink because the secondary ink reached only 4.05:1 at 320px on the
yellowed corner before that adjustment.

## Text and indicators on control fills

| Element | Foreground / background | Contrast |
| --- | --- | ---: |
| Record button label at rest | `#F4EBDF` / `#6E2C40` | 8.48:1 |
| Record button label on hover | `#F4EBDF` / `#561F31` | 10.88:1 |
| Record button label while pressed | `#F4EBDF` / `#4A2E10` | 10.53:1 |
| Selected player-count label | `#F4EBDF` / `#5C3A14` | 8.60:1 |
| Selected player-count fill against the tray | `#5C3A14` / `#EDD091` | 6.78:1 |
| Unselected player-count label and native select text | `#2E2014` / `#EDD091` | 10.53:1 |
| Dark-ink action label on hover and while pressed | `#2E2014` / `#E0BD78`, `#D3AD66` | 8.79:1, 7.46:1 |
| Player-count focus outline against the tray | `#582C1C` / `#EDD091` | 7.83:1 |
