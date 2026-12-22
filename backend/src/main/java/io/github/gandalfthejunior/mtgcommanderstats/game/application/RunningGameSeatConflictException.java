package io.github.gandalfthejunior.mtgcommanderstats.game.application;

import java.util.List;
import java.util.UUID;

/** Decks that need a decision by the starter before the result can be saved; nothing was changed. */
public class RunningGameSeatConflictException extends RuntimeException {
    private final transient List<SeatConflict> conflicts;

    public RunningGameSeatConflictException(List<SeatConflict> conflicts) {
        this.conflicts = List.copyOf(conflicts);
    }

    public List<SeatConflict> conflicts() {
        return conflicts;
    }

    public enum Reason {
        DECK_CHANGED, DECK_DELETED, DECK_NOT_ELIGIBLE
    }

    /** The current Commanders and the revision to confirm are set only for DECK_CHANGED. */
    public record SeatConflict(int startPosition, UUID userId, UUID deckId, Reason reason,
            List<String> startedCommanders, List<String> currentCommanders, String deckRevision) {
    }
}
