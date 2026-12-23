package io.github.gandalfthejunior.mtgcommanderstats;

import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import io.github.gandalfthejunior.mtgcommanderstats.game.domain.GameParticipant;
import io.github.gandalfthejunior.mtgcommanderstats.group.domain.GroupRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Import(RunningGamesTest.ClockConfiguration.class)
class RunningGamesTest extends GameTestSupport {
    // 23:30 on 16 November in Berlin.
    private static final Instant START = Instant.parse("2026-11-16T22:30:00Z");

    @Autowired
    private TestClock clock;

    static class TestClock extends Clock {
        private volatile Instant now = START;

        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return Clock.fixed(now, zone);
        }
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class ClockConfiguration {
        @Bean
        TestClock runningGameClock() {
            return new TestClock();
        }
    }

    @BeforeEach
    void resetClock() {
        clock.now = START;
    }

    @Test
    void startStopAndSaveWritesOneMeasuredGameOnTheStartDate() throws Exception {
        Fixture f = fixture();
        JsonNode started = start(f);
        assertThat(started.get("state").asText()).isEqualTo("RUNNING");
        assertThat(started.get("version").asLong()).isEqualTo(1);
        assertThat(started.get("startedAt").asText()).isEqualTo("2026-11-16T22:30:00Z");
        assertThat(started.get("measuredUntil").asText()).isEqualTo("2026-11-17T10:30:00Z");
        assertThat(started.get("expiresAt").asText()).isEqualTo("2026-11-23T22:30:00Z");
        assertThat(started.get("startedOn").asText()).isEqualTo("2026-11-16");
        assertThat(started.get("endedAt").isNull()).isTrue();
        JsonNode seat = started.get("participants").get(0);
        assertThat(seat.get("userId").asText()).isEqualTo(f.creator().id().toString());
        assertThat(seat.get("startPosition").asInt()).isEqualTo(1);
        assertThat(seat.get("deck").get("id").asText()).isEqualTo(f.creatorDeck().toString());
        assertThat(seat.get("startedCommanders").get(0).asText()).isEqualTo("Krenko");
        // A running game is neither a game nor a first use.
        assertThat(games.count()).isZero();
        assertThat(decks.findAll()).noneMatch(deck -> deck.isEverUsed());
        assertThat(expect(f.owner(), "GET", "/api/groups/" + f.groupId() + "/statistics", "", 200).get("players").size()).isZero();

        pass(Duration.ofMinutes(85));
        JsonNode stopped = operate(f.creator(), f, started, "stop", 200);
        assertThat(stopped.get("state").asText()).isEqualTo("AWAITING_RESULT");
        assertThat(stopped.get("durationMillis").asLong()).isEqualTo(Duration.ofMinutes(85).toMillis());
        // Time spent entering the result does not count, and it is already the next day.
        pass(Duration.ofMinutes(5));
        JsonNode saved = save(f, stopped, UUID.randomUUID(), result(f, stopped), 201);
        assertThat(saved.get("durationMillis").asLong()).isEqualTo(Duration.ofMinutes(85).toMillis());
        assertThat(saved.get("playedOn").asText()).isEqualTo("2026-11-16");
        assertThat(saved.get("creatorId").asText()).isEqualTo(f.creator().id().toString());
        assertThat(Instant.parse(saved.get("recordedAt").asText())).isAfter(Instant.now().minusSeconds(60));
        assertThat(games.count()).isEqualTo(1);
        assertThat(decks.findById(f.creatorDeck()).orElseThrow().isEverUsed()).isTrue();
        assertThat(decks.findById(f.memberDeck()).orElseThrow().isEverUsed()).isTrue();
        assertThat(list(f)).isEmpty();
        JsonNode completed = get(f, started);
        assertThat(completed.get("state").asText()).isEqualTo("COMPLETED");
        assertThat(completed.get("gameId")).isEqualTo(saved.get("id"));

        // The new creator, owner and admin rules for saved games apply, and edits keep the duration.
        String path = f.path() + "/" + id(saved);
        JsonNode edited = expect(f.owner(), "PUT", path, body(assignments(f), "DRAW", null), 200);
        assertThat(edited.get("durationMillis")).isEqualTo(saved.get("durationMillis"));
        assertThat(expect(f.member(), "GET", path, "", 200).get("durationMillis")).isEqualTo(saved.get("durationMillis"));
        expect(f.owner(), "DELETE", path, "", 204);
        JsonNode afterDeletion = get(f, started);
        assertThat(afterDeletion.get("state").asText()).isEqualTo("COMPLETED");
        assertThat(afterDeletion.get("gameId").isNull()).isTrue();
        assertThat(operate(f.creator(), f, afterDeletion, "resume", 409).get("code").asText()).isEqualTo("RUNNING_GAME_CLOSED");
        assertThat(list(f)).isEmpty();
    }

