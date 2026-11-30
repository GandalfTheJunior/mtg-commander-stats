# PO-approved action bar wireframe for #388

Low-fidelity mobile wireframe for
[issue #388](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/388)
(wax-seal action buttons in the game editor), approved by the PO on 2026-11-30.

![Game editor at 375px: player cards, error alerts, then the action bar with add player on the left and save on the right](issue388_action_bar_wireframe.png)

## Approved decisions

- The add player and save actions sit together in **one action bar at the end
  of the form**. The bar is not fixed to the viewport; it scrolls with the
  form and follows the last player card. (A bar fixed to the bottom edge was
  rejected: it permanently costs vertical space and overlaps the bottom
  edge-scroll zone of player card drag and drop from #384.)
- **Order:** add player on the left, save on the right.
- **Error alerts** (`#game-write-error`, `#game-errors`) appear directly above
  the bar, separated from it by a divider.

## Scope of this image

The image governs placement, order and relative hierarchy only, not sizes,
colors or the wax look. The circles stand for the icon-only wax seals from
[#387](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/387); the
symbols are placeholders and the labels under the circles are annotations, not
visible text. The issue remains authoritative for behavior and accessibility.
This archive does not authorize implementing #388.
