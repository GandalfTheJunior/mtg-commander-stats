package io.github.gandalfthejunior.mtgcommanderstats.game.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Bulk changes for callers holding the group lock. A game counts as open only if it started at or after the cutoff. */
@Repository
public class RunningGameSeatRepository {
    private static final String OPEN = "r.state IN ('RUNNING', 'AWAITING_RESULT')";

    private final JdbcTemplate jdbc;

    public RunningGameSeatRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean hasOpenSeat(UUID userId, Instant cutoff) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM running_game_seats s JOIN running_games r ON r.id = s.running_game_id
                    WHERE s.user_id = ? AND %s AND r.started_at >= ?)
                """.formatted(OPEN), Boolean.class, userId, Timestamp.from(cutoff)));
    }

    public boolean sameGame(UUID profileId, UUID accountId, Instant cutoff) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM running_game_seats p
                    JOIN running_game_seats a ON a.running_game_id = p.running_game_id
                    JOIN running_games r ON r.id = p.running_game_id
                    WHERE p.user_id = ? AND a.user_id = ? AND %s AND r.started_at >= ?)
                """.formatted(OPEN), Boolean.class, profileId, accountId, Timestamp.from(cutoff)));
    }

    /** Expire first: only seats of open games remain, and a stale client must notice the changed player. */
    public void move(UUID profileId, UUID accountId) {
        jdbc.update("""
                UPDATE running_games SET version = version + 1
                WHERE id IN (SELECT running_game_id FROM running_game_seats WHERE user_id = ?)
                """, profileId);
        jdbc.update("UPDATE running_game_seats SET user_id = ? WHERE user_id = ?", accountId, profileId);
    }

    /** Must not be followed by a deck lock in the same transaction, because deleting a deck locks it before its seats. */
    public void expire(UUID groupId, Instant cutoff) {
        jdbc.update("UPDATE running_games r SET state = 'EXPIRED', version = version + 1 WHERE r.group_id = ? AND "
                + OPEN + " AND r.started_at < ?", groupId, Timestamp.from(cutoff));
        clearClosedSeats(groupId);
    }

    public void cancelStartedBy(UUID groupId, UUID starterId) {
        jdbc.update("UPDATE running_games r SET state = 'CANCELLED', version = version + 1"
                + " WHERE r.group_id = ? AND r.starter_id = ? AND " + OPEN, groupId, starterId);
        clearClosedSeats(groupId);
    }

    private void clearClosedSeats(UUID groupId) {
        jdbc.update("DELETE FROM running_game_seats WHERE running_game_id IN (SELECT r.id FROM running_games r"
                + " WHERE r.group_id = ? AND NOT (" + OPEN + "))", groupId);
    }
}