    @Test
    void statisticsCountOnlySavedMeasurementsAcrossAClockChange() throws Exception {
        Fixture f = fixture();
        // Berlin turns its clocks back from 03:00 to 02:00 at 01:00 UTC: 01:30 to 02:30 local time are two hours.
        clock.now = Instant.parse("2026-10-24T23:30:00Z");
        JsonNode saved = start(f);
        pass(Duration.ofHours(2));
        saved = operate(f.creator(), f, saved, "stop", 200);
        // The result is entered on a later day.
        pass(Duration.ofDays(2));
        assertThat(duration(f).get("games").asLong()).isZero();
        save(f, saved, UUID.randomUUID(), result(f, saved), 201);
        JsonNode discarded = stopped(f);
        save(f, discarded, UUID.randomUUID(), result(f, discarded).put("discardDuration", true), 201);
        operate(f.creator(), f, stopped(f), "cancel", 200);
        stopped(f);
        pass(Duration.ofDays(8));
        start(f);
        JsonNode duration = duration(f);
        assertThat(duration.get("games").asLong()).isEqualTo(2);
        assertThat(duration.get("measuredGames").asLong()).isEqualTo(1);
        assertThat(duration.get("medianMillis").asLong()).isEqualTo(Duration.ofHours(2).toMillis());
        assertThat(duration.get("averageMillis").asLong()).isEqualTo(Duration.ofHours(2).toMillis());
    }

    private JsonNode duration(Fixture f) throws Exception {
        return expect(f.owner(), "GET", "/api/groups/" + f.groupId() + "/statistics", "", 200).get("duration");
    }

    @Test
    void ordinaryGamesHaveAnUnknownDuration() throws Exception {
        Fixture f = fixture();
        JsonNode saved = expect(f.creator(), "POST", f.path(), body(f), 201);
        assertThat(saved.has("durationMillis")).isTrue();
        assertThat(saved.get("durationMillis").isNull()).isTrue();
        ObjectNode supplied = ((ObjectNode) json.readTree(body(f))).put("durationMillis", 1);
        expect(f.creator(), "POST", f.path(), supplied.toString(), 400);
    }

    @Test
    void resumeKeepsTheStartAndTheTwelveHourLimitDecidesTheMeasurement() throws Exception {
        Fixture f = fixture();
        JsonNode game = start(f);
        pass(Duration.ofHours(1));
        game = operate(f.creator(), f, game, "stop", 200);
        assertThat(operate(f.creator(), f, game, "stop", 409).get("code").asText()).isEqualTo("RUNNING_GAME_STATE");
        game = operate(f.creator(), f, game, "resume", 200);
        assertThat(game.get("state").asText()).isEqualTo("RUNNING");
        assertThat(game.get("endedAt").isNull()).isTrue();
        assertThat(game.get("startedAt").asText()).isEqualTo("2026-11-16T22:30:00Z");
        assertThat(operate(f.creator(), f, game, "resume", 409).get("code").asText()).isEqualTo("RUNNING_GAME_STATE");
        // A running game has no end yet, so its result cannot be saved.
        assertThat(save(f, game, UUID.randomUUID(), result(f, game), 409).get("code").asText()).isEqualTo("RUNNING_GAME_STATE");
        clock.now = START.plus(Duration.ofHours(12));
        game = operate(f.creator(), f, game, "stop", 200);
        assertThat(game.get("durationMillis").asLong()).isEqualTo(Duration.ofHours(12).toMillis());
        game = operate(f.creator(), f, game, "resume", 200);
        pass(Duration.ofMillis(1));
        game = operate(f.creator(), f, game, "stop", 200);
        assertThat(game.get("durationMillis").isNull()).isTrue();
        JsonNode saved = save(f, game, UUID.randomUUID(), result(f, game), 201);
        assertThat(saved.get("durationMillis").isNull()).isTrue();
    }

    @Test
    void aMeasurementCanBeDiscardedAndPlayedOnFollowsTheExistingContract() throws Exception {
        Fixture f = fixture();
        JsonNode first = stopped(f);
        ObjectNode discarded = result(f, first).put("discardDuration", true);
        assertThat(save(f, first, UUID.randomUUID(), discarded, 201).get("durationMillis").isNull()).isTrue();

        JsonNode second = stopped(f);
        ObjectNode future = result(f, second);
        ((ObjectNode) future.get("game")).put("playedOn", "2026-11-18").put("playedOnTimeZone", "Europe/Berlin");
        assertThat(save(f, second, UUID.randomUUID(), future, 400).get("code").asText()).isEqualTo("PLAYED_ON_FUTURE");
        ObjectNode unknown = result(f, second);
        ((ObjectNode) unknown.get("game")).putNull("playedOn");
        assertThat(save(f, second, UUID.randomUUID(), unknown, 201).get("playedOn").isNull()).isTrue();
    }

