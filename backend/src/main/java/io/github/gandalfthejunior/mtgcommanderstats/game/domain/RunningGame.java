package io.github.gandalfthejunior.mtgcommanderstats.game.domain;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;

/** A game in progress (#580). All writers hold the group lock, so the version only detects stale clients. */
@Entity
@Table(name = "running_games")
public class RunningGame {
    /** A game that was not stopped within this time has no valid measurement. */
    public static final Duration MEASUREMENT_LIMIT = Duration.ofHours(12);
    /** A game without a saved result expires after this time. */
    public static final Duration RESULT_LIMIT = Duration.ofDays(7);

    @Id
    private UUID id;

    @Column(name = "group_id", nullable = false, updatable = false)
    private UUID groupId;

    @Column(name = "starter_id", nullable = false, updatable = false)
    private UUID starterId;

    @Column(name = "start_key", nullable = false, updatable = false)
    private UUID startKey;

    @Column(name = "result_key")
    private UUID resultKey;

    @Column(nullable = false)
    private long version;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "text")
    private RunningGameState state;

    @Column(name = "started_at", nullable = false, updatable = false)
    private Instant startedAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    @Column(name = "started_on", nullable = false, updatable = false)
    private LocalDate startedOn;

    @Column(name = "game_id")
    private UUID gameId;

    @ElementCollection
    @CollectionTable(name = "running_game_seats", joinColumns = @JoinColumn(name = "running_game_id"))
    private List<RunningGameSeat> seats = new ArrayList<>();

    protected RunningGame() {
    }

    public RunningGame(UUID groupId, UUID starterId, UUID startKey, List<RunningGameSeat> seats, Instant now,
            LocalDate startedOn) {
        this.id = UUID.randomUUID();
        this.groupId = groupId;
        this.starterId = starterId;
        this.startKey = startKey;
        this.version = 1;
        this.state = RunningGameState.RUNNING;
        this.startedAt = now.truncatedTo(ChronoUnit.MICROS);
        this.startedOn = startedOn;
        this.seats.addAll(seats);
    }

    public void stop(Instant now) {
        require(RunningGameState.RUNNING);
        Instant end = now.truncatedTo(ChronoUnit.MICROS);
        // A server clock correction must not produce a negative duration.
        endedAt = end.isBefore(startedAt) ? startedAt : end;
        change(RunningGameState.AWAITING_RESULT);
    }

    public void resume() {
        require(RunningGameState.AWAITING_RESULT);
        endedAt = null;
        change(RunningGameState.RUNNING);
    }

    public void cancel() {
        seats.clear();
        change(RunningGameState.CANCELLED);
    }

    public void expireIfOverdue(Instant now) {
        if (isOpen() && stateAt(now) == RunningGameState.EXPIRED) {
            seats.clear();
            change(RunningGameState.EXPIRED);
        }
    }

    public void complete(UUID gameId, UUID resultKey) {
        require(RunningGameState.AWAITING_RESULT);
        this.gameId = gameId;
        this.resultKey = resultKey;
        seats.clear();
        change(RunningGameState.COMPLETED);
    }

    public void require(RunningGameState expected) {
        if (state != expected) {
            throw new RunningGameConflictException("RUNNING_GAME_STATE", state);
        }
    }

    private void change(RunningGameState next) {
        state = next;
        version++;
    }

    /** The stored state, or EXPIRED as soon as the result limit has passed, even before any cleanup. */
    public RunningGameState stateAt(Instant now) {
        return isOpen() && now.isAfter(expiresAt()) ? RunningGameState.EXPIRED : state;
    }

    public boolean isOpen() {
        return state == RunningGameState.RUNNING || state == RunningGameState.AWAITING_RESULT;
    }

    /** Null while running and when the game was stopped after the measurement limit. */
    public Long durationMillis() {
        return endedAt == null || endedAt.isAfter(measuredUntil()) ? null
                : Duration.between(startedAt, endedAt).toMillis();
    }

    public Instant measuredUntil() {
        return startedAt.plus(MEASUREMENT_LIMIT);
    }

    public Instant expiresAt() {
        return startedAt.plus(RESULT_LIMIT);
    }

    public UUID getId() {
        return id;
    }

    public UUID getGroupId() {
        return groupId;
    }

    public UUID getStarterId() {
        return starterId;
    }

    public UUID getResultKey() {
        return resultKey;
    }

    public long getVersion() {
        return version;
    }

    public RunningGameState getState() {
        return state;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getEndedAt() {
        return endedAt;
    }

    public LocalDate getStartedOn() {
        return startedOn;
    }

    public UUID getGameId() {
        return gameId;
    }

    public List<RunningGameSeat> getSeats() {
        return List.copyOf(seats);
    }
}
