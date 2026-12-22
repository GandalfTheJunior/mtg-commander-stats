package io.github.gandalfthejunior.mtgcommanderstats.game.application;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.github.gandalfthejunior.mtgcommanderstats.deck.domain.DeckFormat;
import io.github.gandalfthejunior.mtgcommanderstats.deck.application.CommanderSummary;
import io.github.gandalfthejunior.mtgcommanderstats.deck.application.CompanionSummary;
import io.github.gandalfthejunior.mtgcommanderstats.deck.application.GameDecks.DeckDisplay;
import io.github.gandalfthejunior.mtgcommanderstats.deck.application.GameDecks;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.Game;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.GameParticipant;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.GameResult;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.InvalidGameException;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.PlayedOn;
import io.github.gandalfthejunior.mtgcommanderstats.game.persistence.GameRepository;
import io.github.gandalfthejunior.mtgcommanderstats.game.persistence.GameRepository.HistoryPosition;
import io.github.gandalfthejunior.mtgcommanderstats.group.application.GameGroupAccess;
import io.github.gandalfthejunior.mtgcommanderstats.group.application.GroupAccessDeniedException;
import io.github.gandalfthejunior.mtgcommanderstats.group.domain.GroupRole;
import io.github.gandalfthejunior.mtgcommanderstats.user.application.UserDirectory.PublicUser;
import io.github.gandalfthejunior.mtgcommanderstats.user.application.UserDirectory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ManageGames {
    private final GameRepository games;
    private final GameGroupAccess groups;
    private final GameDecks decks;
    private final UserDirectory users;
    private final Clock clock;

    public ManageGames(GameRepository games, GameGroupAccess groups, GameDecks decks, UserDirectory users, ObjectProvider<Clock> clock) {
        this.games = games;
        this.groups = groups;
        this.decks = decks;
        this.users = users;
        this.clock = clock.getIfAvailable(Clock::systemUTC);
    }

    public GameDetails create(UUID actorId, UUID groupId, List<GameParticipant> participants, GameResult result,
            Boolean alternateWinCon) {
        return create(actorId, groupId, participants, result, alternateWinCon, null, null);
    }

    public GameDetails create(UUID actorId, UUID groupId, List<GameParticipant> participants, GameResult result,
            Boolean alternateWinCon, LocalDate playedOn, String playedOnTimeZone) {
        groups.lockActiveMember(groupId, actorId);
        PlayedOn.validate(playedOn, playedOnTimeZone, clock);
        Game game = new Game(groupId, actorId, participants, result, alternateWinCon, playedOn);
        useNewAssignments(groupId, participants, List.of());
        games.save(game);
        return details(game);
    }

    public List<GameDetails> list(UUID actorId, UUID groupId) {
        groups.lockActiveMember(groupId, actorId);
        List<Game> history = games.findAllByGroupIdOrderByRecordedAtDescIdDesc(groupId);
        return historyDetails(history);
    }

    public HistoryPage history(UUID actorId, UUID groupId, String token) {
        groups.lockActiveMember(groupId, actorId);
        HistoryCursor cursor = HistoryCursor.decode(token, groupId);
        List<HistoryPosition> positions;
        if (cursor == null) {
            positions = games.historyStart(groupId);
        } else if (cursor.playedOn() == null) {
            positions = games.historyUnknown(groupId, cursor.recordedAt(), cursor.gameId());
        } else {
            positions = games.historyKnown(groupId, cursor.playedOn(), cursor.recordedAt(), cursor.gameId());
        }
        boolean more = positions.size() > 20;
        List<HistoryPosition> selected = positions.stream().limit(20).toList();
        if (selected.isEmpty()) {
            return new HistoryPage(List.of(), null);
        }
        Map<UUID, Game> loaded = games.findAllByGroupIdAndIdIn(groupId,
                selected.stream().map(HistoryPosition::getId).toList()).stream()
                .collect(Collectors.toMap(Game::getId, game -> game));
        List<Game> page = selected.stream().map(HistoryPosition::getId).map(loaded::get)
                .filter(java.util.Objects::nonNull).toList();
        // Keep continuation anchored to the selected position even if external writes remove loaded rows.
        HistoryPosition last = selected.getLast();
        String next = more
                ? new HistoryCursor(groupId, last.getPlayedOn(), last.getRecordedAt(), last.getId()).encode() : null;
        return new HistoryPage(historyDetails(page), next);
    }

    private List<GameDetails> historyDetails(List<Game> history) {
        if (history.isEmpty()) {
            return List.of();
        }
        List<GameParticipant> participants = history.stream()
                .flatMap(game -> game.getParticipants().stream()).toList();
        Map<UUID, PublicUser> publicUsers = users.findAll(participants.stream()
                .map(GameParticipant::getUserId).distinct().toList());
        Map<UUID, DeckDisplay> publicDecks = decks.display(participants.stream()
                .map(GameParticipant::getDeckId).distinct().toList());
        return history.stream().map(game -> details(game, publicUsers, publicDecks)).toList();
    }

    public GameDetails get(UUID actorId, UUID groupId, UUID gameId) {
        groups.lockActiveMember(groupId, actorId);
        return details(find(groupId, gameId), true);
    }

    public GameDetails replace(UUID actorId, UUID groupId, UUID gameId, List<GameParticipant> participants,
            GameResult result, Boolean alternateWinCon) {
        return replace(actorId, groupId, gameId, participants, result, alternateWinCon, false, null, null);
    }

    public GameDetails replace(UUID actorId, UUID groupId, UUID gameId, List<GameParticipant> participants,
            GameResult result, Boolean alternateWinCon, boolean playedOnSupplied, LocalDate playedOn, String playedOnTimeZone) {
        GroupRole role = groups.lockActiveMember(groupId, actorId);
        Game game = find(groupId, gameId);
        requireModification(actorId, role, game);
        PlayedOn.validate(playedOnSupplied ? playedOn : null, playedOnTimeZone, clock);
        Game.validate(participants, result, alternateWinCon);
        useNewAssignments(groupId, participants, game.getParticipants());
        game.replace(participants, result, alternateWinCon, playedOnSupplied ? playedOn : game.getPlayedOn());
        return details(game);
    }

    public void delete(UUID actorId, UUID groupId, UUID gameId) {
        GroupRole role = groups.lockActiveMember(groupId, actorId);
        Game game = find(groupId, gameId);
        requireModification(actorId, role, game);
        games.delete(game);
    }

    public List<DeckSelectionSummary> eligibleDecks(UUID actorId, UUID groupId, UUID targetUserId) {
        groups.lockActiveMember(groupId, actorId);
        if (!groups.isActiveMember(groupId, targetUserId)) {
            throw new GameNotFoundException();
        }
        return decks.eligible(targetUserId).stream()
                .map(deck -> new DeckSelectionSummary(deck.id(), deck.name(), deck.commanders(), deck.colorIdentity(),
                        deck.companion(), deck.format(), deck.manaBoxUrl()))
                .toList();
    }

    private void useNewAssignments(UUID groupId, List<GameParticipant> participants,
            List<GameParticipant> previous) {
        Map<UUID, UUID> deckOwners = new HashMap<>();
        for (GameParticipant participant : participants) {
            if (previous.stream().noneMatch(old -> old.getUserId().equals(participant.getUserId())
                    && old.getDeckId().equals(participant.getDeckId()))) {
                if (!groups.isActiveMember(groupId, participant.getUserId())
                        || deckOwners.putIfAbsent(participant.getDeckId(), participant.getUserId()) != null) {
                    throw new InvalidGameException();
                }
            }
        }
        decks.use(deckOwners);
    }

    private Game find(UUID groupId, UUID gameId) {
        return games.findByIdAndGroupId(gameId, groupId).orElseThrow(GameNotFoundException::new);
    }

    private void requireModification(UUID actorId, GroupRole role, Game game) {
        if (role != GroupRole.OWNER && role != GroupRole.ADMIN && !game.getCreatorId().equals(actorId)) {
            throw new GroupAccessDeniedException();
        }
    }

    /** Call after group authorization, while holding the group lock. */
    public GameDetails summary(Game game) {
        return details(game);
    }

    private GameDetails details(Game game) {
        return details(game, false);
    }

    private GameDetails details(Game game, boolean includeManaBoxLinks) {
        List<GameParticipant> participants = game.getParticipants();
        Set<UUID> linkVisibleOwners = includeManaBoxLinks ? participants.stream()
                .map(GameParticipant::getUserId).filter(userId -> groups.isActiveMember(game.getGroupId(), userId))
                .collect(Collectors.toSet()) : Set.of();
        Map<UUID, PublicUser> publicUsers = users.findAll(participants.stream()
                .map(GameParticipant::getUserId).toList());
        Map<UUID, DeckDisplay> publicDecks = decks.display(participants.stream()
                .map(GameParticipant::getDeckId).toList(), linkVisibleOwners);
        return details(game, publicUsers, publicDecks);
    }

    private GameDetails details(Game game, Map<UUID, PublicUser> publicUsers, Map<UUID, DeckDisplay> publicDecks) {
        List<ParticipantDetails> summaries = game.getParticipants().stream()
                .sorted(Comparator.comparing(GameParticipant::getUserId))
                .map(participant -> {
                    PublicUser user = publicUsers.get(participant.getUserId());
                    return new ParticipantDetails(participant.getUserId(), user.username(),
                            user.quickProfile(), user.deleted(), user.deletedNumber(), participant.getDeckId(),
                            publicDecks.get(participant.getDeckId()), participant.getStartPosition(),
                            game.placement(participant), game.stillInGame(participant));
                })
                .toList();
        return new GameDetails(game.getId(), game.getGroupId(), game.getCreatorId(), game.getRecordedAt(),
                game.getPlayedOn(), game.getDurationMillis(), game.getResult(), game.isAlternateWinCon(), game.getWinnerUserId(), summaries);
    }

    public record HistoryPage(List<GameDetails> games, String nextCursor) {
    }

    public record GameDetails(UUID id, UUID groupId, UUID creatorId, Instant recordedAt, LocalDate playedOn,
            Long durationMillis, GameResult result, boolean alternateWinCon, UUID winnerUserId, List<ParticipantDetails> participants) {
    }

    public record ParticipantDetails(UUID userId, String username, boolean quickProfile, boolean deleted,
            Integer deletedNumber, UUID deckId, DeckDisplay deck,
            int startPosition, Integer placement, Boolean stillInGame) {
    }

    public record DeckSelectionSummary(UUID id, String name, List<CommanderSummary> commanders, List<String> colorIdentity,
            CompanionSummary companion, DeckFormat format, @JsonInclude(JsonInclude.Include.NON_NULL) String manaBoxUrl) {
    }
}
