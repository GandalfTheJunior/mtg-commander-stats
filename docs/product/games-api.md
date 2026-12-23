# Commander games API

The backend records free-for-all Commander games within play groups. This API
uses the existing session authentication and CSRF semantics. The selected group
browser experience consumes this contract; see the [usage guide](../development/local-development.md#local-development).
The backend [group statistics API](statistics-api.md) derives current player/deck
totals from these games. [Running games](running-games-api.md) measure a game first
and then save it here. Opened browser groups display those figures and reload
them after acknowledged game creation, replacement or deletion.

## Routes

| Method | Route | Success |
| --- | --- | --- |
| GET | `/api/groups/{groupId}/members/{userId}/decks` | `200 DeckSelectionSummary[]` |
| POST | `/api/groups/{groupId}/games` | `201 GameDetails` |
| GET | `/api/groups/{groupId}/games` | `200 GameDetails[]` |
| GET | `/api/groups/{groupId}/games/history?cursor=<opaque-token>` | `200 {games: GameDetails[], nextCursor: string or null}` |
| GET | `/api/groups/{groupId}/games/{gameId}` | `200 GameDetails` |
| PUT | `/api/groups/{groupId}/games/{gameId}` | `200 GameDetails` |
| DELETE | `/api/groups/{groupId}/games/{gameId}` | `204`, empty body |

An active member may create games and read their group's history. The creator
need not participate. Only the active original creator or an active OWNER/ADMIN
may replace or delete a game. Leaving immediately removes protected access while
preserving historical games and stable participant references.

## Recording and replacing a game

POST and PUT accept the same gameplay replacement payload, with the optional
`playedOn` field described below. Every write requires
`result: "WIN" | "DRAW"`, boolean `alternateWinCon`, and 2–6 distinct participants
with distinct owned decks. Every participant supplies `userId`, `deckId`, and an
integer `startPosition`: unique contiguous seats 1…N, independent of array order.

| Mode | Required participant result fields | Forbidden fields |
| --- | --- | --- |
| WIN / false | Exactly one player: `placement: 1`; all other placements are either omitted/null or all are known integers | `winner`, `stillInGame` |
| WIN / true | Sole winner: `winner: true`; every opponent has either unknown status and placement, or an explicit boolean status with a complete effective ranking | Winner: placement/status; opponents: `winner` (even false); surviving opponents: placement |
| DRAW / false | Every player: boolean `stillInGame`; at least one survivor | `winner`, `placement` |

`DRAW/true` is invalid. A complete alternate victory requires at least one surviving opponent.
The server derives alternate winner rank 1 and surviving-opponent rank 2; these
are never separately stored. In complete mode, eliminated opponents submit ranks
greater than 2 and at most N, compatible with the number of survivors. In
winner-only mode, every opponent status and placement is unknown. Normal WIN
still requires exactly one submitted rank 1; alternate WIN still requires
exactly one explicit `winner: true` marker.

Every WIN write is either winner-only or a complete standard-competition ranking.
Winner-only normal WIN has no other known rank. Winner-only alternate WIN has no
known opponent status or placement, and needs no identified survivor. Complete
alternate WIN has an explicit boolean status for every opponent and a known rank
for every eliminated opponent. All survivors have derived rank 2. `1,2,2,4`
and `1,2,3,3` are valid; `1,2,2,3` and mixed known/unknown outcomes are invalid.
Two alternate survivors occupy rank 2, so the first eliminated rank is 4.
The backend checks numeric ranks only; users assign ties for eliminations during
the same turn. No turn/event log, elimination timestamps or timing verification
exists.

Example normal WIN with an unknown non-winner placement (array order does not imply starting order):

```json
{
  "result": "WIN",
  "alternateWinCon": false,
  "participants": [
    {"userId": "<user A UUID>", "deckId": "<A deck UUID>", "startPosition": 2, "placement": 1},
    {"userId": "<user B UUID>", "deckId": "<B deck UUID>", "startPosition": 1, "placement": null}
  ]
}
```

`winnerUserId` is read-only and always rejected on writes, including null.
Extraneous mode-specific fields, including explicit nulls, are rejected rather
than ignored. The nullable-placement exception applies only to normal-WIN
non-winners and alternate-WIN opponents with unknown or eliminated status.
Alternate opponents may omit or explicitly null `stillInGame` only in winner-only
mode. DRAW participants, alternate winners and alternate surviving opponents must
omit `placement` entirely.
Missing/null required fields, unknown fields, fractional seats or
ranks and malformed UUIDs fail. UUIDs require standard hyphenated representation.
There is no partial update. Participants and seats remain complete on PUT; switching
to winner-only clears every optional rank and, for alternate WIN, every opponent
status. Editing a historical partial result requires explicitly choosing a complete
ranking or winner-only. The separate omission-preserves-value behavior of
`playedOn` does not apply to ranks.

On creation, every participant must be an active member of this group, and each
selected deck must be theirs and unarchived. On replacement, an unchanged
`(userId, deckId)` pair stays valid even if its member has left or its deck has
been archived. Every new or replaced pair must meet the current membership,
ownership, and unarchived-deck rules. A removed pair added again on a later edit
is new. Result and assignments can change; game UUID, group, original creator,
and server recording timestamp remain fixed.

Game writes and permanent first-use deck flags commit together. Failed requests
and transaction rollbacks leave both unchanged. Hard deletion removes the game
and participant associations, and never resets deck usage. See
[Deck lifecycle API](decks-api.md).

## Played-on date and recording timestamp

The two independent facts are:

- `recordedAt`: the existing server-assigned immutable `Instant`, recording when
  the game was saved. Clients cannot supply or change it.
- `playedOn`: nullable `LocalDate`, stored as PostgreSQL `DATE`, recording the
  actual calendar day of play. JSON uses an ISO `YYYY-MM-DD` string (for example
  `"2026-10-31"`) or explicit `null` for unknown. It has no time of day or timezone.

POST with `playedOn` absent or null stores unknown. PUT with the field absent
preserves the stored date without revalidation; an explicit date
replaces it and explicit null clears it. All other gameplay fields still require
complete replacement. The same active original creator/OWNER/ADMIN authorization
applies to date corrections; there is no separate date-edit endpoint.

An explicitly supplied non-null `playedOn` requires **`playedOnTimeZone`**, a
valid IANA time-zone identifier such as `Europe/Berlin`, `Asia/Tokyo` or
`Pacific/Kiritimati`. The current browser supplies its current IANA zone at Save,
without changing the date-only `playedOn` string. There are no supported legacy
clients exempt from this rule. Internal HTTP test clients submitting concrete
dates supply this field too. No migration or backfill is required.

The server uses its own clock's current instant in the supplied zone to determine
today and rejects dates after that calendar day. It never trusts a browser-supplied
clock, converts the play date to an instant, or substitutes UTC, the server's zone
or a fixed zone when one is missing. IANA rules apply across midnight and daylight
saving. The zone is a client claim, not verified location evidence: a malicious
client can choose another valid zone. It is write-validation context only, not a
persisted profile/group setting or a response field.

Missing/null zones with a non-null date, malformed/invalid zones (including fixed
offsets), future dates, malformed/impossible dates, timestamps and other JSON
types produce HTTP `400`. Explicit invalid `playedOnTimeZone` values, including
null, are rejected even if `playedOn` is absent/null. Absent/null dates otherwise
need no zone. Unknown JSON fields remain strictly rejected.

Date validation problems use the existing problem-detail response with a `field`
and stable `code`: `PLAYED_ON_FUTURE`, `PLAYED_ON_INVALID`, or
`PLAYED_ON_TIME_ZONE_INVALID`. The editor associates localized actionable feedback
with Spieldatum, preserves participants/results/date, and never clamps or retries
a rejected write.

The native date input defaults to the player's local today for new games and
limits selection to local today. The maximum refreshes while open and on focus /
visibility changes. Save (including winner-only confirmation) recomputes today and
the zone, so an initial maximum cannot govern a form left open across midnight.
`Intl.DateTimeFormat().resolvedOptions().timeZone` supplies the browser zone,
validated through `Intl.DateTimeFormat` before submission. Current desktop and
mobile Safari support this API. If detection is unavailable, empty, or throws,
explicitly dated submission is blocked with advice to check device settings,
update the browser or clear the date; there is no guessed fallback. The backend
remains authoritative if the device clock or time-zone database differs.

Unknown historical dates remain unknown; the backend never fills a missing date
from its clock or `recordedAt`. Historical CSV import may explicitly use null
rather than inventing a play date.

## Game response and history

```json
{
  "id": "<game UUID>",
  "groupId": "<group UUID>",
  "creatorId": "<original creator's user UUID>",
  "recordedAt": "2026-11-01T08:00:00.123456Z",
  "playedOn": "2026-10-31",
  "durationMillis": null,
  "result": "WIN",
  "alternateWinCon": false,
  "winnerUserId": "<participating user UUID>",
  "participants": [
    {
      "userId": "<user UUID>",
      "username": "Gandalf",
      "quickProfile": false,
      "deleted": false,
      "deletedNumber": null,
      "startPosition": 2,
      "placement": 1,
      "stillInGame": true,
      "deckId": "<deck UUID>",
      "deck": {
        "id": "<same deck UUID>",
        "name": "Goblins",
        "commanders": [{"name": "Krenko", "position": 1, "oracleId": "<Oracle UUID>", "selectionRef": {"scryfallCardId": "<printing UUID>"}}],
        "colorIdentity": ["R"],
        "format": "COMMANDER",
        "archived": false
      }
    },
    {
      "userId": "<other user UUID>",
      "username": "Deleted profile",
      "quickProfile": true,
      "deleted": true,
      "deletedNumber": 1,
      "startPosition": 1,
      "placement": null,
      "stillInGame": false,
      "deckId": "<other deck UUID>",
      "deck": {
        "id": "<same other deck UUID>",
        "name": "Colorless",
        "commanders": [{"name": "Karn", "position": 1, "oracleId": "<Oracle UUID>", "selectionRef": {"scryfallCardId": "<printing UUID>"}}],
        "colorIdentity": [],
        "format": "PAUPER_COMMANDER",
        "archived": true
      }
    }
  ]
}
```

`durationMillis` is the measured length of a game saved from a
[running game](running-games-api.md), otherwise null for unknown. It is read-only:
writes that contain it are rejected, and later edits keep it.

Display information reflects current stored public usernames and deck names;
there is no name snapshot or deck version. Stable UUIDs distinguish identical
display names. Former users and archived decks remain identifiable. No email,
credentials, or invitation code is exposed. The list returns all group games,
newest `recordedAt` first, then UUID descending for ties. This API ordering is
retained regardless of `playedOn`, including unknown dates. Participants are ordered
by user UUID using Java UUID ordering. This history route has no pagination;
statistics use the separate [group statistics endpoint](statistics-api.md).

`quickProfile` marks [quick profiles](groups-api.md#quick-profiles), which take
part in games like accounts, including as winners. They can never be the game
creator. An anonymized (deleted) profile keeps its participations with
`deleted: true`, the stored placeholder `username` `Deleted profile` and a stable
per-group `deletedNumber`; clients display a localized label such as
"Gelöschtes Profil 1". Account usernames and quick-profile names can be equal;
the user UUID keeps them distinct.

When a [profile invitation](groups-api.md#profile-invitations-and-claiming) is
accepted, the profile's participations reference the claiming account. Game IDs,
creator, recording time, seats, placements, winners and survivor facts are
preserved. A same-game account/profile collision blocks the entire claim with
`409` until an authorized game edit resolves it.

### ManaBox links in authorized reads

`GET /api/groups/{groupId}/games/{gameId}` may add `deck.manaBoxUrl` to a
participant's deck. The requesting user must be an active member of the requested
group, and the deck owner must also be a **currently active member of that same
group**. A stored non-null link is then included, even for an archived deck.
Otherwise the key is omitted. The link reflects the current valid, normalized
saved deck value; there is no per-game link snapshot. See
[link validation and owner updates](decks-api.md#optional-manabox-share-link).

Membership checks and reading the game occur under the existing group lock shared
with join/leave, role changes and member removal. Departure/removal revokes the
former member's own read access and suppresses their links for other readers. Their historical participant/deck
names, assignments and statistics remain visible, and their stored link is not
changed. Rejoining restores eligibility for detail-link visibility.

Although the endpoints share response DTOs, GET list, POST and PUT game responses
deliberately omit this key for everyone. The authorized member-deck GET described
below is the other read that may include a link. Statistics omit links. No
unrelated deck or group becomes accessible. All these reads use saved data
without contacting ManaBox or Scryfall.

The dedicated browser details view renders one safe external ManaBox action for
each participant whose fresh response includes a valid link. Omission is normal:
the frontend neither infers membership permission nor recovers previously seen
links. Historical presentation remains intact. History cards, game editing and
selection, the Playgroups list and statistics expose no ManaBox actions.

## Paginated history

`GET /api/groups/{groupId}/games/history` returns the newest **at most 20** games
in `playedOn DESC NULLS LAST, recordedAt DESC, id DESC` order. Unknown play dates
remain last, regardless of recording time. UUID ties use PostgreSQL UUID order.
The existing `/games` route remains an unpaginated bare `GameDetails[]`, ordered
by `recordedAt DESC, id DESC`; details by UUID remain unchanged.

Example requests:

```http
GET /api/groups/<group UUID>/games/history
GET /api/groups/<group UUID>/games/history?cursor=<nextCursor from previous response>
```

A response contains actual full `GameDetails` objects under `games`, using the
representation above, including saved Commander/Companion display data, nullable
placements and play dates. Listing does not include optional ManaBox links.
`nextCursor` is an opaque URL-safe string only when more games exist; otherwise
it is explicit JSON null. Empty history returns:

```json
{"games": [], "nextCursor": null}
```

For a nonempty page, the schema is:

```text
{ "games": [ GameDetails, ... ], "nextCursor": string | null }
```

For example, this abbreviated response shows one game on a final page (the
remaining `GameDetails` fields are as defined above):

```json
{
  "games": [{
    "id": "cd57aa28-83d5-4d28-9abd-b514dccdcd70",
    "playedOn": "2026-10-31",
    "recordedAt": "2026-11-01T08:00:00.123456Z",
    "result": "DRAW",
    "winnerUserId": null
  }],
  "nextCursor": null
}
```

Clients pass the returned cursor unchanged. There is no client-controlled page
size, offset, sorting or filtering. Even an exhausted page of exactly 20 games
has null `nextCursor`; no additional empty request is needed.

Cursors encode a version, group UUID and the last selected complete sort tuple,
including the unknown-date branch. Invalid, oversized (over 256 characters),
noncanonical, wrong-group and unsupported-version tokens return `400`
`application/problem+json` with a safe cursor-specific detail. Encoding is not
an authorization control: session and active requesting membership are checked
on every page, including old cursors after leaving/removal (existing `401`, `403`
and `404` conventions apply). Tokens are positions, not signed capabilities.

Paging uses bounded ID/sort-tuple queries (21 candidates), then loads participants and
batched display data for only the selected at-most-20 games. V19 adds a group /
play-date / recording-time / UUID index, retaining the legacy history index.
Known-date continuation bounds both the known and unknown candidate branches
before merging at most 42 IDs; no collection-fetch pagination is used.

This is not a multi-request snapshot. New entries before a cursor appear on a
fresh first page. Date edits or deletions between requests may move/remove rows;
a cursor still works if its original game has changed or disappeared. Continuation
is anchored to the last selected sort tuple, even if rows disappear before
participant hydration. Such a page may be short or empty and still have a
non-null `nextCursor`; clients must use the cursor to determine exhaustion. Consumers
refresh and deduplicate by game ID when needed. Writes, statistics, deck lifecycle
and external-provider access remain unchanged. UI scrolling belongs to #194.

## Read-only member deck selection

The authenticated requester and the target `userId` must both be currently active
members of `groupId`. `userId` selects the target, never the actor. All of that
target's unarchived decks are returned, including both unused and previously
used decks, ordered by name then deck UUID ascending:

```json
[
  {
    "id": "<deck UUID>",
    "name": "Atraxa",
    "commanders": [{"name": "Atraxa, Praetors' Voice", "position": 1, "oracleId": "<Oracle UUID>", "selectionRef": {"scryfallCardId": "<printing UUID>"}}],
    "colorIdentity": ["W", "U", "B", "G"],
    "manaBoxUrl": "https://manabox.app/decks/Synthetic-Mixed_123"
  }
]
```

`manaBoxUrl` is present only when the deck has a currently saved, valid, normalized
ManaBox URL; otherwise the property is omitted, including after the owner clears
the link. The group lock protects the current requester and target membership
checks through the read. The match editor may receive the field but does not
render or persist a ManaBox action; the read-only member-deck view in #199 owns
that presentation.

No eligible decks returns `200 []`. Archived decks and decks of former members or
users outside the group are excluded. Active quick profiles of the group are
selectable members; anonymized profiles are no longer members, so selection
returns `404` and new assignments are rejected with `400`, while unchanged
assignments in existing games are retained on replacement. Selection never grants modification,
deletion, or archival rights to another member's decks. There is no opt-in,
private-deck mode, or visibility setting in this milestone.

## Failures

Application errors use RFC 9457 ProblemDetail without protected record details.
Existing authentication and CSRF filters retain their status-only responses.

| Status | Condition |
| --- | --- |
| `400` | Invalid UUID/body/date, unknown fields, invalid count/duplicates/result/winner, ineligible new participant or deck assignment |
| `401` | Missing or invalid authenticated session |
| `403` | Missing active requesting membership, insufficient modification rights, missing/invalid CSRF |
| `404` | Missing group/game, game not in the supplied group, or inactive/absent target member for selection |
| `409` | Persisted integrity or concurrency conflict; reload and retry |

Group existence and requesting membership are checked before fetching protected
games or the target's decks. For a supplied existing group, unauthorized actors
receive `403` without revealing whether a particular game or target exists.

Commander arrays in the examples abbreviate the full saved snapshot contract.
Each item contains all fields documented in [Deck API](decks-api.md#saved-snapshots-and-updates),
including choice, base/effective colors and nullable artwork/attribution snapshots.
Commander and Companion entries include the deck’s current
[artwork framing](decks-api.md#artwork-framing), including for earlier games.
Owner-authorized decks, game list/detail/write deck displays and member deck
selection additionally include nullable `companion`, using the full
[Companion snapshot](decks-api.md#optional-mtg-companion). It is independent of
Commander count/colors and is read from the referenced deck without provider
requests. Game write bodies gain no Companion input or match-level snapshot;
first committed deck use permanently locks Companion identity.

Commander snapshots additionally include nullable `relatedTokens` under the
[linked token contract](decks-api.md#linked-commander-token-snapshots). These are
current saved printing snapshots, including recovered token enrichment, rather
than frozen match facts. Detail reads and full-card opening/expansion never
resolve provider metadata. Existing group authorization and deck identities
remain unchanged; Companion snapshots do not gain token metadata.

Both Commander and Companion snapshots include nullable `cardFaces`, using the
[full-card display contract](decks-api.md#full-card-display-snapshots): saved
printing faces with `faceIndex`, `name`, `typeLine`, `oracleText` and `imageUrl`.
Game details can display the full card without an additional metadata request.
The shared summaries also include these fields in game list/write responses and
member deck selection; this additive payload does not enable card preloading or
card-view actions in history or record-match rows. Legacy snapshots return null.

## Read facts and schema upgrade

POST, GET list/detail and PUT always include `playedOn` (an ISO date string or
explicit JSON null), alongside unchanged `recordedAt`.
GET list/detail always include the same keys: game `result`, boolean
`alternateWinCon`, derived `winnerUserId` (explicit JSON null for DRAW); participant
`startPosition`, effective `placement` (explicit JSON null for DRAW and unknown
non-winner ranks) and nullable boolean `stillInGame`. Unknown ranks are never inferred
from seats, array order, timestamps or other players. Normal WIN survival is true
only for rank 1; an unknown non-winner rank still has `stillInGame: false`.
Alternate WIN survival is true for the winner and active opponents, false for known
eliminated opponents, and null when an opponent's outcome is unknown. DRAW reflects
stored survivor flags.
Participant UUID ordering is retained and never defines start order. Basic
player/deck games, wins and win-rate semantics remain unchanged; DRAW adds no win.

V8 adds canonical seat, manual-rank and mode-specific winner/survivor facts and
removes the independently stored winner UUID. Deferred database constraints check
complete games after atomic replacement. Applied migrations remain unchanged.
V8 stops before schema changes if **any** legacy game rows exist, with an actionable
error. It never reconstructs facts or deletes records. An owner may separately
reset an explicitly isolated disposable local demo database; shared/production
records require a separately approved retention/migration plan.

V9 adds only nullable `games.played_on DATE`, without a default or backfill.
V8 games, recording timestamps, results, participants and permanent deck-use
flags are preserved.

V17 replaces the existing deferred complete-game validator to permit unknown
non-winner placements and validate partial standard-competition rankings. The
existing nullable column, range/uniqueness/foreign-key constraints and atomic
replacement remain in use. It preserves all existing rows, including complete
rankings, and needs no data reset, reconstruction or backfill. Previously applied
migrations are unchanged. Player/deck wins, seat totals and Mana-color statistics
continue to use the sole actual winner; an unknown placement adds no inferred win
or rank.

V23 replaces the deferred validator to require winner-only or complete WIN writes.
It preserves existing partial rows without backfill or changes to applied migrations.
Historical list/detail reads continue to return their stored known and unknown facts;
any subsequent write must satisfy the new two-state rule. Statistics still count
only the actual winner.

## Browser integration handoff (#196, #195)

The browser now consumes the backend two-state ranking contract (#228). The shared
parser in `frontend/src/features/games/api.ts` accepts explicit null WIN ranks and unknown alternate
statuses. #195 details render them as unknown, #194/#193 derive the winner/draw from
`winnerUserId`/`result`, and the #196 editor below never submits inferred ranks.

## Browser game editor

The PO-approved #196 functional wireframes are archived in
[`wireframes/196`](wireframes/196/README.md). One vertically scrolling, mobile-first
**Spiel erfassen** / **Spiel bearbeiten** view is scoped to the selected playgroup.

- **Date:** a compact **Spieldatum** row with the native date control right of the
  label. New entries send the user's local calendar day as `playedOn`; edits keep
  the stored value, including unknown (`null`), until the user changes it.
  `recordedAt` stays server-assigned.
- **Outcome:** a **Sieg | Unentschieden** segmented choice (default Sieg) and, for
  Sieg only, the **Alternative Siegbedingung** switch (default off). Each of normal
  WIN, alternate WIN and DRAW keeps its own unsaved results while the editor is
  open; returning to Sieg restores the last win variant. Only the active mode's
  fields reach POST/PUT.
- **Participants:** new games start with four empty, collapsed cards in starting
  seat order. Tapping an empty card opens the member picker; dismissing it collapses
  the card again, or removes a card just added by **+ Spieler hinzufügen** (hidden
  at six cards). Choosing a member opens that member's deck picker immediately; X
  keeps the member without a deck. A complete card collapses to a full-width
  summary: left drag grip, saved artwork in one portrait tile (two Commanders share
  it in vertical halves, a genuine Companion as a small round badge), player name,
  Commander name(s), the Companion's name in italics and an edit chevron; the deck
  name is not shown on the card (#382). Untouched blank cards are omitted; a member without a deck
  blocks saving.
- **Pickers:** active members and #223 quick profiles appear together (quick
  profiles marked **Schnellprofil**); members chosen on other cards are excluded.
  Deck pickers list only that member's eligible owned, unarchived decks plus the
  card's exact recorded pair on edit. Each list reveals a search field only when
  the unfiltered list overflows the dialog. **Schnellprofil erstellen** creates the
  profile through the group-scoped API and opens deck creation for it. **Deck
  erstellen** is offered only for the signed-in user's own decks and the group's
  quick profiles, reusing the deck form inside the editor so match inputs remain.
  Cancelling returns to the same member's deck picker; the created profile stays
  saved. Another account without eligible decks shows **Keine Decks verfügbar**
  and **Anderes Mitglied auswählen**.
- **Editing cards:** the expanded card offers **Mitglied ändern**, **Deck ändern**
  and, in the same row, a trash icon button named **Spieler N entfernen** (this
  match only, seats compact). Changing
  the member clears that card's deck and its results in every mode; changing only
  the deck keeps them. The grip reorders by pointer/touch drag or arrow keys;
  tapping or activating it without dragging (less than 8px of movement) opens a
  menu with **Nach oben** and **Nach unten**, the single-pointer alternative to
  dragging (#382). While dragging (#384), a lifted copy of the card follows the
  finger, its slot stays as a dashed placeholder and the other cards make room by
  transform; a neighbour is passed once the pointer reaches 5 % into it, with a
  small hysteresis on reversal. Order, starting seats and the unsaved-changes guard
  change only on a valid release inside the list, followed by a short landing
  (none under reduced motion). Releasing outside the list, Escape, a cancelled
  pointer, leaving the page or window, resizing and saving cancel the drag and keep
  the order. Within 80px of the visible viewport edge the page scrolls (up to
  480px/s) while the card stays under the finger. Reordering changes starting
  seats only. Former members can keep
  only their exact recorded pair.
- **Results:** every complete card has one result row below its summary. Without a
  winner, WIN cards show **Sieger des Spiels**; the winner shows a trophy with
  **Sieger · Platz 1**, every other card a dropdown in the same place. The
  dropdown can replace the winner (the former winner returns to unknown) or set
  places 2…N (normal) or **Noch im Spiel · Platz 2** / places 3…N (alternate).
  Equal ranks need no confirmation; complete rankings must be valid standard
  competition rankings, and a complete alternate ranking needs a survivor.
  DRAW shows only **Noch im Spiel | Ausgeschieden**, with no preselection; every
  participant needs an explicit status and at least one survivor.
- **Saving:** winner-only and complete rankings save directly. If only some
  additional results were entered, **Fehlende Platzierungen** asks first:
  **Anpassen** keeps everything; **Spiel ohne Platzierungen speichern** discards
  every extra rank (and alternate status) and saves winner-only. Missing
  players, decks or the winner always block saving.
- **After saving:** the editor returns to the group's Games tab, where a closeable,
  non-auto-dismissing panel above the history offers **Noch ein Spiel – gleiche
  Spieler** (a new entry with only the same active members, in roster order, today
  and normal WIN) and **Zur Playgroup-Übersicht**. The handoff is a one-use,
  in-memory token; reloads and other tabs restore nothing.

No cross-session draft recovery or partial historical-game correction is provided.

## Running games in the browser

The flow follows the [approved #581 wireframes](../design/581/README.md) and uses the
[running games API](running-games-api.md). The server owns the clock and every state.

- **Start:** the create form begins with **Fertiges Spiel | Jetzt starten** (default
  **Fertiges Spiel**). **Jetzt starten** hides date and results and offers **Spiel
  starten**. Players, decks and entered results survive switching. Starting needs
  2–6 complete players and opens the running game.
- **Laufende Spiele:** a section at the top of Overview and above the history in
  Games. Own games come first, then those of others, each with the oldest start on
  top. A card shows **Läuft** or **Ergebnis fehlt**, start, duration, players and
  starter and opens the game. Without running games the section is absent. A
  failed load stays inside the section with its own retry.
- **Laufendes Spiel:** status, time, players and decks. Only the starter sees
  actions: **Beenden & Ergebnis eintragen** stops immediately; a stopped game offers
  **Ergebnis eintragen** and **Weiterspielen**. **Partie abbrechen** always asks first.
  Others read **Nur [Name] kann diese Partie beenden.**
- **Ergebnis eintragen:** the known editor with fixed players and seats. Only
  another deck of the same player can be chosen. The switch **Spielzeit speichern**
  (default on) decides about the duration. **Spieldatum** shows the day of the start;
  left unchanged it is not sent, so the server uses its own day. After saving, the
  usual success panel follows; its repeat action opens with **Jetzt starten**.
- **Durations** read **unter 1 Min.**, **45 Min.** or **1 Std. 25 Min.** They follow the
  server's start and end and are not announced while they count. After 12 hours the
  views show **Zeit nicht gemessen** and the deadline for the result, and
  **Weiterspielen** is gone because it could not bring back a measured time.
- **Decks:** decks changed since the start are listed together with their
  Commanders then and now: **Trotzdem speichern** or **Anderes Deck wählen**. A deleted
  deck needs a replacement. If its player has also left the group, the game can only
  be cancelled. A replacement chosen for a player who then leaves is taken back to
  the deck of the start, with a notice. Confirmations apply to the version shown when
  saving was requested, so a time changed on another device is never saved unseen.
- **Unconfirmed requests:** without a definite answer the form is locked and
  **Erneut versuchen** repeats the same request, so neither a second game nor a later
  end can result. Entered results stay.
- **Other devices:** the views read the server again when the page returns to the
  foreground. Changes made elsewhere keep entered results of unchanged players. A
  game that was saved, cancelled or expired elsewhere is named and offers the way on.

## Read-only game details presentation

The group-scoped Spieldetails view follows the approved #195 wireframes. One
compact card per participant is stacked vertically on mobile and desktop,
strictly ascending by saved `startPosition` for every result. This supersedes
#134's placement-first ordering, rank indentation and artwork-background layout.
Effective GET placements are independent labels, including competition ties;
unknown placements omit the label. DRAW has one subtle note below the play date,
no ranks and no highlighted winner. Only `winnerUserId` identifies the WIN card:
a normal victory has a trophy and secondary accent; an alternate victory has a
distinct sparkle icon and a distinct accent (on the parchment cards of #522,
brown and burgundy ink). Activating either icon explains the win
kind without inventing a specific cause.

Player name, equally prominent saved Commander names and the smaller deck name
form the primary hierarchy. Compact saved artworks sit left of text: two
Commanders have equal adjacent foreground images; an actual Companion has a
smaller image offset downward behind them. Its icon beside the first Commander
name reveals the saved Companion name. Artwork opens the shared full-card viewer.
Missing, unsafe and broken sources use fallbacks; no provider lookup is performed.
A fresh details load reflects the associated decks' saved snapshots. Survivor
facts, colors, archived decks and former-member indicators remain secondary.

The top date uses nullable `playedOn` (DD.MM.YYYY), or exactly
`Spieldatum unbekannt`; immutable `recordedAt` appears as `Erfasst am` after the
participants. A measured game shows **Dauer: 1 Std. 25 Min.** directly below the date,
in the wording of [running games](#running-games-in-the-browser); without a measured
duration the line is absent (#582). A permitted valid ManaBox URL from the fresh authorized detail
response has an external-link icon immediately beside the deck name, opening
directly in a safe new tab. Suppressed links are never reconstructed.

Only the active original creator or active group OWNER/ADMIN sees adjacent
bottom `Spiel bearbeiten` and `Spiel löschen` actions (wax seals since #522). Deletion requires explicit
confirmation, supports cancellation and returns to freshly loaded group history
only after confirmed success. Server authorization, auth/CSRF checks and retired
request fencing remain authoritative. Informational icons support click, touch,
keyboard activation, dismissal and Escape. Window refocus does not reload details or
reset focus, scroll, popovers or deletion confirmation. Fresh authorization is
checked on load/retry and by the server for each mutation.

## Persisted deck format in reads

Authorized member deck-selection summaries and all participant deck summaries
(including details and history) include `format`: `COMMANDER` or
`PAUPER_COMMANDER`, read from the saved deck in the existing batched lookups.
Archived decks and former-member historical assignments retain their format.
Existing membership/ownership authorization applies, including the optional
authorized member-deck link. Games may freely mix both formats; writes still
assign stable deck IDs and contain no format field. Game edits/deletes never unlock a used deck's
format. No Scryfall access is required for game assignment or reads.
