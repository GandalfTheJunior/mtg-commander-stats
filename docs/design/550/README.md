# One parchment for player and deck selection

The PO approved this motion study for [issue #550](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/550)
after trying the consecutive picker animations in [PR #549](https://github.com/GandalfTheJunior/mtg-commander-stats/pull/549).
Keeping the sheet open saves a full roll-up and reopening for every seat.

[Watch at normal speed](Tintenpergament.mp4) · [Inspect the transition at quarter speed](Zeitlupe.mp4)

| Choose a player | Choose their deck |
| --- | --- |
| ![Player list on the open parchment](Tinte-Spieler.png) | ![Player name and medallion above the deck list](Tinte-Decks.png) |

## Try the prototype

Download [Tintenpergament.html](Tintenpergament.html) and open it in a browser.
Alternatively, run the following command from the repository root and open
[the demo](http://127.0.0.1:8550/Tintenpergament.html) or
[the slow version](http://127.0.0.1:8550/Tintenpergament.html?slow).

```sh
python3 -m http.server 8550 --bind 127.0.0.1 --directory docs/design/550
```

1. Choose Clara near the bottom of the sheet. Follow her medallion and name
   as they rise into the heading. The other names fade into the paper.
2. Watch the gold divider and the deck names appear while the heading is
   still moving. The sheet and dimmed background stay in place.
3. Choose **Anderes Mitglied auswählen** to reverse the effect. Pick another
   player and a deck to see the sheet roll up and the seat update.

The approval covers the transition between the two lists. The sample roster,
decks and surrounding game editor illustrate the interaction only. Reloading
resets the demo. Issue #550 defines the production behavior and acceptance criteria.

The standalone HTML preserves the original compiled prototype. See the
[third-party notices](THIRD-PARTY-NOTICES.txt) for bundled libraries.
