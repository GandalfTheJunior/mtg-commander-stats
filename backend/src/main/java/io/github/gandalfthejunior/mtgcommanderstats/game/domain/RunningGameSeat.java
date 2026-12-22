package io.github.gandalfthejunior.mtgcommanderstats.game.domain;

import java.util.List;
import java.util.Objects;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/** One seat with the Commander identities its deck had at the start. */
@Embeddable
public class RunningGameSeat {
    @Column(name = "user_id", nullable = false)
    private UUID userId;

    /** Null once the deck was deleted. */
    @Column(name = "deck_id")
    private UUID deckId;

    @Column(name = "start_position", nullable = false)
    private int startPosition;

    @Column(name = "commander_identity", nullable = false, columnDefinition = "text")
    private String commanderIdentity;

    @Column(name = "commander_names", nullable = false, columnDefinition = "text")
    private String commanderNames;

    protected RunningGameSeat() {
    }

    public RunningGameSeat(UUID userId, UUID deckId, int startPosition, String commanderIdentity,
            List<String> commanderNames) {
        this.userId = userId;
        this.deckId = deckId;
        this.startPosition = startPosition;
        this.commanderIdentity = commanderIdentity;
        this.commanderNames = String.join("\n", commanderNames);
    }

    public UUID getUserId() {
        return userId;
    }

    public UUID getDeckId() {
        return deckId;
    }

    public int getStartPosition() {
        return startPosition;
    }

    public String getCommanderIdentity() {
        return commanderIdentity;
    }

    public List<String> getCommanderNames() {
        return List.of(commanderNames.split("\n"));
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof RunningGameSeat seat && Objects.equals(userId, seat.userId)
                && Objects.equals(deckId, seat.deckId) && startPosition == seat.startPosition
                && Objects.equals(commanderIdentity, seat.commanderIdentity)
                && Objects.equals(commanderNames, seat.commanderNames);
    }

    @Override
    public int hashCode() {
        return Objects.hash(userId, deckId, startPosition, commanderIdentity, commanderNames);
    }
}
