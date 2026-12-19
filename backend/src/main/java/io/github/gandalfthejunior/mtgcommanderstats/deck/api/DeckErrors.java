package io.github.gandalfthejunior.mtgcommanderstats.deck.api;

import io.github.gandalfthejunior.mtgcommanderstats.deck.application.DeckAccessDeniedException;
import io.github.gandalfthejunior.mtgcommanderstats.deck.application.DeckNotFoundException;
import io.github.gandalfthejunior.mtgcommanderstats.deck.domain.DeckLifecycleConflictException;
import io.github.gandalfthejunior.mtgcommanderstats.deck.domain.InvalidColorIdentityException;
import io.github.gandalfthejunior.mtgcommanderstats.deck.domain.InvalidCommanderException;
import io.github.gandalfthejunior.mtgcommanderstats.deck.domain.InvalidDeckFormatException;
import io.github.gandalfthejunior.mtgcommanderstats.scryfall.domain.InvalidCompanionSelectionException;
import io.github.gandalfthejunior.mtgcommanderstats.deck.domain.InvalidManaBoxUrlException;
import io.github.gandalfthejunior.mtgcommanderstats.displaytext.InvalidDisplayTextException;
import io.github.gandalfthejunior.mtgcommanderstats.displaytext.InvalidNameException;
import io.github.gandalfthejunior.mtgcommanderstats.displaytext.api.NameProblems;
import io.github.gandalfthejunior.mtgcommanderstats.group.application.GroupAccessDeniedException;
import io.github.gandalfthejunior.mtgcommanderstats.group.application.GroupNotFoundException;
import io.github.gandalfthejunior.mtgcommanderstats.group.application.QuickProfileNotFoundException;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(assignableTypes = {DeckController.class, QuickProfileDeckController.class})
public class DeckErrors {
    @ExceptionHandler(InvalidNameException.class)
    public ProblemDetail invalidName(InvalidNameException exception) {
        return NameProblems.invalidName(exception);
    }

    @ExceptionHandler(InvalidDeckFormatException.class)
    public ProblemDetail invalidFormat(InvalidDeckFormatException exception) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, exception.getMessage());
        problem.setProperty("code", "INVALID_DECK_FORMAT");
        return problem;
    }

    @ExceptionHandler(InvalidCompanionSelectionException.class)
    public ProblemDetail invalidCompanion(InvalidCompanionSelectionException exception) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, exception.getMessage());
        problem.setProperty("code", "INVALID_COMPANION");
        return problem;
    }

    @ExceptionHandler(InvalidManaBoxUrlException.class)
    public ProblemDetail invalidManaBoxUrl() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST,
                "Provide a public HTTPS ManaBox deck share URL without extra paths, query or fragment, or null to remove it.");
    }

    @ExceptionHandler({InvalidCommanderException.class, InvalidDisplayTextException.class, InvalidColorIdentityException.class,
            HttpMessageNotReadableException.class, InvalidArchiveRequestException.class,
            MethodArgumentTypeMismatchException.class})
    public ProblemDetail invalidInput() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST,
                "Provide a valid deck UUID, nonblank name and one standalone Commander or a legal pair of distinct Commanders with each required color."
                        + " Format must be COMMANDER or PAUPER_COMMANDER, never null. Artwork requires a printing UUID"
                        + " and an available image side. Supply artworkPositionX and artworkPositionY from 0 to 1"
                        + " together with artworkZoom from 1 to 3, or omit all three. Archive requests must be empty.");
    }

    @ExceptionHandler({DeckLifecycleConflictException.class, DataIntegrityViolationException.class,
            ConcurrencyFailureException.class})
    public ProblemDetail conflict() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,
                "Used decks retain their format, Commander, Companion and color identity and must be archived instead of deleted."
                        + " A concurrent state conflict may require retrying the request.");
    }

    @ExceptionHandler(DeckNotFoundException.class)
    public ProblemDetail notFound() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "Deck not found.");
    }

    @ExceptionHandler(DeckAccessDeniedException.class)
    public ProblemDetail forbidden() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, "You do not own this deck.");
    }

    @ExceptionHandler({GroupNotFoundException.class, QuickProfileNotFoundException.class})
    public ProblemDetail groupResourceNotFound() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "Requested group resource not found.");
    }

    @ExceptionHandler(GroupAccessDeniedException.class)
    public ProblemDetail groupAccessDenied() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN,
                "Active group membership with the required role is needed.");
    }
}