    @Test
    void anUnsavedGameExpiresAfterSevenDaysWithoutAnyCleanupRun() throws Exception {
        Fixture f = fixture();
        JsonNode kept = stopped(f);
        JsonNode lost = stopped(f, f.owner(), f.ownerDeck());
        clock.now = START.plus(Duration.ofDays(7));
        assertThat(save(f, kept, UUID.randomUUID(), result(f, kept), 201).get("durationMillis").asLong()).isEqualTo(3_600_000);
        clock.now = Instant.parse(lost.get("expiresAt").asText()).plusMillis(1);
        // The write is refused before any read could have stored the expiry.
        assertThat(jdbc.queryForObject("SELECT state FROM running_games WHERE id = ?", String.class, id(lost))).isEqualTo("AWAITING_RESULT");
        for (String action : List.of("resume", "cancel")) {
            JsonNode problem = operate(f.owner(), f, lost, action, 409);
            assertThat(problem.get("code").asText()).isEqualTo("RUNNING_GAME_CLOSED");
            assertThat(problem.get("state").asText()).isEqualTo("EXPIRED");
        }
        expectConflict(f.owner(), f, lost, "RUNNING_GAME_CLOSED");
        assertThat(list(f)).isEmpty();
        assertThat(get(f, lost).get("state").asText()).isEqualTo("EXPIRED");
        assertThat(get(f, lost).get("participants").size()).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM running_game_seats", Long.class)).isZero();
        assertThat(games.count()).isEqualTo(1);
        assertThat(decks.findById(f.ownerDeck()).orElseThrow().isEverUsed()).isFalse();
    }

    @Test
    void onlyTheStarterOperatesAndOnlyMembersRead() throws Exception {
        Fixture f = fixture();
        groupService.changeRole(f.owner().id(), f.groupId(), f.member().id(), GroupRole.ADMIN);
        JsonNode game = start(f);
        String path = path(f) + "/" + id(game);
        for (Actor actor : List.of(f.owner(), f.member(), f.creator())) {
            assertThat(expect(actor, "GET", path, "", 200)).isEqualTo(game);
            assertThat(expect(actor, "GET", path(f), "", 200).size()).isEqualTo(1);
        }
        Actor noCsrf = new Actor(f.creator().cookie(), null, f.creator().id());
        for (Actor actor : List.of(f.owner(), f.member(), f.outsider(), noCsrf)) {
            for (String action : List.of("stop", "resume", "cancel")) {
                operate(actor, f, game, action, 403);
            }
            expect(actor, "POST", path + "/result", result(f, game).toString(), UUID.randomUUID(), 403);
        }
        expect(noCsrf, "POST", path(f), lineup(f), UUID.randomUUID(), 403);
        expect(f.outsider(), "POST", path(f), lineup(f), UUID.randomUUID(), 403);
        expect(f.outsider(), "GET", path(f), "", 403);
        expect(f.outsider(), "GET", path, "", 403);
        expect(null, "GET", path(f), "", 401);
        UUID other = groupService.create(f.creator().id(), "Other pod").id();
        String foreign = "/api/groups/" + other + "/running-games";
        expect(f.creator(), "GET", foreign + "/" + id(game), "", 404);
        expect(f.creator(), "POST", foreign + "/" + id(game) + "/stop", version(game), 404);
        assertThat(expect(f.creator(), "GET", foreign, "", 200).size()).isZero();
        assertThat(get(f, game)).isEqualTo(game);
    }

    @ParameterizedTest
    @ValueSource(strings = {"leave", "remove"})
    void aStarterWhoLosesTheMembershipCancelsOnlyTheirRunningGames(String departure) throws Exception {
        Fixture f = fixture();
        JsonNode own = start(f);
        JsonNode other = start(f, f.member(), f.ownerDeck());
        if (departure.equals("leave")) {
            groupService.leave(f.creator().id(), f.groupId());
        } else {
            groupService.removeMember(f.owner().id(), f.groupId(), f.creator().id());
        }
        expect(f.creator(), "GET", path(f), "", 403);
        assertThat(get(f, own).get("state").asText()).isEqualTo("CANCELLED");
        assertThat(list(f)).extracting(this::id).containsExactly(id(other));
        groupService.join(f.creator().id(), groupService.createInvitation(f.owner().id(), f.groupId()).code());
        assertThat(operate(f.creator(), f, own, "stop", 409).get("state").asText()).isEqualTo("CANCELLED");
    }

