package io.github.gandalfthejunior.mtgcommanderstats.game.api;

class InvalidRunningGameRequestException extends RuntimeException {
    InvalidRunningGameRequestException(String detail) {
        super(detail);
    }
}
