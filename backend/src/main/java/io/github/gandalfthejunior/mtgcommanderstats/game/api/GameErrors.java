package io.github.gandalfthejunior.mtgcommanderstats.game.api;

import io.github.gandalfthejunior.mtgcommanderstats.deck.application.InvalidDeckAssignmentException;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.GameNotFoundException;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.InvalidHistoryCursorException;
import io.github.gandalfthejunior.mtgcommanderstats.game.application.RunningGameSeatConflictException;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.InvalidGameException;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.InvalidPlayedOnException;
import io.github.gandalfthejunior.mtgcommanderstats.game.domain.RunningGameConflictException;
import io.github.gandalfthejunior.mtgcommanderstats.group.application.GroupAccessDeniedException;
import io.github.gandalfthejunior.mtgcommanderstats.group.application.GroupNotFoundException;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(assignableTypes = {GameController.class, RunningGameController.class})
public class GameErrors {
    @ExceptionHandler({InvalidGameException.class, InvalidDeckAssignmentException.class,
            HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    public ProblemDetail invalidInput() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST,
                "Provide only documented fields, 2–6 distinct eligible players with their decks,"
                        + " unique start seats and complete mode-specific WIN/DRAW facts with valid competition ranks.");
    }

    @ExceptionHandler(InvalidPlayedOnException.class)
    public ProblemDetail invalidPlayedOn(InvalidPlayedOnException exception) {
        String detail = switch (exception.code()) {
            case "PLAYED_ON_FUTURE" -> "Choose today or an earlier playedOn date in the supplied time zone.";
            case "PLAYED_ON_TIME_ZONE_INVALID" -> "Supply a valid IANA playedOnTimeZone with every non-null playedOn date.";
            default -> "Supply playedOn as a valid YYYY-MM-DD calendar date or null.";
        };
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, detail);
        problem.setProperty("code", exception.code());
        problem.setProperty("field", exception.code().equals("PLAYED_ON_TIME_ZONE_INVALID") ? "playedOnTimeZone" : "playedOn");
        return problem;
    }

    @ExceptionHandler(InvalidHistoryCursorException.class)
    public ProblemDetail invalidCursor() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Provide a valid history cursor for this group.");
    }

    @ExceptionHandler(GroupAccessDeniedException.class)
    public ProblemDetail forbidden() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN,
                "Active group membership and the required game permission are needed.");
    }

    @ExceptionHandler({GameNotFoundException.class, GroupNotFoundException.class})
    public ProblemDetail notFound() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "Requested group resource not found.");
    }

    @ExceptionHandler({DataIntegrityViolationException.class, ConcurrencyFailureException.class})
    public ProblemDetail conflict() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,
                "The request conflicts with persisted state. Reload and retry.");
    }

    @ExceptionHandler(InvalidRunningGameRequestException.class)
    public ProblemDetail invalidRunningGameRequest(InvalidRunningGameRequestException exception) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, exception.getMessage());
    }

    @ExceptionHandler(RunningGameConflictException.class)
    public ProblemDetail runningGameConflict(RunningGameConflictException exception) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, switch (exception.code()) {
            case "RUNNING_GAME_STALE" -> "The running game changed in the meantime. Reload it and retry.";
            case "RUNNING_GAME_CLOSED" -> "The running game is already completed, cancelled or expired.";
            default -> "The running game does not allow this step in its current state.";
        });
        problem.setProperty("code", exception.code());
        problem.setProperty("state", exception.state());
        return problem;
    }

    @ExceptionHandler(RunningGameSeatConflictException.class)
    public ProblemDetail runningGameSeatConflict(RunningGameSeatConflictException exception) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,
                "Confirm or replace the listed decks before saving the result. Nothing was saved.");
        problem.setProperty("code", "RUNNING_GAME_DECK_CONFLICT");
        problem.setProperty("conflicts", exception.conflicts());
        return problem;
    }
}