    @ParameterizedTest
    @ValueSource(strings = {"leave", "remove"})
    void anOverdueGameStaysExpiredWhenTheStarterDepartsBeforeAnyRead(String departure) throws Exception {
        Fixture f = fixture();
        JsonNode running = start(f);
        JsonNode awaiting = stopped(f);
        clock.now = Instant.parse(running.get("expiresAt").asText()).plusMillis(1);
        JsonNode open = start(f);
        // The second game started at the same time as the first, so both are overdue.
        assertThat(awaiting.get("expiresAt")).isEqualTo(running.get("expiresAt"));
        if (departure.equals("leave")) {
            groupService.leave(f.creator().id(), f.groupId());
        } else {
            groupService.removeMember(f.owner().id(), f.groupId(), f.creator().id());
        }
        assertThat(get(f, running).get("state").asText()).isEqualTo("EXPIRED");
        assertThat(get(f, awaiting).get("state").asText()).isEqualTo("EXPIRED");
        assertThat(get(f, open).get("state").asText()).isEqualTo("CANCELLED");
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void aStartRetryForAnOverdueGameMatchesALaterRead(boolean stopped) throws Exception {
        Fixture f = fixture();
        UUID key = UUID.randomUUID();
        JsonNode started = expect(f.creator(), "POST", path(f), lineup(f), key, 201);
        if (stopped) {
            operate(f.creator(), f, started, "stop", 200);
        }
        clock.now = START.plus(Duration.ofDays(7)).plusMillis(1);
        JsonNode replayed = expect(f.creator(), "POST", path(f), lineup(f), key, 200);
        assertThat(replayed.get("id")).isEqualTo(started.get("id"));
        assertThat(replayed.get("state").asText()).isEqualTo("EXPIRED");
        assertThat(replayed.get("participants").size()).isZero();
        assertThat(get(f, started)).isEqualTo(replayed);
        assertThat(expect(f.creator(), "POST", path(f), lineup(f), key, 200)).isEqualTo(replayed);
    }

    @Test
    void startValidatesTheLineupAndRetriesNeverCreateASecondGame() throws Exception {
        Fixture f = fixture();
        UUID key = UUID.randomUUID();
        for (String invalid : List.of(
                lineup(List.of(assignment(f.creator().id(), f.creatorDeck()))),
                lineup(List.of(assignment(f.creator().id(), f.creatorDeck()), assignment(f.creator().id(), f.creatorDeck()))),
                lineup(List.of(assignment(f.creator().id(), f.creatorDeck()), assignment(f.member().id(), f.ownerDeck()))),
                lineup(List.of(assignment(f.creator().id(), f.creatorDeck()), assignment(f.outsider().id(), f.outsiderDeck()))),
                lineup(f).replace("\"startPosition\":2", "\"startPosition\":3"),
                lineup(f).replace("\"startPosition\":2", "\"startPosition\":1"),
                lineup(f).replace("Europe/Berlin", "+02:00"),
                lineup(f).replace("\"playedOnTimeZone\":\"Europe/Berlin\"", "\"result\":\"WIN\""))) {
            expect(f.creator(), "POST", path(f), invalid, key, 400);
        }
        deckService.archive(f.member().id(), f.memberDeck());
        expect(f.creator(), "POST", path(f), lineup(f), key, 400);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM running_games", Long.class)).isZero();
        expect(f.creator(), "POST", path(f), lineup(f), 400);
        expect(f.creator(), "POST", path(f), lineup(f), "not-a-uuid", 400);

        String valid = lineup(List.of(assignment(f.creator().id(), f.creatorDeck()), assignment(f.owner().id(), f.ownerDeck())));
        List<Integer> statuses = together(() -> send(f.creator(), "POST", path(f), valid, key.toString()).statusCode(),
                () -> send(f.creator(), "POST", path(f), valid, key.toString()).statusCode());
        assertThat(statuses).containsExactlyInAnyOrder(201, 200);
        // Other games at the same time are allowed, and the key belongs to its starter.
        expect(f.creator(), "POST", path(f), valid, UUID.randomUUID(), 201);
        expect(f.owner(), "POST", path(f), valid, key, 201);
        assertThat(list(f)).hasSize(3);
        JsonNode cancelled = operate(f.creator(), f, expect(f.creator(), "POST", path(f), valid, key, 200), "cancel", 200);
        assertThat(expect(f.creator(), "POST", path(f), valid, key, 200)).isEqualTo(cancelled);
        assertThat(cancelled.get("state").asText()).isEqualTo("CANCELLED");
        assertThat(list(f)).hasSize(2);
        assertThat(games.count()).isZero();
        assertThat(decks.findAll()).noneMatch(deck -> deck.isEverUsed());
    }

    @Test
    void staleVersionsAndASecondDeviceCannotOverwrite() throws Exception {
        Fixture f = fixture();
        JsonNode started = start(f);
        List<Integer> stops = together(() -> send(f.creator(), "POST", path(f) + "/" + id(started) + "/stop", version(started)).statusCode(),
                () -> send(f.creator(), "POST", path(f) + "/" + id(started) + "/cancel", version(started)).statusCode());
        assertThat(stops).containsExactlyInAnyOrder(200, 409);

        JsonNode stopped = stopped(f);
        ObjectNode stale = result(f, stopped).put("version", 1);
        assertThat(save(f, stopped, UUID.randomUUID(), stale, 409).get("code").asText()).isEqualTo("RUNNING_GAME_STALE");
        for (String version : List.of("null", "\"2\"", "1.5")) {
            ObjectNode invalid = result(f, stopped);
            invalid.set("version", json.readTree(version));
            save(f, stopped, UUID.randomUUID(), invalid, 400);
        }
        // Two devices submit different keys: one saves, the other learns that the game is complete.
        String target = path(f) + "/" + id(stopped) + "/result";
        String payload = result(f, stopped).toString();
        assertThat(together(() -> send(f.creator(), "POST", target, payload, UUID.randomUUID().toString()).statusCode(),
                () -> send(f.creator(), "POST", target, payload, UUID.randomUUID().toString()).statusCode()))
                .containsExactlyInAnyOrder(201, 409);
        assertThat(games.count()).isEqualTo(1);
    }

    @Test
    void repeatedAndConcurrentResultRetriesReturnTheSameGame() throws Exception {
        Fixture f = fixture();
        JsonNode stopped = stopped(f);
        UUID key = UUID.randomUUID();
        String target = path(f) + "/" + id(stopped) + "/result";
        String payload = result(f, stopped).toString();
        expect(f.creator(), "POST", target, payload, 400);
        List<HttpResponse<String>> responses = together(() -> send(f.creator(), "POST", target, payload, key.toString()),
                () -> send(f.creator(), "POST", target, payload, key.toString()));
        assertThat(responses).extracting(HttpResponse::statusCode).containsExactlyInAnyOrder(201, 200);
        assertThat(json.readTree(responses.get(0).body())).isEqualTo(json.readTree(responses.get(1).body()));
        clock.now = START.plus(Duration.ofDays(8));
        JsonNode saved = expect(f.creator(), "POST", target, payload, key, 200);
        assertThat(games.count()).isEqualTo(1);
        // A deleted game is not written again by a late retry.
        expect(f.creator(), "DELETE", f.path() + "/" + id(saved), "", 204);
        assertThat(expect(f.creator(), "POST", target, payload, key, 409).get("state").asText()).isEqualTo("COMPLETED");
        assertThat(games.count()).isZero();
    }

    @Test
    void invalidResultsAndForeignLineupsLeaveTheRunningGameUsable() throws Exception {
        Fixture f = fixture();
        JsonNode stopped = stopped(f);
        ObjectNode twoWinners = result(f, stopped);
        ((ObjectNode) twoWinners.get("game").get("participants").get(1)).put("placement", 1);
        ObjectNode otherPlayer = result(stopped, List.of(assignment(f.creator().id(), f.creatorDeck()),
                assignment(f.owner().id(), f.ownerDeck())), f.creator().id());
        ObjectNode swappedSeats = result(stopped, assignments(f).reversed(), f.creator().id());
        for (ObjectNode invalid : List.of(twoWinners, otherPlayer, swappedSeats, result(f, stopped).put("typo", 1),
                result(f, stopped).put("discardDuration", "yes"), result(f, stopped).without("game"))) {
            save(f, stopped, UUID.randomUUID(), invalid, 400);
        }
        assertThat(get(f, stopped)).isEqualTo(stopped);
        assertThat(games.count()).isZero();
        assertThat(decks.findAll()).noneMatch(deck -> deck.isEverUsed());
        save(f, stopped, UUID.randomUUID(), result(f, stopped), 201);
    }

    @Test
    void aFailedCommitKeepsTheRunningGameAndUnusedDecks() throws Exception {
        Fixture f = fixture();
        JsonNode stopped = stopped(f);
        jdbc.execute("""
                CREATE FUNCTION reject_completion() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN RAISE EXCEPTION 'rejected' USING ERRCODE = '23514'; END $$
                """);
        jdbc.execute("CREATE CONSTRAINT TRIGGER reject_completion AFTER UPDATE ON running_games DEFERRABLE INITIALLY DEFERRED"
                + " FOR EACH ROW EXECUTE FUNCTION reject_completion()");
        try {
            save(f, stopped, UUID.randomUUID(), result(f, stopped), 409);
        } finally {
            jdbc.execute("DROP FUNCTION reject_completion() CASCADE");
        }
        assertThat(games.count()).isZero();
        assertThat(decks.findAll()).noneMatch(deck -> deck.isEverUsed());
        assertThat(get(f, stopped)).isEqualTo(stopped);
        save(f, stopped, UUID.randomUUID(), result(f, stopped), 201);
    }

    @Test
    void archivedDecksAndDepartedPlayersFromTheStartStayValid() throws Exception {
        Fixture f = fixture();
        JsonNode stopped = stopped(f);
        deckService.archive(f.creator().id(), f.creatorDeck());
        groupService.leave(f.member().id(), f.groupId());
        assertThat(get(f, stopped).get("participants").size()).isEqualTo(2);
        JsonNode saved = save(f, stopped, UUID.randomUUID(), result(f, stopped), 201);
        assertThat(saved.get("participants").size()).isEqualTo(2);
        // The exception is limited to the running game.
        expect(f.creator(), "POST", f.path(), body(f), 400);
    }

    @Test
    void aChangedDeckNeedsConfirmationOfExactlyTheCurrentCommander() throws Exception {
        Fixture f = fixture();
        JsonNode stopped = stopped(f);
        change(f, "Atraxa");
        JsonNode conflict = deckConflict(f, stopped, result(f, stopped), "DECK_CHANGED");
        assertThat(conflict.get("startPosition").asInt()).isEqualTo(2);
        assertThat(conflict.get("userId").asText()).isEqualTo(f.member().id().toString());
        assertThat(conflict.get("startedCommanders").get(0).asText()).isEqualTo("Krenko");
        assertThat(conflict.get("currentCommanders").get(0).asText()).isEqualTo("Atraxa");
        ObjectNode confirmed = confirm(result(f, stopped), f.memberDeck(), conflict.get("deckRevision").asText());
        // Another change after the confirmation needs a new one.
        change(f, "Tymna");
        JsonNode second = deckConflict(f, stopped, confirmed, "DECK_CHANGED");
        assertThat(second.get("currentCommanders").get(0).asText()).isEqualTo("Tymna");
        assertThat(get(f, stopped).get("version")).isEqualTo(stopped.get("version"));
        save(f, stopped, UUID.randomUUID(), confirm(result(f, stopped), f.memberDeck(), second.get("deckRevision").asText()), 201);
        assertThat(decks.findById(f.memberDeck()).orElseThrow().isEverUsed()).isTrue();

        // Renaming a deck or restoring its original Commander needs no confirmation.
        UUID deck = deck(f.member());
        JsonNode next = stopped(f, f.member().id(), deck);
        expect(f.member(), "PUT", "/api/decks/" + deck, deckBody("Other", "Atraxa", List.of("G")), 200);
        expect(f.member(), "PUT", "/api/decks/" + deck, deckBody("Renamed", "Krenko", List.of("R")), 200);
        save(f, next, UUID.randomUUID(), result(next, List.of(assignment(f.creator().id(), f.creatorDeck()),
                assignment(f.member().id(), deck)), f.creator().id()), 201);
    }

    @Test
    void aDeletedDeckMustBeReplacedByAnEligibleDeckOfTheSamePlayer() throws Exception {
        Fixture f = fixture();
        JsonNode stopped = stopped(f);
        expect(f.member(), "DELETE", "/api/decks/" + f.memberDeck(), "", 204);
        JsonNode seat = get(f, stopped).get("participants").get(1);
        assertThat(seat.get("deckId").isNull()).isTrue();
        assertThat(seat.get("deck").isNull()).isTrue();
        assertThat(seat.get("startedCommanders").get(0).asText()).isEqualTo("Krenko");
        deckConflict(f, stopped, result(f, stopped), "DECK_DELETED");
        UUID archived = deck(f.member());
        deckService.archive(f.member().id(), archived);
        for (UUID ineligible : List.of(f.ownerDeck(), archived)) {
            deckConflict(f, stopped, withMemberDeck(f, stopped, ineligible), "DECK_NOT_ELIGIBLE");
        }
        UUID replacement = deck(f.member());
        JsonNode saved = save(f, stopped, UUID.randomUUID(), withMemberDeck(f, stopped, replacement), 201);
        assertThat(saved.get("participants").toString()).contains(replacement.toString());
        assertThat(decks.findById(replacement).orElseThrow().isEverUsed()).isTrue();
        assertThat(decks.findById(f.ownerDeck()).orElseThrow().isEverUsed()).isFalse();
    }

    @Test
    void aReplacementForADepartedPlayerFollowsTheCurrentRules() throws Exception {
        Fixture f = fixture();
        JsonNode stopped = stopped(f);
        UUID replacement = deck(f.member());
        groupService.leave(f.member().id(), f.groupId());
        deckConflict(f, stopped, withMemberDeck(f, stopped, replacement), "DECK_NOT_ELIGIBLE");
        save(f, stopped, UUID.randomUUID(), result(f, stopped), 201);
    }

    @Test
    void aClaimedQuickProfileKeepsItsSeat() throws Exception {
        Fixture f = fixture();
        UUID profile = profile(f);
        UUID deck = profileDeck(f, profile);
        JsonNode stopped = stopped(f, profile, deck);
        JsonNode withAccount = start(f, f.creator(), List.of(assignment(profile, deck), assignment(f.member().id(), f.memberDeck())));
        String code = invite(f, profile);
        JsonNode conflict = claim(f.member(), code, 409);
        assertThat(conflict.get("code").asText()).isEqualTo("PROFILE_CLAIM_SAME_GAME");
        assertThat(get(f, stopped)).isEqualTo(stopped);
        operate(f.creator(), f, withAccount, "cancel", 200);
        claim(f.member(), code, 204);
        JsonNode moved = get(f, stopped);
        assertThat(moved.get("participants").get(1).get("userId").asText()).isEqualTo(f.member().id().toString());
        assertThat(moved.get("participants").get(1).get("deckId").asText()).isEqualTo(deck.toString());
        // Clients that still show the profile must reload.
        assertThat(save(f, stopped, UUID.randomUUID(), result(stopped, List.of(assignment(f.creator().id(), f.creatorDeck()),
                assignment(profile, deck)), f.creator().id()), 409).get("code").asText()).isEqualTo("RUNNING_GAME_STALE");
        save(f, moved, UUID.randomUUID(), result(moved, List.of(assignment(f.creator().id(), f.creatorDeck()),
                assignment(f.member().id(), deck)), f.creator().id()), 201);
    }

    @Test
    void anExpiredGameNeitherBlocksAClaimNorKeepsADeletedProfile() throws Exception {
        Fixture f = fixture();
        UUID claimed = profile(f);
        UUID claimedDeck = profileDeck(f, claimed);
        start(f, f.creator(), List.of(assignment(claimed, claimedDeck), assignment(f.member().id(), f.memberDeck())));
        UUID deleted = profile(f);
        UUID deletedDeck = profileDeck(f, deleted);
        start(f, f.creator(), List.of(assignment(deleted, deletedDeck), assignment(f.member().id(), f.memberDeck())));
        clock.now = START.plus(Duration.ofDays(8));
        expect(f.owner(), "DELETE", "/api/groups/" + f.groupId() + "/quick-profiles/" + deleted, "", 204);
        assertThat(users.findById(deleted)).isEmpty();
        assertThat(decks.findById(deletedDeck)).isEmpty();
        claim(f.member(), invite(f, claimed), 204);
        assertThat(decks.findById(claimedDeck).orElseThrow().getOwnerId()).isEqualTo(f.member().id());
        assertThat(jdbc.queryForList("SELECT DISTINCT state FROM running_games", String.class)).containsExactly("EXPIRED");
    }

    @Test
    void aDeletedQuickProfileStaysAnonymizedInTheRunningAndSavedGame() throws Exception {
        Fixture f = fixture();
        UUID profile = profile(f);
        UUID deck = profileDeck(f, profile);
        JsonNode stopped = stopped(f, profile, deck);
        expect(f.owner(), "DELETE", "/api/groups/" + f.groupId() + "/quick-profiles/" + profile, "", 204);
        JsonNode seat = get(f, stopped).get("participants").get(1);
        assertThat(seat.get("deleted").asBoolean()).isTrue();
        assertThat(seat.get("username").asText()).isEqualTo("Deleted profile");
        assertThat(seat.get("deck").get("id").asText()).isEqualTo(deck.toString());
        JsonNode saved = save(f, stopped, UUID.randomUUID(), result(stopped, List.of(assignment(f.creator().id(), f.creatorDeck()),
                assignment(profile, deck)), f.creator().id()), 201);
        assertThat(saved.get("participants").toString()).contains(profile.toString(), "Deleted profile");
    }

    @Test
    void theDatabaseRejectsInconsistentRunningGames() throws Exception {
        Fixture f = fixture();
        JsonNode game = start(f);
        for (String invalid : List.of("state = 'PAUSED'", "state = 'AWAITING_RESULT'", "state = 'COMPLETED'", "version = 0",
                "ended_at = started_at", "result_key = id")) {
            assertThatThrownBy(() -> jdbc.update("UPDATE running_games SET " + invalid + " WHERE id = ?", id(game)))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
        for (String invalid : List.of("start_position = 7", "start_position = 1", "deck_id = '" + f.ownerDeck() + "'")) {
            assertThatThrownBy(() -> jdbc.update("UPDATE running_game_seats SET " + invalid + " WHERE user_id = ?", f.member().id()))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
        UUID profile = profile(f);
        assertThatThrownBy(() -> jdbc.update("UPDATE running_games SET starter_id = ?", profile))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThat(get(f, game)).isEqualTo(game);
    }

    private void pass(Duration duration) {
        clock.now = clock.now.plus(duration);
    }

    private String path(Fixture f) {
        return "/api/groups/" + f.groupId() + "/running-games";
    }

    private String lineup(Fixture f) {
        return lineup(assignments(f));
    }

    private String lineup(List<GameParticipant> players) {
        List<Map<String, Object>> seats = new ArrayList<>();
        for (GameParticipant player : players) {
            seats.add(Map.of("userId", player.getUserId(), "deckId", player.getDeckId(), "startPosition", seats.size() + 1));
        }
        return json.writeValueAsString(Map.of("participants", seats, "playedOnTimeZone", "Europe/Berlin"));
    }

    private JsonNode start(Fixture f) throws Exception {
        return start(f, f.creator(), assignments(f));
    }

    /** Started by an actor who plays the given own or the owner's deck against the creator. */
    private JsonNode start(Fixture f, Actor starter, UUID opponentDeck) throws Exception {
        UUID opponent = decks.findById(opponentDeck).orElseThrow().getOwnerId();
        return start(f, starter, List.of(assignment(f.creator().id(), f.creatorDeck()), assignment(opponent, opponentDeck)));
    }

    private JsonNode start(Fixture f, Actor starter, List<GameParticipant> players) throws Exception {
        return expect(starter, "POST", path(f), lineup(players), UUID.randomUUID(), 201);
    }

    private JsonNode stopped(Fixture f) throws Exception {
        return stopped(f, f.member().id(), f.memberDeck());
    }

    private JsonNode stopped(Fixture f, UUID opponent, UUID opponentDeck) throws Exception {
        JsonNode game = start(f, f.creator(), List.of(assignment(f.creator().id(), f.creatorDeck()), assignment(opponent, opponentDeck)));
        pass(Duration.ofHours(1));
        return operate(f.creator(), f, game, "stop", 200);
    }

    private JsonNode stopped(Fixture f, Actor starter, UUID opponentDeck) throws Exception {
        JsonNode game = start(f, starter, opponentDeck);
        pass(Duration.ofHours(1));
        return operate(starter, f, game, "stop", 200);
    }

    private JsonNode get(Fixture f, JsonNode game) throws Exception {
        return expect(f.owner(), "GET", path(f) + "/" + id(game), "", 200);
    }

    private List<JsonNode> list(Fixture f) throws Exception {
        return expect(f.owner(), "GET", path(f), "", 200).valueStream().toList();
    }

    private String version(JsonNode game) {
        return "{\"version\":" + game.get("version").asLong() + "}";
    }

    private JsonNode operate(Actor actor, Fixture f, JsonNode game, String action, int status) throws Exception {
        return expect(actor, "POST", path(f) + "/" + id(game) + "/" + action, version(game), status);
    }

    private ObjectNode result(Fixture f, JsonNode game) {
        return result(game, assignments(f), f.creator().id());
    }

    private ObjectNode result(JsonNode game, List<GameParticipant> players, UUID winner) {
        ObjectNode request = json.createObjectNode().put("version", game.get("version").asLong());
        request.set("game", json.readTree(body(players, "WIN", winner)));
        return request;
    }

    private ObjectNode withMemberDeck(Fixture f, JsonNode game, UUID deck) {
        return result(game, List.of(assignment(f.creator().id(), f.creatorDeck()), assignment(f.member().id(), deck)), f.creator().id());
    }

    private ObjectNode confirm(ObjectNode request, UUID deck, String revision) {
        request.set("confirmedDecks", json.valueToTree(List.of(Map.of("deckId", deck, "deckRevision", revision))));
        return request;
    }

    private JsonNode save(Fixture f, JsonNode game, UUID key, ObjectNode request, int status) throws Exception {
        return expect(f.creator(), "POST", path(f) + "/" + id(game) + "/result", request.toString(), key, status);
    }

    private void expectConflict(Actor starter, Fixture f, JsonNode game, String code) throws Exception {
        assertThat(expect(starter, "POST", path(f) + "/" + id(game) + "/result", result(f, game).toString(),
                UUID.randomUUID(), 409).get("code").asText()).isEqualTo(code);
    }

    private JsonNode deckConflict(Fixture f, JsonNode game, ObjectNode request, String reason) throws Exception {
        JsonNode problem = save(f, game, UUID.randomUUID(), request, 409);
        assertThat(problem.get("code").asText()).isEqualTo("RUNNING_GAME_DECK_CONFLICT");
        assertThat(problem.get("conflicts").size()).isEqualTo(1);
        assertThat(problem.get("conflicts").get(0).get("reason").asText()).isEqualTo(reason);
        assertThat(games.count()).isZero();
        return problem.get("conflicts").get(0);
    }

    private void change(Fixture f, String commander) throws Exception {
        expect(f.member(), "PUT", "/api/decks/" + f.memberDeck(), deckBody("Changed", commander, List.of("R")), 200);
    }

    private UUID profile(Fixture f) throws Exception {
        return UUID.fromString(expect(f.owner(), "POST", "/api/groups/" + f.groupId() + "/quick-profiles", "", 201).get("userId").asText());
    }

    private UUID profileDeck(Fixture f, UUID profile) throws Exception {
        return id(expect(f.owner(), "POST", "/api/groups/" + f.groupId() + "/quick-profiles/" + profile + "/decks",
                deckBody("Profile deck", "Krenko", List.of("R")), 201));
    }

    private String invite(Fixture f, UUID profile) throws Exception {
        return expect(f.owner(), "POST", "/api/groups/" + f.groupId() + "/quick-profiles/" + profile + "/invitation", "", 201)
                .get("code").asText();
    }

    private JsonNode claim(Actor actor, String code, int status) throws Exception {
        return expect(actor, "POST", "/api/profile-invitations/" + code + "/accept",
                json.writeValueAsString(Map.of("expectedAccountId", actor.id())), status);
    }

    private JsonNode expect(Actor actor, String method, String path, String body, Object key, int status) throws Exception {
        HttpResponse<String> response = send(actor, method, path, body, key.toString());
        assertThat(response.statusCode()).as("%s %s: %s", method, path, response.body()).isEqualTo(status);
        return response.body().isEmpty() ? null : json.readTree(response.body());
    }

    private <T> List<T> together(Callable<T> first, Callable<T> second) throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            Future<T> one = executor.submit(() -> { start.await(); return first.call(); });
            Future<T> two = executor.submit(() -> { start.await(); return second.call(); });
            start.countDown();
            return List.of(one.get(15, TimeUnit.SECONDS), two.get(15, TimeUnit.SECONDS));
        }
    }
}
