package io.github.gandalfthejunior.mtgcommanderstats.game.application;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

import io.github.gandalfthejunior.mtgcommanderstats.game.domain.RunningGame;
import io.github.gandalfthejunior.mtgcommanderstats.game.persistence.GameRepository;
import io.github.gandalfthejunior.mtgcommanderstats.game.persistence.ParticipationClaimRepository;
import io.github.gandalfthejunior.mtgcommanderstats.game.persistence.RunningGameSeatRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Game-owned participation lookup; callers hold the relevant group lock. */
@Service
@Transactional(propagation = Propagation.MANDATORY)
public class GameParticipations {
    private final GameRepository games;
    private final ParticipationClaimRepository claims;
    private final RunningGameSeatRepository runningSeats;
    private final Clock clock;

    public GameParticipations(GameRepository games, ParticipationClaimRepository claims,
            RunningGameSeatRepository runningSeats, ObjectProvider<Clock> clock) {
        this.games = games;
        this.claims = claims;
        this.runningSeats = runningSeats;
        this.clock = clock.getIfAvailable(Clock::systemUTC);
    }

    /** Whether the user must stay available as a participant of a saved or an open running game. */
    public boolean isReferenced(UUID userId) {
        return games.hasParticipant(userId) || runningSeats.hasOpenSeat(userId, cutoff());
    }

    /** Call after the home-group and deck locks, before moving either owner or participation. */
    public boolean conflictsWithClaim(UUID profileId, UUID accountId) {
        return claims.sameGame(profileId, accountId) || runningSeats.sameGame(profileId, accountId, cutoff());
    }

    public void moveForClaim(UUID groupId, UUID profileId, UUID accountId) {
        claims.move(profileId, accountId);
        runningSeats.expire(groupId, cutoff());
        runningSeats.move(profileId, accountId);
    }

    /** A running game can only be operated by its starter, so it ends when the starter loses the membership. */
    public void cancelRunningGamesOf(UUID groupId, UUID starterId) {
        // Overdue games stay expired, whether or not anyone has read them since.
        runningSeats.expire(groupId, cutoff());
        runningSeats.cancelStartedBy(groupId, starterId);
    }

    private Instant cutoff() {
        return clock.instant().minus(RunningGame.RESULT_LIMIT);
    }
}
