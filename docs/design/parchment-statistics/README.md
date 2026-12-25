# Statistics on parchment

On 2026-12-25 the PO chose **parchment** as the surface of the statistics, after
comparing it with slate and a calmer bronze in a clickable prototype. This folder
keeps that prototype, reduced to the chosen surface.

| Ranking | Player profile | Starting seats | Game duration |
| --- | --- | --- | --- |
| <img src="ranking_phone.png" alt="Player ranking with win-rate bars and a tick at the fair share" width="220"> | <img src="player_profile_phone.png" alt="Player profile with win rate, rank and the course over time" width="220"> | <img src="starting_seats_phone.png" alt="Win rate per starting seat as columns with the fair share as a dashed line" width="220"> | <img src="game_duration_phone.png" alt="Median duration above the distribution of all measured games" width="220"> |

## Status

- **Decided:** the statistics move from bronze plates to parchment, with a
  lighter reading area than the regular sheet.
- **Not decided:** everything else shown here, including new screens, German tab
  labels, layouts of the other pages and the removal of the report chooser.
- **Production is unchanged.** The [visual design guidelines](../../product/visual-design-guidelines.md#approved-bronze-plates-for-the-statistics-cards)
  still describe the bronze plates of [#446](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/446).
  An implementation needs its own approved issue, which also updates them.

## Try the prototype

Download [prototype.html](prototype.html) and open it in a browser. On a wide
screen, the sidebar selects the screen and switches between phone and desktop. On
a phone, **Info** opens the same screen list and notes.

All players, decks and games are invented. Every number is computed from the 81
sample games in [`source/data.ts`](source/data.ts). Card art is loaded from
Scryfall and needs a network connection; the artists are credited in the
prototype. The interface text is German, like the app.

## Ideas shown

- Most panels state their finding as the heading, followed by one fitting chart.
- A tick on each win-rate bar marks the **fair share**: the average of
  1/players over the counted games. Color shows whether a rate is above or below it.
- Players and decks with fewer than 10 games are listed separately, without a rank.
- Every report shares one compact header with the player-count filter, and can be
  shown as a table.
- Player profile and deck page are new screens.

## Missing data

These parts need data the API does not provide yet:

- the fair share across mixed table sizes
- course, placements and head-to-head results of a player
- the latest placements of a deck
- the distribution of game durations
- the number of all played decks, for the frequency of mana colors
- the winner filter of the game history

Recording, editing and deleting games, member actions, deck search and the deck
archive are not part of the prototype.

## Rebuild

The [source](source/) imports the app's parchment, wax seal, felt and theme from
`frontend/src`, so a rebuild follows later changes to them. `prototype.html`
keeps the saved state. Run from the repository root, after `npm ci` in
`frontend`:

```sh
frontend/node_modules/.bin/vite build --config docs/design/parchment-statistics/source/vite.config.mjs
```

This overwrites `prototype.html`. See the [third-party notices](THIRD-PARTY-NOTICES.txt)
for the bundled libraries.
