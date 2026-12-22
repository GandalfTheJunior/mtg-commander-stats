package io.github.gandalfthejunior.mtgcommanderstats.game.api;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import io.github.gandalfthejunior.mtgcommanderstats.game.api.GameController.GameRequest;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.ManageGames.GameDetails;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.ManageRunningGames;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.ManageRunningGames.Outcome;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.ManageRunningGames.ResultInput;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.ManageRunningGames.RunningGameDetails;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.ManageRunningGames.SeatAssignment;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.GameResult;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.InvalidGameException;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.InvalidPlayedOnException;
import io.github.gandalfthejunior.mtgcommanderstats.security.UserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/groups/{groupId}/running-games")
public class RunningGameController {
    private static final String KEY_HEADER = "Idempotency-Key";

    private final ManageRunningGames games;

    public RunningGameController(ManageRunningGames games) {
        this.games = games;
    }

    @PostMapping
    public ResponseEntity<RunningGameDetails> start(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID groupId,
            @RequestHeader(name = KEY_HEADER, required = false) String key, @RequestBody StartRequest request) {
        return response(games.start(user.getId(), groupId, key(key), request.assignments(), request.timeZone()));
    }

    @GetMapping
    public List<RunningGameDetails> list(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID groupId) {
        return games.list(user.getId(), groupId);
    }

    @GetMapping("/{id}")
    public RunningGameDetails get(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID groupId,
            @PathVariable UUID id) {
        return games.get(user.getId(), groupId, id);
    }

    @PostMapping("/{id}/stop")
    public RunningGameDetails stop(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID groupId,
            @PathVariable UUID id, @RequestBody VersionRequest request) {
        return games.stop(user.getId(), groupId, id, version(request.version()));
    }

    @PostMapping("/{id}/resume")
    public RunningGameDetails resume(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID groupId,
            @PathVariable UUID id, @RequestBody VersionRequest request) {
        return games.resume(user.getId(), groupId, id, version(request.version()));
    }

    @PostMapping("/{id}/cancel")
    public RunningGameDetails cancel(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID groupId,
            @PathVariable UUID id, @RequestBody VersionRequest request) {
        return games.cancel(user.getId(), groupId, id, version(request.version()));
    }

    @PostMapping("/{id}/result")
    public ResponseEntity<GameDetails> complete(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID groupId,
            @PathVariable UUID id, @RequestHeader(name = KEY_HEADER, required = false) String key,
            @RequestBody ResultRequest request) {
        return response(games.complete(user.getId(), groupId, id, key(key), request.input()));
    }

    private static <T> ResponseEntity<T> response(Outcome<T> outcome) {
        return ResponseEntity.status(outcome.replayed() ? HttpStatus.OK : HttpStatus.CREATED).body(outcome.value());
    }

    private static UUID key(String value) {
        try {
            UUID key = GameController.uuid(value);
            if (key != null) {
                return key;
            }
        } catch (InvalidGameException ignored) {
            // Reported with a specific message below.
        }
        throw new InvalidRunningGameRequestException("Supply an Idempotency-Key header with a UUID.");
    }

    private static long version(JsonNode value) {
        if (value == null || !value.isIntegralNumber() || !value.canConvertToLong()) {
            throw new InvalidRunningGameRequestException("Supply the version of the running game you last read.");
        }
        return value.longValue();
    }

    public record StartRequest(List<SeatRequest> participants, JsonNode playedOnTimeZone) {
        List<SeatAssignment> assignments() {
            if (participants == null || participants.stream().anyMatch(seat -> seat == null)) {
                throw new InvalidGameException();
            }
            return participants.stream().map(seat -> new SeatAssignment(GameController.uuid(seat.userId()),
                    GameController.uuid(seat.deckId()), GameController.integer(seat.startPosition(), true))).toList();
        }

        String timeZone() {
            if (playedOnTimeZone == null || !playedOnTimeZone.isString()) {
                throw new InvalidPlayedOnException("PLAYED_ON_TIME_ZONE_INVALID");
            }
            return playedOnTimeZone.asText();
        }

        @JsonAnySetter
        public void rejectUnknownField(String field, Object value) {
            throw new InvalidGameException();
        }
    }

    public record SeatRequest(String userId, String deckId, JsonNode startPosition) {
        @JsonAnySetter
        public void rejectUnknownField(String field, Object value) {
            throw new InvalidGameException();
        }
    }

    public record VersionRequest(JsonNode version) {
        @JsonAnySetter
        public void rejectUnknownField(String field, Object value) {
            throw new InvalidRunningGameRequestException("Provide only the version.");
        }
    }

    /** {@code game} follows the contract for creating a game. */
    public record ResultRequest(JsonNode version, GameRequest game, JsonNode discardDuration,
            List<ConfirmedDeck> confirmedDecks) {
        ResultInput input() {
            if (game == null) {
                throw new InvalidGameException();
            }
            return new ResultInput(RunningGameController.version(version), game.assignments(),
                    GameResult.parse(game.result()), game.alternate(), game.playedOn() != null, game.playedOnDate(),
                    game.timeZone(), Boolean.TRUE.equals(GameController.bool(discardDuration, false)), confirmations());
        }

        private Map<UUID, String> confirmations() {
            Map<UUID, String> confirmed = new HashMap<>();
            for (ConfirmedDeck deck : confirmedDecks == null ? List.<ConfirmedDeck>of() : confirmedDecks) {
                UUID id = deck == null ? null : GameController.uuid(deck.deckId());
                if (id == null || deck.deckRevision() == null || confirmed.put(id, deck.deckRevision()) != null) {
                    throw new InvalidRunningGameRequestException(
                            "Confirm each changed deck once with its deckId and deckRevision.");
                }
            }
            return confirmed;
        }

        @JsonAnySetter
        public void rejectUnknownField(String field, Object value) {
            throw new InvalidGameException();
        }
    }

    public record ConfirmedDeck(String deckId, String deckRevision) {
        @JsonAnySetter
        public void rejectUnknownField(String field, Object value) {
            throw new InvalidGameException();
        }
    }
}
