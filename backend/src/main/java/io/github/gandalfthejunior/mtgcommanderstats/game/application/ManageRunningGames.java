package io.github.gandalfthejunior.mtgcommanderstats.game.application;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import io.github.gandalfthejunior.mtgcommanderstats.deck.application.GameDecks;
import io.github.gandalfthejunior.mtgcommanderstats.deck.application.GameDecks.DeckDisplay;
import io.github.gandalfthejunior.mtgcommanderstats.deck.application.GameDecks.LockedDeck;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.ManageGames.GameDetails;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.RunningGameSeatConflictException.Reason;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.RunningGameSeatConflictException.SeatConflict;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.Game;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.GameParticipant;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.GameResult;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.InvalidGameException;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.InvalidPlayedOnException;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.PlayedOn;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.RunningGame;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.RunningGameConflictException;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.RunningGameSeat;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.RunningGameState;
import io.github.gandalfthejunior.mtgcommanderstats.game.persistence.GameRepository;
import io.github.gandalfthejunior.mtgcommanderstats.game.persistence.RunningGameRepository;
import io.github.gandalfthejunior.mtgcommanderstats.game.persistence.RunningGameSeatRepository;
import io.github.gandalfthejunior.mtgcommanderstats.group.application.GameGroupAccess;
import io.github.gandalfthejunior.mtgcommanderstats.group.application.GroupAccessDeniedException;
import io.github.gandalfthejunior.mtgcommanderstats.user.application.UserDirectory;
import io.github.gandalfthejunior.mtgcommanderstats.user.application.UserDirectory.PublicUser;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Running games (#580): every operation locks the group first, then the decks, like all game writes. */
@Service
@Transactional
public class ManageRunningGames {
    private static final Set<RunningGameState> OPEN = Set.of(RunningGameState.RUNNING, RunningGameState.AWAITING_RESULT);

    private final RunningGameRepository runningGames;
    private final RunningGameSeatRepository seats;
    private final GameRepository games;
    private final ManageGames savedGames;
    private final GameGroupAccess groups;
    private final GameDecks decks;
    private final UserDirectory users;
    private final Clock clock;

    public ManageRunningGames(RunningGameRepository runningGames, RunningGameSeatRepository seats, GameRepository games,
            ManageGames savedGames, GameGroupAccess groups, GameDecks decks, UserDirectory users,
            ObjectProvider<Clock> clock) {
        this.runningGames = runningGames;
        this.seats = seats;
        this.games = games;
        this.savedGames = savedGames;
        this.groups = groups;
        this.decks = decks;
        this.users = users;
        this.clock = clock.getIfAvailable(Clock::systemUTC);
    }

    public Outcome<RunningGameDetails> start(UUID actorId, UUID groupId, UUID key, List<SeatAssignment> assignments,
            String timeZone) {
        groups.lockActiveMember(groupId, actorId);
        RunningGame existing = runningGames.findByGroupIdAndStarterIdAndStartKey(groupId, actorId, key).orElse(null);
        if (existing != null) {
            existing.expireIfOverdue(clock.instant());
            return new Outcome<>(details(existing), true);
        }
        validate(assignments);
        if (timeZone == null) {
            throw new InvalidPlayedOnException("PLAYED_ON_TIME_ZONE_INVALID");
        }
        PlayedOn.validate(null, timeZone, clock);
        Map<UUID, LockedDeck> locked = decks.lock(assignments.stream().map(SeatAssignment::deckId).toList());
        List<RunningGameSeat> lineup = assignments.stream().map(seat -> {
            LockedDeck deck = locked.get(seat.deckId());
            if (deck == null || !deck.isSelectableFor(seat.userId()) || !groups.isActiveMember(groupId, seat.userId())) {
                throw new InvalidGameException();
            }
            return new RunningGameSeat(seat.userId(), seat.deckId(), seat.startPosition(), deck.commanderIdentity(),
                    deck.commanderNames());
        }).toList();
        Instant now = clock.instant();
        RunningGame game = runningGames.save(new RunningGame(groupId, actorId, key, lineup, now,
                LocalDate.ofInstant(now, ZoneId.of(timeZone))));
        return new Outcome<>(details(game), false);
    }

    public List<RunningGameDetails> list(UUID actorId, UUID groupId) {
        groups.lockActiveMember(groupId, actorId);
        expire(groupId);
        return details(runningGames.findAllByGroupIdAndStateInOrderByStartedAtAscIdAsc(groupId, OPEN));
    }

    public RunningGameDetails get(UUID actorId, UUID groupId, UUID id) {
        groups.lockActiveMember(groupId, actorId);
        expire(groupId);
        return details(find(groupId, id));
    }

    public RunningGameDetails stop(UUID actorId, UUID groupId, UUID id, long version) {
        RunningGame game = operate(actorId, groupId, id, version);
        game.stop(clock.instant());
        return details(game);
    }

    public RunningGameDetails resume(UUID actorId, UUID groupId, UUID id, long version) {
        RunningGame game = operate(actorId, groupId, id, version);
        game.resume();
        return details(game);
    }

    public RunningGameDetails cancel(UUID actorId, UUID groupId, UUID id, long version) {
        RunningGame game = operate(actorId, groupId, id, version);
        game.cancel();
        return details(game);
    }

    /** Writes the game exactly once. Repeating the request with the same key returns the saved game. */
    public Outcome<GameDetails> complete(UUID actorId, UUID groupId, UUID id, UUID key, ResultInput input) {
        groups.lockActiveMember(groupId, actorId);
        RunningGame running = startedBy(actorId, groupId, id);
        if (key.equals(running.getResultKey()) && running.getGameId() != null) {
            Game saved = games.findByIdAndGroupId(running.getGameId(), groupId).orElseThrow(GameNotFoundException::new);
            return new Outcome<>(savedGames.summary(saved), true);
        }
        requireCurrent(running, input.version());
        running.require(RunningGameState.AWAITING_RESULT);
        PlayedOn.validate(input.playedOn(), input.playedOnTimeZone(), clock);
        Game.validate(input.participants(), input.result(), input.alternateWinCon());
        requireSameSeats(running, input.participants());
        resolveDecks(running, input);
        Game game = games.saveAndFlush(new Game(groupId, actorId, input.participants(), input.result(),
                input.alternateWinCon(), input.playedOnSupplied() ? input.playedOn() : running.getStartedOn(),
                input.discardDuration() ? null : running.durationMillis()));
        running.complete(game.getId(), key);
        return new Outcome<>(savedGames.summary(game), false);
    }

    private static void validate(List<SeatAssignment> assignments) {
        int count = assignments.size();
        Set<UUID> players = new HashSet<>();
        Set<Integer> positions = new HashSet<>();
        if (count < 2 || count > 6 || !assignments.stream().allMatch(seat -> seat.userId() != null && seat.deckId() != null
                && players.add(seat.userId()) && seat.startPosition() >= 1 && seat.startPosition() <= count
                && positions.add(seat.startPosition()))) {
            throw new InvalidGameException();
        }
    }

    private static void requireSameSeats(RunningGame running, List<GameParticipant> participants) {
        Map<UUID, Integer> expected = running.getSeats().stream()
                .collect(Collectors.toMap(RunningGameSeat::getUserId, RunningGameSeat::getStartPosition));
        if (!expected.equals(participants.stream()
                .collect(Collectors.toMap(GameParticipant::getUserId, GameParticipant::getStartPosition)))) {
            throw new InvalidGameException();
        }
    }

    /**
     * An unchanged deck from the start stays valid even if it was archived or its player left. A changed deck needs
     * the starter's confirmation of exactly the current Commanders, and any other deck meets the current rules.
     */
    private void resolveDecks(RunningGame running, ResultInput input) {
        Map<UUID, LockedDeck> locked = decks.lock(input.participants().stream().map(GameParticipant::getDeckId).toList());
        Map<UUID, UUID> selected = input.participants().stream()
                .collect(Collectors.toMap(GameParticipant::getUserId, GameParticipant::getDeckId));
        List<SeatConflict> conflicts = running.getSeats().stream()
                .sorted(Comparator.comparingInt(RunningGameSeat::getStartPosition))
                .map(seat -> conflict(running.getGroupId(), seat, selected.get(seat.getUserId()), locked,
                        input.confirmedDecks()))
                .filter(Objects::nonNull).toList();
        if (!conflicts.isEmpty()) {
            throw new RunningGameSeatConflictException(conflicts);
        }
        decks.markUsed(locked.keySet());
    }

    private SeatConflict conflict(UUID groupId, RunningGameSeat seat, UUID deckId, Map<UUID, LockedDeck> locked,
            Map<UUID, String> confirmed) {
        LockedDeck deck = locked.get(deckId);
        boolean original = deckId.equals(seat.getDeckId());
        Reason reason;
        if (deck == null) {
            // A deleted deck clears the seat's reference, so its former ID is no longer recognizable.
            reason = original || seat.getDeckId() == null ? Reason.DECK_DELETED : Reason.DECK_NOT_ELIGIBLE;
        } else if (original) {
            if (deck.commanderIdentity().equals(seat.getCommanderIdentity())
                    || deck.commanderIdentity().equals(confirmed.get(deckId))) {
                return null;
            }
            return new SeatConflict(seat.getStartPosition(), seat.getUserId(), deckId, Reason.DECK_CHANGED,
                    seat.getCommanderNames(), deck.commanderNames(), deck.commanderIdentity());
        } else if (deck.isSelectableFor(seat.getUserId()) && groups.isActiveMember(groupId, seat.getUserId())) {
            return null;
        } else {
            reason = Reason.DECK_NOT_ELIGIBLE;
        }
        return new SeatConflict(seat.getStartPosition(), seat.getUserId(), deckId, reason, seat.getCommanderNames(),
                null, null);
    }

    private RunningGame operate(UUID actorId, UUID groupId, UUID id, long version) {
        groups.lockActiveMember(groupId, actorId);
        RunningGame game = startedBy(actorId, groupId, id);
        requireCurrent(game, version);
        return game;
    }

    /** Only the starter operates a running game; group owners and admins have no additional rights. */
    private RunningGame startedBy(UUID actorId, UUID groupId, UUID id) {
        RunningGame game = find(groupId, id);
        if (!game.getStarterId().equals(actorId)) {
            throw new GroupAccessDeniedException();
        }
        return game;
    }

    private void requireCurrent(RunningGame game, long version) {
        RunningGameState state = game.stateAt(clock.instant());
        if (!OPEN.contains(state)) {
            throw new RunningGameConflictException("RUNNING_GAME_CLOSED", state);
        }
        if (game.getVersion() != version) {
            throw new RunningGameConflictException("RUNNING_GAME_STALE", state);
        }
    }

    private RunningGame find(UUID groupId, UUID id) {
        return runningGames.findByIdAndGroupId(id, groupId).orElseThrow(GameNotFoundException::new);
    }

    private void expire(UUID groupId) {
        seats.expire(groupId, clock.instant().minus(RunningGame.RESULT_LIMIT));
    }

    private RunningGameDetails details(RunningGame game) {
        return details(List.of(game)).getFirst();
    }

    private List<RunningGameDetails> details(List<RunningGame> open) {
        Map<UUID, PublicUser> publicUsers = lookup(open, RunningGameSeat::getUserId, users::findAll);
        Map<UUID, DeckDisplay> publicDecks = lookup(open, RunningGameSeat::getDeckId, decks::display);
        Instant now = clock.instant();
        return open.stream().map(game -> new RunningGameDetails(game.getId(), game.getGroupId(), game.getStarterId(),
                game.getVersion(), game.stateAt(now), game.getStartedAt(), game.getEndedAt(), game.durationMillis(),
                game.measuredUntil(), game.expiresAt(), game.getStartedOn(), game.getGameId(),
                seatDetails(game, publicUsers, publicDecks))).toList();
    }

    private static <T> Map<UUID, T> lookup(List<RunningGame> open, Function<RunningGameSeat, UUID> id,
            Function<Collection<UUID>, Map<UUID, T>> find) {
        List<UUID> ids = open.stream().flatMap(game -> game.getSeats().stream()).map(id).filter(Objects::nonNull)
                .distinct().toList();
        return ids.isEmpty() ? Map.of() : find.apply(new ArrayList<>(ids));
    }

    private static List<SeatDetails> seatDetails(RunningGame game, Map<UUID, PublicUser> publicUsers,
            Map<UUID, DeckDisplay> publicDecks) {
        Stream<RunningGameSeat> ordered = game.getSeats().stream()
                .sorted(Comparator.comparingInt(RunningGameSeat::getStartPosition));
        return ordered.map(seat -> {
            PublicUser user = publicUsers.get(seat.getUserId());
            return new SeatDetails(seat.getUserId(), user.username(), user.quickProfile(), user.deleted(),
                    user.deletedNumber(), seat.getStartPosition(), seat.getDeckId(),
                    seat.getDeckId() == null ? null : publicDecks.get(seat.getDeckId()), seat.getCommanderNames());
        }).toList();
    }

    /** {@code replayed} is true when a retry returned the outcome of an earlier request. */
    public record Outcome<T>(T value, boolean replayed) {
    }

    public record SeatAssignment(UUID userId, UUID deckId, int startPosition) {
    }

    /** {@code confirmedDecks} maps a changed deck to the revision the starter accepted. */
    public record ResultInput(long version, List<GameParticipant> participants, GameResult result, Boolean alternateWinCon,
            boolean playedOnSupplied, LocalDate playedOn, String playedOnTimeZone, boolean discardDuration,
            Map<UUID, String> confirmedDecks) {
    }

    public record RunningGameDetails(UUID id, UUID groupId, UUID starterId, long version, RunningGameState state,
            Instant startedAt, Instant endedAt, Long durationMillis, Instant measuredUntil, Instant expiresAt,
            LocalDate startedOn, UUID gameId, List<SeatDetails> participants) {
    }

    /** {@code deckId} and {@code deck} are null once the deck was deleted. */
    public record SeatDetails(UUID userId, String username, boolean quickProfile, boolean deleted, Integer deletedNumber,
            int startPosition, UUID deckId, DeckDisplay deck, List<String> startedCommanders) {
    }
}
