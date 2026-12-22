# Running games API

A running game lets a member start a game, put the phone away and enter the
result later. It is separate from [saved games](games-api.md): it never counts as
a game, marks a deck as used or changes statistics. Only saving its result writes
one game. Direct entry of finished games stays available. The browser flow is not
part of this API and follows in
[#581](https://github.com/GandalfTheJunior/mtg-commander-stats/issues/581).

## Routes

All routes require a session, unsafe requests also CSRF.

| Method | Route below `/api/groups/{groupId}/running-games` | Success |
| --- | --- | --- |
| POST | *(collection)* | `201 RunningGame`, `200` for a retry |
| GET | *(collection)* | `200 RunningGame[]`, open games only, oldest start first |
| GET | `/{id}` | `200 RunningGame` in any state |
| POST | `/{id}/stop` | `200 RunningGame` |
| POST | `/{id}/resume` | `200 RunningGame` |
| POST | `/{id}/cancel` | `200 RunningGame` |
| POST | `/{id}/result` | `201 GameDetails`, `200` for a retry |

Any active member may start and read. Only the starter, while an active member,
may use the other routes. Owners and admins have no additional rights here. After
saving, the rules for [saved games](games-api.md#routes) apply, with the starter
as creator.

## States and limits

| State | Meaning | Next steps |
| --- | --- | --- |
| `RUNNING` | Started, no end | stop, cancel |
| `AWAITING_RESULT` | End stored, no result | resume, cancel, result |
| `COMPLETED` | Result saved, `gameId` refers to the game | none |
| `CANCELLED` | Cancelled, or the starter left or was removed | none |
| `EXPIRED` | No result within 7 days after the start | none |

- The duration is the end minus the start in server time. Breaks count, and
  entering the result does not. `resume` clears the end and keeps the start.
- A game stopped more than 12 hours after its start has no valid duration. Its
  result can still be saved.
- Exactly 12 hours and exactly 7 days are still valid. Both limits are checked on
  every request, so no background job is needed.
- Rejoining the group does not restore a cancelled game. Deleting the saved game
  does not reopen the running game: it stays `COMPLETED` with `gameId: null`.

Seats exist only while a game is open. Closed games return `participants: []`.

## Start

`Idempotency-Key` is a required header with a UUID chosen by the client. Repeating
it returns the existing running game in its current state. Keys apply per group
and starter.

```json
{
  "participants": [
    {"userId": "<UUID>", "deckId": "<UUID>", "startPosition": 1},
    {"userId": "<UUID>", "deckId": "<UUID>", "startPosition": 2}
  ],
  "playedOnTimeZone": "Europe/Berlin"
}
```

The lineup needs 2–6 distinct active members including quick profiles, one
unarchived deck owned by each, and contiguous positions from 1. The required IANA
time zone sets `startedOn`, the calendar day of the start.

## Response

```json
{
  "id": "<UUID>",
  "groupId": "<UUID>",
  "starterId": "<user UUID>",
  "version": 2,
  "state": "AWAITING_RESULT",
  "startedAt": "2026-11-16T18:00:00Z",
  "endedAt": "2026-11-16T19:25:00Z",
  "durationMillis": 5100000,
  "measuredUntil": "2026-11-17T06:00:00Z",
  "expiresAt": "2026-11-23T18:00:00Z",
  "startedOn": "2026-11-16",
  "gameId": null,
  "participants": [
    {
      "userId": "<UUID>", "username": "Gandalf", "quickProfile": false,
      "deleted": false, "deletedNumber": null, "startPosition": 1,
      "deckId": "<UUID>", "deck": {"id": "<UUID>", "name": "Goblins"},
      "startedCommanders": ["Krenko, Mob Boss"]
    }
  ]
}
```

`deck` has the same fields as in [game responses](games-api.md#game-response-and-history),
without the ManaBox link. `deckId` and `deck` are null after the deck was deleted.
`startedCommanders` keeps the names from the start.

## Stop, resume and cancel

The body is `{"version": 2}` with the version last read. Every change raises the
version, so a second device cannot overwrite a newer state. After a lost response,
read the running game again.

## Save the result

The request needs an `Idempotency-Key` as well. Repeating it returns the saved
game, also after 7 days. A different key for a completed game is a conflict, so a
second device never mistakes another result for its own.

```json
{
  "version": 2,
  "game": {"result": "WIN", "alternateWinCon": false, "participants": []},
  "discardDuration": false,
  "confirmedDecks": [{"deckId": "<UUID>", "deckRevision": "<value from the conflict>"}]
}
```

- `game` follows the [contract for creating a game](games-api.md#recording-and-replacing-a-game).
  Players and positions must be those of the running game.
- Without `playedOn` the game gets the date of the start. An explicit date or null
  follows the [existing rules](games-api.md#played-on-date-and-recording-timestamp).
- `discardDuration: true` saves an unknown duration. It is optional, like
  `confirmedDecks`.

What was valid at the start stays valid. An archived deck or a player who left can
still be saved with the running game. Other changes need a decision by the starter:

| `reason` | Cause | Solution |
| --- | --- | --- |
| `DECK_CHANGED` | Other Commanders or another chosen color than at the start | Send the deck with its `deckRevision` in `confirmedDecks`, or choose another deck |
| `DECK_DELETED` | The deck no longer exists | Choose another deck of the player |
| `DECK_NOT_ELIGIBLE` | A deck chosen instead does not meet the current rules for new games | Choose an eligible deck |

A replacement needs a current member. If a player left and their deck was deleted,
the running game can only be cancelled. The order of partners, names, artwork and
Companions do not count as a change. A confirmation covers exactly the listed
Commanders, so another change needs a new one.

## Failures

`400`, `401`, `403` and `404` follow the [games API](games-api.md#failures).
A `409` changes nothing and has one of these codes:

| `code` | Meaning | Recovery |
| --- | --- | --- |
| `RUNNING_GAME_STALE` | The version is outdated | Read again and retry |
| `RUNNING_GAME_STATE` | The step does not fit the state | Read again |
| `RUNNING_GAME_CLOSED` | Completed, cancelled or expired, see `state` | None. An unsaved game can be entered directly |
| `RUNNING_GAME_DECK_CONFLICT` | See `conflicts` | Resolve each entry and retry with the same version |

Each entry in `conflicts` contains `startPosition`, `userId`, `deckId`, `reason`,
`startedCommanders`, and for `DECK_CHANGED` also `currentCommanders` and
`deckRevision`. Other `409` responses without a code are concurrency conflicts.

## Quick profiles

- Claiming a profile moves its seat and deck to the account and raises the version.
  If the account already has a seat in the same open game, the claim fails with
  `PROFILE_CLAIM_SAME_GAME`.
- Deleting a profile with a seat in an open game anonymizes it instead of removing
  it, as with saved games.
