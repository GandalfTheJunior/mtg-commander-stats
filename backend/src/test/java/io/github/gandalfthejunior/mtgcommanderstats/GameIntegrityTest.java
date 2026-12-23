package io.github.gandalfthejunior.mtgcommanderstats;

import java.net.http.HttpResponse;
import java.time.Duration;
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
import java.util.concurrent.atomic.AtomicReference;

import io.github.gandalfthejunior.mtgcommanderstats.deck.application.CommanderInput;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.ManageGames.GameDetails;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.GameParticipant;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.GameResult;
import io.github.gandalfthejunior.mtgcommanderstats.scryfall.domain.CommanderSelectionRef;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.dao.DataIntegrityViolationException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.CREATED;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NO_CONTENT;
import static org.springframework.http.HttpStatus.OK;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

class GameIntegrityTest extends GameTestSupport {
    @Test
    void migrationDefaultsAndForeignKeysUniquenessAndChecksProtectStoredGames() throws Exception {
        Fixture f = fixture();
        assertThat(decks.findAll()).allMatch(deck -> !deck.isEverUsed() && !deck.isArchived());
        JsonNode game = expect(f.owner(), "POST", f.path(), body(f), CREATED.value());
        UUID gameId = id(game);
        assertThatThrownBy(() -> insertGame(UUID.randomUUID(), f.owner().id(), "DRAW", null))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> insertGame(f.groupId(), UUID.randomUUID(), "DRAW", null))
                .isInstanceOf(DataIntegrityViolationException.class);
        for (String result : List.of("WIN", "LOSS")) {
            assertThatThrownBy(() -> insertGame(f.groupId(), f.owner().id(), result, null))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
        assertThatThrownBy(() -> insertGame(f.groupId(), f.owner().id(), "DRAW", f.creator().id()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> insertParticipant(gameId, f.creator().id(), f.creatorDeck()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> insertParticipant(UUID.randomUUID(), f.owner().id(), f.ownerDeck()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> insertParticipant(gameId, UUID.randomUUID(), f.ownerDeck()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> insertParticipant(gameId, f.owner().id(), UUID.randomUUID()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> insertParticipant(gameId, f.owner().id(), f.creatorDeck()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("UPDATE game_participants SET placement = 2 WHERE user_id = ? AND game_id = ?",
                f.creator().id(), gameId)).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("DELETE FROM decks WHERE id = ?", f.creatorDeck()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThat(games.count()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM game_participants", Long.class)).isEqualTo(2);
    }

    @Test
    void failedCommitRollsBackGameAndFirstUseTogether() throws Exception {
        Fixture f = fixture();
        assertThatThrownBy(() -> transactions.executeWithoutResult(status -> {
            GameDetails game = createGame(f.owner().id(), f.groupId(), assignments(f), GameResult.WIN,
                    f.creator().id());
            games.flush();
            // Force a deferred complete-game constraint failure at commit after both the game and usage flags have been flushed.
            jdbc.update("UPDATE game_participants SET placement = 2 WHERE user_id = ? AND game_id = ?", f.creator().id(), game.id());
        })).isInstanceOf(DataIntegrityViolationException.class);
        assertThat(games.count()).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM game_participants", Long.class)).isZero();
        assertThat(decks.findAll()).allMatch(deck -> !deck.isEverUsed());
    }

    @Test
    void failedEditRollsBackReplacementAssignmentsResultAndNewDeckUsage() throws Exception {
        Fixture f = fixture();
        JsonNode game = expect(f.creator(), "POST", f.path(), body(f), CREATED.value());
        UUID replacement = deck(f.member());
        List<GameParticipant> assignments = List.of(assignments(f).get(0), assignment(f.member().id(), replacement));
        assertThatThrownBy(() -> transactions.executeWithoutResult(status -> {
            replaceGame(f.creator().id(), f.groupId(), id(game), assignments, GameResult.DRAW, null);
            games.flush();
            jdbc.update("UPDATE game_participants SET still_in_game = NULL WHERE user_id = ? AND game_id = ?", f.creator().id(), id(game));
        })).isInstanceOf(DataIntegrityViolationException.class);
        assertThat(expect(f.owner(), "GET", f.path() + "/" + id(game), "", OK.value())).isEqualTo(game);
        assertThat(decks.findById(replacement).orElseThrow().isEverUsed()).isFalse();
        assertThat(decks.findById(f.memberDeck()).orElseThrow().isEverUsed()).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"commander", "colors", "delete", "archive"})
    void firstCommittedGameSerializesConcurrentDeckChanges(String operation) throws Exception {
        Fixture f = fixture();
        int expected = operation.equals("archive") ? OK.value() : CONFLICT.value();
        race(() -> createGame(f.owner().id(), f.groupId(), assignments(f), GameResult.WIN, f.creator().id()),
                () -> deckOperation(f, operation, expected), "decks");
        assertThat(games.count()).isEqualTo(1);
        assertThat(decks.findById(f.creatorDeck()).orElseThrow().isEverUsed()).isTrue();
        assertThat(decks.findById(f.creatorDeck()).orElseThrow().getCommanders().getFirst().getName()).isEqualTo("Krenko");
        assertThat(decks.findById(f.creatorDeck()).orElseThrow().getColorIdentity().canonicalValue()).isEqualTo("R");
        assertThat(decks.findById(f.creatorDeck()).orElseThrow().isArchived()).isEqualTo(operation.equals("archive"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"archive", "delete", "commander"})
    void deckChangeCommitsBeforeWaitingGameAndGameRevalidatesFreshState(String operation) throws Exception {
        Fixture f = fixture();
        race(() -> {
            switch (operation) {
                case "archive" -> deckService.archive(f.creator().id(), f.creatorDeck());
                case "delete" -> deckService.delete(f.creator().id(), f.creatorDeck());
                case "commander" -> deckService.update(f.creator().id(), f.creatorDeck(), "Changed", CommanderTestProvider.inputs("Atraxa", List.of("G")));
                default -> throw new AssertionError(operation);
            }
            return null;
        }, () -> expect(f.owner(), "POST", f.path(), body(f), operation.equals("commander") ? CREATED.value() : BAD_REQUEST.value()), "decks");
        if (operation.equals("commander")) {
            assertThat(decks.findById(f.creatorDeck()).orElseThrow().isEverUsed()).isTrue();
            assertThat(decks.findById(f.creatorDeck()).orElseThrow().getCommanders().getFirst().getName()).isEqualTo("Atraxa");
            expect(f.creator(), "PUT", "/api/decks/" + f.creatorDeck(), deckBody("Late", "Krenko", List.of("R")), CONFLICT.value());
        } else {
            assertThat(games.count()).isZero();
            assertThat(decks.findAll()).allMatch(deck -> !deck.isEverUsed());
        }
    }

    @ParameterizedTest
    @CsvSource({"archive,false", "delete,false", "commander,false", "delete,true"})
    void savingARunningGameWaitsForADeckChangeAndRevalidatesIt(String operation, boolean rollback) throws Exception {
        Fixture f = fixture();
        String path = "/api/groups/" + f.groupId() + "/running-games";
        String lineup = json.writeValueAsString(Map.of("playedOnTimeZone", "Europe/Berlin", "participants", List.of(
                Map.of("userId", f.creator().id(), "deckId", f.creatorDeck(), "startPosition", 1),
                Map.of("userId", f.member().id(), "deckId", f.memberDeck(), "startPosition", 2))));
        String target = path + "/" + id(json.readTree(send(f.owner(), "POST", path, lineup, UUID.randomUUID().toString()).body()));
        expect(f.owner(), "POST", target + "/stop", "{\"version\":1}", OK.value());
        String result = "{\"version\":2,\"game\":" + body(f) + "}";
        race(() -> {
            switch (operation) {
                case "archive" -> deckService.archive(f.creator().id(), f.creatorDeck());
                case "delete" -> deckService.delete(f.creator().id(), f.creatorDeck());
                default -> deckService.update(f.creator().id(), f.creatorDeck(), "Changed", CommanderTestProvider.inputs("Atraxa", List.of("G")));
            }
            return null;
        }, () -> {
            HttpResponse<String> response = send(f.owner(), "POST", target + "/result", result, UUID.randomUUID().toString());
            boolean saved = rollback || operation.equals("archive");
            assertThat(response.statusCode()).as(response.body()).isEqualTo(saved ? CREATED.value() : CONFLICT.value());
            if (!saved) {
                assertThat(response.body()).contains(operation.equals("delete") ? "DECK_DELETED" : "DECK_CHANGED");
            }
            return null;
        }, "decks", rollback);
        assertThat(games.count()).isEqualTo(rollback || operation.equals("archive") ? 1 : 0);
    }

    @Test
    void rolledBackFirstUseDoesNotLockOutWaitingDeckUpdate() throws Exception {
        Fixture f = fixture();
        race(() -> {
            createGame(f.owner().id(), f.groupId(), assignments(f), GameResult.WIN, f.creator().id());
            return null;
        }, () -> deckOperation(f, "commander", OK.value()), "decks", true);
        assertThat(games.count()).isZero();
        assertThat(decks.findById(f.creatorDeck()).orElseThrow().isEverUsed()).isFalse();
        assertThat(decks.findById(f.creatorDeck()).orElseThrow().getCommanders().getFirst().getName()).isEqualTo("Atraxa");
    }

    @Test
    void leaveCommitsBeforeWaitingCreateAndInvalidatesNewParticipantAssignment() throws Exception {
        Fixture f = fixture();
        race(() -> {
            groupService.leave(f.member().id(), f.groupId());
            return null;
        }, () -> expect(f.owner(), "POST", f.path(), body(f), BAD_REQUEST.value()), "play_groups");
        assertThat(games.count()).isZero();
        assertThat(decks.findAll()).allMatch(deck -> !deck.isEverUsed());
    }

    @Test
    void gameCommitsBeforeWaitingLeavePreservingHistoricalData() throws Exception {
        Fixture f = fixture();
        race(() -> createGame(f.owner().id(), f.groupId(), assignments(f), GameResult.WIN, f.creator().id()),
                () -> expect(f.member(), "DELETE", "/api/groups/" + f.groupId() + "/membership", "", NO_CONTENT.value()), "play_groups");
        assertThat(expect(f.owner(), "GET", f.path(), "", OK.value()).get(0).get("participants").toString())
                .contains(f.member().id().toString());
        expect(f.member(), "GET", f.path(), "", FORBIDDEN.value());
    }

    @Test
    void leaveCommitsBeforeWaitingEditAndRevokesCreatorPermission() throws Exception {
        Fixture f = fixture();
        JsonNode game = expect(f.creator(), "POST", f.path(), body(f), CREATED.value());
        race(() -> {
            groupService.leave(f.creator().id(), f.groupId());
            return null;
        }, () -> expect(f.creator(), "PUT", f.path() + "/" + id(game), body(assignments(f), "DRAW", null), FORBIDDEN.value()),
                "play_groups");
        assertThat(expect(f.owner(), "GET", f.path() + "/" + id(game), "", OK.value())).isEqualTo(game);
    }

    @Test
    void replacementDeckUsageBlocksConcurrentCommanderMutation() throws Exception {
        Fixture f = fixture();
        JsonNode game = expect(f.creator(), "POST", f.path(), body(f), CREATED.value());
        UUID replacement = deck(f.creator());
        List<GameParticipant> participants = List.of(assignment(f.creator().id(), replacement), assignments(f).get(1));
        race(() -> replaceGame(f.creator().id(), f.groupId(), id(game), participants, GameResult.DRAW, null),
                () -> expect(f.creator(), "PUT", "/api/decks/" + replacement,
                        deckBody("Changed", "Atraxa", List.of("G")), CONFLICT.value()), "decks");
        assertThat(decks.findById(replacement).orElseThrow().isEverUsed()).isTrue();
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void chosenColorChangeWaitsForFirstUseCommitOrRollback(boolean rollback) throws Exception {
        Fixture f = fixture();
        UUID printing = UUID.randomUUID();
        CommanderTestProvider.put(printing, """
                {"object":"card","id":"%s","oracle_id":"%s","name":"The Prismatic Piper","lang":"en",
                 "layout":"normal","legalities":{"commander":"legal"},"type_line":"Legendary Creature — Shapeshifter",
                 "oracle_text":"If The Prismatic Piper is your commander, choose a color before the game begins. The Prismatic Piper is the chosen color.","color_identity":[]}
                """.formatted(printing, UUID.randomUUID()));
        String path = "/api/decks/" + f.creatorDeck();
        String initial = "{\"name\":\"Piper\",\"commanders\":[{\"selectionRef\":{\"scryfallCardId\":\"" + printing + "\"},\"chosenColor\":\"R\"}]}";
        String changed = initial.replace("\"R\"", "\"G\"");
        expect(f.creator(), "PUT", path, initial, OK.value());
        race(() -> createGame(f.owner().id(), f.groupId(), assignments(f), GameResult.WIN, f.creator().id()),
                () -> expect(f.creator(), "PUT", path, changed, rollback ? OK.value() : CONFLICT.value()), "decks", rollback);
        assertThat(decks.findById(f.creatorDeck()).orElseThrow().getCommanders().getFirst().getChosenColor())
                .isEqualTo(rollback ? "G" : "R");
        assertThat(decks.findById(f.creatorDeck()).orElseThrow().isEverUsed()).isEqualTo(!rollback);
    }

    @ParameterizedTest
    @CsvSource({"0,false,false", "1,false,false", "0,false,true", "1,false,true",
            "0,true,false", "1,true,false", "0,true,true", "1,true,true"})
    void bothPairSlotsLockWithFirstAssignmentAndAssignmentEditsOrRollback(int slot, boolean edit, boolean rollback) throws Exception {
        Fixture f = fixture();
        List<CommanderInput> pair = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            UUID print = UUID.randomUUID();
            String name = "Color partner " + i;
            CommanderTestProvider.put(print, """
                    {"object":"card","id":"%s","oracle_id":"%s","name":"%s","lang":"en",
                     "layout":"normal","legalities":{"commander":"legal"},"type_line":"Legendary Creature — Human",
                     "oracle_text":"Partner\\nIf %s is your commander, choose a color before the game begins. %s is the chosen color.","color_identity":[]}
                    """.formatted(print, UUID.randomUUID(), name, name, name));
            pair.add(new CommanderInput(new CommanderSelectionRef(print, null), i == 0 ? "R" : "U"));
        }
        deckService.update(f.creator().id(), f.creatorDeck(), "Pair", pair);
        GameDetails existing = edit ? createGame(f.owner().id(), f.groupId(), List.of(
                assignment(f.owner().id(), f.ownerDeck()), assignments(f).get(1)), GameResult.DRAW, null) : null;
        List<CommanderInput> changed = new ArrayList<>(pair);
        changed.set(slot, new CommanderInput(pair.get(slot).selectionRef(), "G"));
        race(() -> edit ? replaceGame(f.owner().id(), f.groupId(), existing.id(), assignments(f), GameResult.DRAW, null)
                        : createGame(f.owner().id(), f.groupId(), assignments(f), GameResult.DRAW, null),
                () -> expect(f.creator(), "PUT", "/api/decks/" + f.creatorDeck(),
                        json.writeValueAsString(Map.of("name", "Pair", "commanders", changed)), rollback ? OK.value() : CONFLICT.value()), "decks", rollback);
        assertThat(decks.findById(f.creatorDeck()).orElseThrow().getCommanders().get(slot).getChosenColor())
                .isEqualTo(rollback ? "G" : pair.get(slot).chosenColor());
        assertThat(decks.findById(f.creatorDeck()).orElseThrow().isEverUsed()).isEqualTo(!rollback);
        if (!rollback) {
            for (List<CommanderInput> mutation : List.of(pair.reversed(), List.of(pair.getFirst()))) {
                expect(f.creator(), "PUT", "/api/decks/" + f.creatorDeck(),
                        json.writeValueAsString(Map.of("name", "Pair", "commanders", mutation)), CONFLICT.value());
            }
            UUID replacementPrint = UUID.randomUUID();
            ObjectNode replacement = (ObjectNode) provider.card(pair.get(slot).selectionRef().scryfallCardId()).deepCopy();
            replacement.put("id", replacementPrint.toString()).put("oracle_id", UUID.randomUUID().toString());
            CommanderTestProvider.put(replacementPrint, replacement.toString());
            List<CommanderInput> changedIdentity = new ArrayList<>(pair);
            changedIdentity.set(slot, new CommanderInput(new CommanderSelectionRef(replacementPrint, null), pair.get(slot).chosenColor()));
            expect(f.creator(), "PUT", "/api/decks/" + f.creatorDeck(),
                    json.writeValueAsString(Map.of("name", "Pair", "commanders", changedIdentity)), CONFLICT.value());
            JsonNode history = expect(f.owner(), "GET", f.path(), "", OK.value());
            List<JsonNode> pairDisplays = new ArrayList<>();
            for (JsonNode participant : history.get(0).path("participants")) {
                if (participant.path("deckId").asText().equals(f.creatorDeck().toString())) {
                    pairDisplays.add(participant.path("deck").path("commanders"));
                }
            }
            assertThat(pairDisplays).hasSize(1);
            assertThat(pairDisplays.getFirst().size()).isEqualTo(2);
            JsonNode selection = expect(f.owner(), "GET", f.selection(f.creator().id()), "", OK.value());
            assertThat(selection.get(0).path("commanders").size()).isEqualTo(2);
            expect(f.owner(), "GET", "/api/groups/" + f.groupId() + "/statistics", "", OK.value());
            expect(f.owner(), "DELETE", f.path() + "/" + history.get(0).path("id").asText(), "", NO_CONTENT.value());
            expect(f.creator(), "PUT", "/api/decks/" + f.creatorDeck(),
                    json.writeValueAsString(Map.of("name", "Pair", "commanders", changed)), CONFLICT.value());
            assertThat(decks.findById(f.creatorDeck()).orElseThrow().isEverUsed()).isTrue();
            provider.offline = true;
            JsonNode renamed = expect(f.creator(), "PUT", "/api/decks/" + f.creatorDeck(), "{\"name\":\"Offline pair\"}", OK.value());
            assertThat(renamed.path("commanders").size()).isEqualTo(2);
        }
    }

    @Test
    void overlappingDecksAcrossGroupsUseConsistentLockOrder() throws Exception {
        Fixture f = fixture();
        UUID other = groupService.create(f.owner().id(), "Other pod").id();
        String code = groupService.createInvitation(f.owner().id(), other).code();
        groupService.join(f.creator().id(), code);
        groupService.join(f.member().id(), groupService.createInvitation(f.owner().id(), other).code());
        List<GameParticipant> reversed = assignments(f).reversed();
        race(() -> createGame(f.owner().id(), f.groupId(), assignments(f), GameResult.DRAW, null),
                () -> expect(f.owner(), "POST", "/api/groups/" + other + "/games", body(reversed, "DRAW", null), CREATED.value()),
                "decks");
        assertThat(games.count()).isEqualTo(2);
    }

    private JsonNode deckOperation(Fixture f, String operation, int status) throws Exception {
        String path = "/api/decks/" + f.creatorDeck();
        return switch (operation) {
            case "archive" -> expect(f.creator(), "POST", path + "/archive", "", status);
            case "delete" -> expect(f.creator(), "DELETE", path, "", status);
            case "colors" -> expect(f.creator(), "PUT", path, deckBody("Changed", "Krenko", List.of("G")), status);
            case "commander" -> expect(f.creator(), "PUT", path, deckBody("Changed", "Atraxa", List.of("R")), status);
            default -> throw new AssertionError(operation);
        };
    }

    @ParameterizedTest
    @CsvSource({"create,false", "replace,false", "delete,false", "leave,false",
            "create,true", "replace,true", "delete,true", "leave,true"})
    void statisticsWaitForGroupWritesAndObserveOnlyCommittedFacts(String operation, boolean rollback) throws Exception {
        Fixture f = fixture();
        GameDetails initial = createGame(f.owner().id(), f.groupId(), assignments(f), GameResult.WIN, f.creator().id());
        AtomicReference<JsonNode> response = new AtomicReference<>();
        race(() -> {
            switch (operation) {
                case "create" -> createGame(f.owner().id(), f.groupId(), assignments(f), GameResult.DRAW, null);
                case "replace" -> replaceGame(f.owner().id(), f.groupId(), initial.id(), List.of(
                        assignments(f).getFirst(), assignments(f).getLast(), assignment(f.owner().id(), f.ownerDeck())),
                        GameResult.DRAW, null);
                case "delete" -> gameService.delete(f.owner().id(), f.groupId(), initial.id());
                case "leave" -> groupService.leave(f.member().id(), f.groupId());
                default -> throw new AssertionError(operation);
            }
            return null;
        }, () -> {
            int status = operation.equals("leave") && !rollback ? FORBIDDEN.value() : OK.value();
            response.set(expect(f.member(), "GET", "/api/groups/" + f.groupId() + "/statistics?playerCount=2", "", status));
            return null;
        }, "play_groups", rollback);
        if (operation.equals("leave") && !rollback) {
            return;
        }
        JsonNode result = response.get();
        assertThat(result.size()).isEqualTo(5);
        boolean empty = !rollback && (operation.equals("replace") || operation.equals("delete"));
        long games = empty ? 0 : !rollback && operation.equals("create") ? 2 : 1;
        assertThat(result.get("duration").get("games").asLong()).isEqualTo(games);
        assertThat(result.get("players").size()).isEqualTo(empty ? 0 : 2);
        assertThat(result.get("decks").size()).isEqualTo(empty ? 0 : 2);
        assertThat(result.get("startPositions").size()).isEqualTo(1);
        JsonNode section = result.get("startPositions").get(0);
        assertThat(section.get("playerCount").asInt()).isEqualTo(2);
        assertThat(section.get("seats").size()).isEqualTo(2);
        for (int i = 0; i < 2; i++) {
            JsonNode seat = section.get("seats").get(i);
            assertThat(seat.get("games").asLong()).isEqualTo(games);
            assertThat(seat.get("wins").asLong()).isEqualTo(!empty && i == 0 ? 1 : 0);
            assertThat(seat.get("winRatePercent").isNull()).isEqualTo(empty);
        }
        assertThat(result.get("manaColors").size()).isEqualTo(6);
        for (JsonNode color : result.get("manaColors")) {
            boolean red = color.get("color").asText().equals("R");
            assertThat(color.get("games").asLong()).isEqualTo(red ? games * 2 : 0);
            assertThat(color.get("wins").asLong()).isEqualTo(red && !empty ? 1 : 0);
            assertThat(color.get("winRatePercent").isNull()).isEqualTo(!red || empty);
        }
    }

    private void race(Callable<?> first, Callable<?> second, String table) throws Exception {
        race(first, second, table, false);
    }

    private void race(Callable<?> first, Callable<?> second, String table, boolean rollback) throws Exception {
        CountDownLatch ready = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            Future<?> holder = executor.submit(() -> transactions.executeWithoutResult(status -> {
                try {
                    first.call();
                    games.flush();
                    if (rollback) {
                        status.setRollbackOnly();
                    }
                    ready.countDown();
                    assertThat(release.await(20, TimeUnit.SECONDS)).isTrue();
                } catch (Exception exception) {
                    throw new IllegalStateException(exception);
                }
            }));
            try {
                assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
                Future<?> waiting = executor.submit(second);
                // Observe a real database lock wait; timing alone is not evidence of contention.
                await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> {
                    Long blocked = jdbc.queryForObject("""
                            SELECT count(*) FROM pg_stat_activity
                            WHERE wait_event_type = 'Lock' AND pid <> pg_backend_pid()
                              AND query LIKE ?
                            """, Long.class, "%" + table + "%");
                    assertThat(blocked).isPositive();
                    assertThat(waiting.isDone()).isFalse();
                });
                release.countDown();
                holder.get(10, TimeUnit.SECONDS);
                waiting.get(10, TimeUnit.SECONDS);
            } finally {
                release.countDown();
            }
        }
    }

    private void insertGame(UUID groupId, UUID creatorId, String result, UUID winner) {
        transactions.executeWithoutResult(status -> {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO games (id, group_id, creator_id, recorded_at, result, alternate_win_con) VALUES (?, ?, ?, now(), ?, false)",
                    id, groupId, creatorId, result);
            if (winner != null) {
                jdbc.update("INSERT INTO game_participants (game_id, user_id, deck_id, start_position, placement) SELECT ?, ?, id, 1, 1 FROM decks WHERE owner_id = ? LIMIT 1",
                        id, winner, winner);
            }
        });
    }

    private void insertParticipant(UUID gameId, UUID userId, UUID deckId) {
        jdbc.update("INSERT INTO game_participants (game_id, user_id, deck_id, start_position, placement) VALUES (?, ?, ?, 3, 3)", gameId, userId, deckId);
    }
}
