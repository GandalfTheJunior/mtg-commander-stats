# PO-approved wireframes for #524 and #525

Low-fidelity wireframes for the unified Commander signet:
[issue #524](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/524)
(part 1: shared signet in the seat card, deck picker, games history and
statistics) and
[issue #525](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/525)
(part 2: deck cards, game details and the card switcher in the full card view),
approved by the PO on 2026-12-15.

| Wireframe | Content |
| --- | --- |
| ![W1](issue524_w1_signet_sizes.png) | **W1 – signet sizes and combinations:** landscape frame in S, M and L with the same size for every combination; layout rules; the small pencil outside the frame corner on the personal deck card |
| ![W2](issue524_w2_views_phone.png) | **W2 – views on a 360 px phone:** seat card (A), deck picker (B), games history (F), personal deck card (C), member deck (D) and game details participant (E), with touch targets |
| ![W3](issue524_w3_card_view_switcher.png) | **W3 – full card view with card switcher:** tabs for partners and Companion, swipe on the card image, unchanged view for a single Commander |

## Approved decisions

- The frame has the landscape ratio of the saved artworks (about 1.37 : 1) and
  one size per context: S 48×35, M 64×47, L 112×82. Artworks are only scaled,
  never cropped.
- Partners stand side by side as equals; the Companion is always the smallest
  artwork, centred at the bottom and on top. With a single Commander the
  Commander shrinks to 75 % so that the Companion extends below it.
- The Companion line uses a drawn C ring and is always visible; the Ⓒ
  information popover on the game details page is removed.
- Where the frame is interactive, it is a single target that opens the full
  card view; the full card view switches between the deck's cards by tabs,
  keyboard and swipe.

## Scope of these images

The images govern structure, order and relative hierarchy, not exact sizes,
colours or the parchment look. Hatched tiles labelled C, C1, C2 and Co are
placeholders for Commander and Companion artwork. German labels are
user-interface text; the side notes are annotations. The issues remain
authoritative for behavior and accessibility. This archive does not authorize
implementing #524 or #525.
