package io.github.gandalfthejunior.mtgcommanderstats.game.domain;

/** The request does not fit the current state or version of a running game; nothing was changed. */
public class RunningGameConflictException extends RuntimeException {
    private final String code;
    private final RunningGameState state;

    public RunningGameConflictException(String code, RunningGameState state) {
        this.code = code;
        this.state = state;
    }

    public String code() {
        return code;
    }

    public RunningGameState state() {
        return state;
    }
}
